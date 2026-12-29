import { z } from 'zod';
import { runUntilHero } from '../combat/ai';
import { balanceEncounter, encounterXp } from '../combat/encounter';
import {
  addCondition,
  advance,
  current,
  heroAct,
  startCombat,
  type Battle,
} from '../combat/engine';
import { combatActionSchema } from '../combat/types';
import { BACKGROUNDS } from '../content/origins';
import { getItem, ITEM_IDS } from '../content/items';
import { combineEdge, parseDice, rollD20, rollDice } from '../dice';
import {
  awardXp,
  createHero,
  equip,
  heal,
  heroDraftSchema,
  longRest,
  RuleError,
  savingThrow,
  shortRest,
  skillBonus,
  type Hero,
} from '../hero';
import { Rng } from '../rng';
import { ABILITY_NAMES, SKILLS } from '../rules';
import type { CheckRequest, DmTurn, Effect, JournalUpdate } from './dm-contract';
import {
  settingsSchema,
  type CampaignState,
  type CheckResult,
  type Job,
  type LogEntry,
} from './state';

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('createHero'), draft: heroDraftSchema }),
  z.object({ type: z.literal('beginSession') }),
  z.object({ type: z.literal('endSession') }),
  z.object({ type: z.literal('setPresence'), userId: z.string(), present: z.boolean() }),
  z.object({ type: z.literal('act'), text: z.string().trim().min(1).max(500) }),
  z.object({ type: z.literal('withdrawAction') }),
  z.object({ type: z.literal('resolveNow') }),
  z.object({ type: z.literal('retryDm') }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(500) }),
  z.object({ type: z.literal('roll'), notation: z.string().trim().max(12) }),
  z.object({ type: z.literal('equip'), item: z.enum(ITEM_IDS) }),
  z.object({ type: z.literal('giveItem'), item: z.enum(ITEM_IDS), to: z.string() }),
  z.object({ type: z.literal('drinkPotion'), item: z.enum(ITEM_IDS), target: z.string() }),
  z.object({ type: z.literal('shortRest') }),
  z.object({ type: z.literal('longRest') }),
  z.object({ type: z.literal('combat'), action: combatActionSchema }),
  z.object({ type: z.literal('skipTurn') }),
  z.object({ type: z.literal('updateSettings'), settings: settingsSchema }),
]);
export type Command = z.infer<typeof commandSchema>;

export interface Actor {
  id: string;
}

const LOG_LIMIT = 200;
const RECENT_LIMIT = 12;
const RECENT_AFTER_SUMMARY = 4;
const SHORT_RESTS_PER_DAY = 2;
/** A DM request older than this is assumed lost and may be retried. */
export const JOB_TIMEOUT_MS = 150_000;

export function addLog(
  s: CampaignState,
  now: number,
  kind: LogEntry['kind'],
  author: string | null,
  text: string,
  success?: boolean,
): void {
  s.log.push({
    id: s.nextLogId++,
    at: now,
    kind,
    author,
    text,
    ...(success === undefined ? {} : { success }),
  });
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}

const isActive = (h: Hero | undefined): h is Hero => h?.status === 'alive';

/** Heroes at the table this session who are alive. */
export function activeHeroes(s: Pick<CampaignState, 'present' | 'heroes'>): Hero[] {
  return s.present.map((id) => s.heroes[id]).filter(isActive);
}

function startJob(
  s: CampaignState,
  kind: Job['kind'],
  now: number,
  outcome: Job['outcome'] = null,
): void {
  s.job = { id: s.nextJobId++, kind, startedAt: now, outcome };
  s.phase = 'resolving';
  s.dmError = null;
}

function withRng<T>(s: CampaignState, fn: (rng: Rng) => T): T {
  const rng = new Rng(s.rng);
  const result = fn(rng);
  s.rng = rng.state;
  return result;
}

/** Copy combat hit points back to hero sheets so the party panel is always right. */
function syncHeroes(s: CampaignState): void {
  for (const c of Object.values(s.combat?.combatants ?? {})) {
    const hero = c.side === 'party' ? s.heroes[c.ref] : undefined;
    if (hero) hero.hp = c.hp;
  }
}

function finishCombat(s: CampaignState, now: number): void {
  const combat = s.combat!;
  const outcome = combat.outcome!;
  syncHeroes(s);
  const fighters = Object.values(combat.combatants)
    .filter((c) => c.side === 'party')
    .map((c) => s.heroes[c.ref]!)
    .filter(isActive);
  for (const hero of fighters) hero.hp = Math.max(1, hero.hp);

  if (outcome === 'victory') {
    const foes = Object.values(combat.combatants).filter((c) => c.side === 'foe');
    const xp = encounterXp(foes.map((c) => c.ref));
    const share = Math.floor(xp / Math.max(1, fighters.length));
    addLog(s, now, 'system', null, `Victory! Each hero earns ${share} XP.`);
    for (const hero of fighters) grantXp(s, hero, share, now);
  } else {
    const lost = Math.floor(s.party.gold / 2);
    s.party.gold -= lost;
    addLog(
      s,
      now,
      'system',
      null,
      lost > 0 ? `The party is overcome, and loses ${lost} gold.` : 'The party is overcome.',
    );
  }
  s.combat = null;
  startJob(s, 'aftermath', now, outcome);
}

function grantXp(s: CampaignState, hero: Hero, amount: number, now: number): void {
  const level = awardXp(hero, amount);
  if (level) addLog(s, now, 'system', null, `${hero.name} reaches level ${level}!`);
}

function inBattle(s: CampaignState, fn: (b: Battle) => void, now: number): void {
  withRng(s, (rng) => {
    const battle: Battle = { combat: s.combat!, heroes: s.heroes, rng };
    fn(battle);
    if (!battle.combat.outcome) runUntilHero(battle);
  });
  syncHeroes(s);
  if (s.combat!.outcome) finishCombat(s, now);
}

function resolveIfReady(s: CampaignState, now: number): void {
  const heroes = activeHeroes(s);
  if (heroes.length > 0 && heroes.every((h) => s.actions[h.userId])) startJob(s, 'round', now);
}

/**
 * Apply one player command. Returns a new state; the old one is untouched. Throws RuleError,
 * with a message meant for the player, when the command is not allowed.
 */
export function applyCommand(
  prev: CampaignState,
  actor: Actor,
  command: Command,
  now: number,
): CampaignState {
  const s = structuredClone(prev);
  const isHost = actor.id === s.hostId;
  const me = s.members.find((m) => m.id === actor.id);
  if (!me) throw new RuleError('You are not part of this campaign.');
  const hero = s.heroes[actor.id];
  const name = hero?.name ?? me.name;

  const hostOnly = () => {
    if (!isHost) throw new RuleError('Only the host can do that.');
  };
  const phase = (...allowed: CampaignState['phase'][]) => {
    if (!allowed.includes(s.phase)) throw new RuleError('That is not possible right now.');
  };
  const myHero = (): Hero => {
    if (!isActive(hero)) throw new RuleError('You need a living hero for that.');
    return hero;
  };

  switch (command.type) {
    case 'createHero': {
      if (isActive(hero) && s.session.number > 0)
        throw new RuleError('Your hero is still in the story.');
      phase('lobby', 'exploration');
      const others = Object.values(s.heroes).filter((h) => h.userId !== actor.id);
      if (others.some((h) => h.name.toLowerCase() === command.draft.name.toLowerCase())) {
        throw new RuleError('Another hero already has that name.');
      }
      // Latecomers and replacements start level with the party's lowest member.
      const level =
        s.session.number > 0 && others.length > 0 ? Math.min(...others.map((h) => h.level)) : 1;
      const created = createHero(actor.id, command.draft, level);
      if (level > 1)
        created.xp = Math.min(...others.filter((h) => h.level === level).map((h) => h.xp));
      if (s.session.number > 0) s.party.gold += BACKGROUNDS[created.background].gold;
      s.heroes[actor.id] = created;
      if (s.phase === 'exploration') {
        if (!s.present.includes(actor.id)) s.present.push(actor.id);
        addLog(s, now, 'system', null, `${created.name} joins the party.`);
      }
      return s;
    }

    case 'beginSession': {
      hostOnly();
      phase('lobby');
      if (activeHeroes(s).length === 0)
        throw new RuleError('At least one player at the table needs a hero.');
      s.session = { number: s.session.number + 1, startRound: s.round };
      s.actions = {};
      if (s.session.number === 1) {
        s.party.gold = Object.values(s.heroes).reduce(
          (sum, h) => sum + BACKGROUNDS[h.background].gold,
          0,
        );
        startJob(s, 'opening', now);
      } else {
        s.phase = s.combat ? 'combat' : 'exploration';
      }
      addLog(s, now, 'system', null, `Session ${s.session.number} begins.`);
      return s;
    }

    case 'endSession':
      hostOnly();
      phase('exploration');
      addLog(s, now, 'system', null, `Session ${s.session.number} ends.`);
      s.actions = {};
      startJob(s, 'recap', now);
      return s;

    case 'setPresence': {
      if (command.userId !== actor.id) hostOnly();
      phase('lobby', 'exploration');
      if (!s.members.some((m) => m.id === command.userId))
        throw new RuleError('They have not joined.');
      s.present = s.present.filter((id) => id !== command.userId);
      if (command.present) s.present.push(command.userId);
      else delete s.actions[command.userId];
      const who = s.heroes[command.userId];
      if (s.phase === 'exploration' && isActive(who)) {
        addLog(
          s,
          now,
          'system',
          null,
          command.present ? `${who.name} rejoins the party.` : `${who.name} steps away for now.`,
        );
        if (activeHeroes(s).length === 0)
          throw new RuleError('Somebody has to stay. End the session instead.');
        resolveIfReady(s, now);
      }
      return s;
    }

    case 'act': {
      phase('exploration');
      const mine = myHero();
      if (!s.present.includes(actor.id)) throw new RuleError('Rejoin the party first.');
      s.actions[mine.userId] = command.text;
      resolveIfReady(s, now);
      return s;
    }

    case 'withdrawAction':
      phase('exploration');
      delete s.actions[actor.id];
      return s;

    case 'resolveNow':
      hostOnly();
      phase('exploration');
      if (Object.keys(s.actions).length === 0)
        throw new RuleError('Nobody has chosen an action yet.');
      startJob(s, 'round', now);
      return s;

    case 'retryDm': {
      phase('resolving');
      const stuck = s.job && now - s.job.startedAt > JOB_TIMEOUT_MS;
      if (!s.job || !(s.dmError || stuck))
        throw new RuleError('The Dungeon Master is still working on it.');
      startJob(s, s.job.kind, now, s.job.outcome);
      return s;
    }

    case 'chat':
      addLog(s, now, 'chat', me.name, command.text);
      return s;

    case 'roll': {
      const spec = parseDice(command.notation);
      if (!spec || spec.count === 0) throw new RuleError('Try something like d20 or 2d6+3.');
      const roll = withRng(s, (rng) => rollDice(rng, command.notation));
      const bonus =
        roll.bonus === 0 ? '' : ` ${roll.bonus > 0 ? '+' : '−'} ${Math.abs(roll.bonus)}`;
      addLog(
        s,
        now,
        'roll',
        name,
        `${command.notation}: ${roll.rolls.join(' + ')}${bonus} = ${roll.total}`,
      );
      return s;
    }

    case 'equip':
      phase('lobby', 'exploration');
      equip(myHero(), command.item);
      return s;

    case 'giveItem': {
      phase('lobby', 'exploration');
      const from = myHero();
      const to = s.heroes[command.to];
      if (!isActive(to) || to === from) throw new RuleError('Choose another hero.');
      const index = from.items.indexOf(command.item);
      if (index < 0) throw new RuleError('You are not carrying that.');
      const copies = from.items.filter((i) => i === command.item).length;
      const worn =
        from.weapon === command.item ||
        from.armor === command.item ||
        (command.item === 'shield' && from.shield);
      if (worn && copies === 1) throw new RuleError('Take it off first.');
      from.items.splice(index, 1);
      to.items.push(command.item);
      addLog(
        s,
        now,
        'system',
        null,
        `${from.name} gives ${to.name} a ${getItem(command.item)!.name}.`,
      );
      return s;
    }

    case 'drinkPotion': {
      phase('exploration');
      const from = myHero();
      const target = s.heroes[command.target];
      const item = getItem(command.item);
      const index = from.items.indexOf(command.item);
      if (index < 0 || item?.kind !== 'consumable' || !item.heal)
        throw new RuleError('You are not carrying that.');
      if (!isActive(target)) throw new RuleError('Choose a living hero.');
      from.items.splice(index, 1);
      const healed = withRng(s, (rng) => heal(target, rollDice(rng, item.heal!).total));
      addLog(
        s,
        now,
        'system',
        null,
        `${target.name} drinks a ${item.name} and recovers ${healed} hit points.`,
      );
      return s;
    }

    case 'shortRest': {
      phase('exploration');
      myHero();
      if (s.shortRests >= SHORT_RESTS_PER_DAY)
        throw new RuleError('The party needs a full night of sleep.');
      s.shortRests += 1;
      const healed = withRng(s, (rng) =>
        activeHeroes(s).reduce((sum, h) => sum + shortRest(h, rng), 0),
      );
      addLog(
        s,
        now,
        'system',
        null,
        `The party catches its breath, recovering ${healed} hit points.`,
      );
      return s;
    }

    case 'longRest':
      phase('exploration');
      myHero();
      if (!s.scene?.safeToRest) throw new RuleError('It is not safe to sleep here.');
      s.shortRests = 0;
      s.scene.safeToRest = false;
      for (const h of Object.values(s.heroes)) if (isActive(h)) longRest(h);
      addLog(s, now, 'system', null, 'The party sleeps through the night and wakes restored.');
      return s;

    case 'combat': {
      phase('combat');
      const actorUp = current(s.combat!);
      if (actorUp.id !== actor.id) throw new RuleError(`It is ${actorUp.name}'s turn.`);
      inBattle(
        s,
        (b) => {
          heroAct(b, actorUp, command.action);
          // A hero dropped by an opportunity attack has no turn left to take.
          if (!b.combat.outcome && (command.action.do === 'endTurn' || actorUp.hp === 0))
            advance(b);
        },
        now,
      );
      return s;
    }

    case 'skipTurn': {
      hostOnly();
      phase('combat');
      inBattle(
        s,
        (b) => {
          const c = current(b.combat);
          if (b.combat.turn.action) addCondition(c, 'dodging', 1, c.id);
          advance(b);
        },
        now,
      );
      return s;
    }

    case 'updateSettings':
      hostOnly();
      if (s.session.number > 0 && command.settings.dm !== s.settings.dm) {
        throw new RuleError('The Dungeon Master cannot change once the story has begun.');
      }
      s.settings = command.settings;
      return s;
  }
}

export function joinCampaign(
  prev: CampaignState,
  user: { id: string; name: string },
  limit = 6,
): CampaignState {
  if (prev.members.some((m) => m.id === user.id)) return prev;
  if (prev.members.length >= limit) throw new RuleError('This campaign is full.');
  const s = structuredClone(prev);
  s.members.push(user);
  if (s.phase === 'lobby') s.present.push(user.id);
  return s;
}

// ------------------------------------------------------------------ the DM's side

const findHero = (s: CampaignState, name: string | null): Hero | undefined =>
  activeHeroes(s).find((h) => h.name.toLowerCase() === name?.trim().toLowerCase());

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

/** Roll the checks a DM asked for, ignoring anything that names nobody or repeats a hero. */
export function rollChecks(
  prev: CampaignState,
  requests: CheckRequest[],
): { state: CampaignState; checks: CheckResult[] } {
  const s = structuredClone(prev);
  const seen = new Set<string>();
  const checks: CheckResult[] = [];
  withRng(s, (rng) => {
    for (const request of requests) {
      const hero = findHero(s, request.hero);
      if (!hero || seen.has(hero.userId)) continue;
      const save = request.type === 'save';
      if (save ? !request.ability : !request.skill) continue;
      seen.add(hero.userId);
      const bonus = save ? savingThrow(hero, request.ability!) : skillBonus(hero, request.skill!);
      const edge = combineEdge(request.edge === 'advantage', request.edge === 'disadvantage');
      let roll = rollD20(rng, edge);
      if (roll.d20 === 1 && hero.species === 'halfling') roll = rollD20(rng, edge);
      const dc = clamp(Math.round(request.dc), 5, 25);
      const total = roll.d20 + bonus;
      checks.push({
        hero: hero.name,
        label: save ? `${ABILITY_NAMES[request.ability!]} save` : SKILLS[request.skill!].name,
        dc,
        rolls: roll.rolls,
        d20: roll.d20,
        bonus,
        total,
        success: roll.d20 === 20 || (roll.d20 !== 1 && total >= dc),
        stakes: request.stakes.slice(0, 120),
      });
    }
  });
  return { state: s, checks };
}

function applyEffect(s: CampaignState, effect: Effect, rng: Rng, now: number): void {
  const heroes = activeHeroes(s);
  const named =
    effect.hero === null ? heroes : heroes.filter((h) => h === findHero(s, effect.hero));
  const topLevel = Math.max(1, ...heroes.map((h) => h.level));
  const dice = effect.amount && parseDice(effect.amount) ? effect.amount : '1d6';

  switch (effect.kind) {
    case 'damage':
      for (const hero of named) {
        // Story hazards hurt but never kill. Death belongs to combat, where players can react.
        const amount = clamp(rollDice(rng, dice).total, 1, 6 + 6 * hero.level);
        const dealt = Math.min(amount, hero.hp - 1);
        hero.hp -= dealt;
        if (dealt > 0) addLog(s, now, 'system', null, `${hero.name} takes ${dealt} damage.`);
      }
      return;
    case 'heal':
      for (const hero of named) {
        const healed = heal(hero, rollDice(rng, dice).total);
        if (healed > 0)
          addLog(s, now, 'system', null, `${hero.name} recovers ${healed} hit points.`);
      }
      return;
    case 'gold': {
      const asked = Math.trunc(Number(effect.amount));
      if (!Number.isFinite(asked) || asked === 0) return;
      const change = Math.max(-s.party.gold, Math.min(asked, 60 * topLevel));
      if (change === 0) return;
      s.party.gold += change;
      addLog(
        s,
        now,
        'system',
        null,
        change > 0 ? `The party gains ${change} gold.` : `The party spends ${-change} gold.`,
      );
      return;
    }
    case 'item': {
      if (!effect.item) return;
      const hero = (effect.hero && named[0]) || heroes[0];
      if (!hero) return;
      hero.items.push(effect.item);
      addLog(s, now, 'system', null, `${hero.name} receives a ${getItem(effect.item)!.name}.`);
      return;
    }
    case 'trinket': {
      const trinket = effect.trinket?.trim().slice(0, 60);
      if (!trinket || s.party.trinkets.includes(trinket) || s.party.trinkets.length >= 30) return;
      s.party.trinkets.push(trinket);
      addLog(s, now, 'system', null, `The party now carries: ${trinket}.`);
      return;
    }
    case 'loseTrinket':
      s.party.trinkets = s.party.trinkets.filter(
        (t) => t.toLowerCase() !== effect.trinket?.trim().toLowerCase(),
      );
      return;
    case 'xp': {
      const scale = { small: 25, medium: 50, large: 100 }[effect.amount ?? ''] ?? 25;
      addLog(s, now, 'system', null, `Each hero earns ${scale * topLevel} XP.`);
      for (const hero of heroes) grantXp(s, hero, scale * topLevel, now);
      return;
    }
  }
}

function applyJournal(s: CampaignState, update: JournalUpdate): void {
  const title = update.title.trim().slice(0, 80);
  if (!title) return;
  const body = update.body.trim().slice(0, 400);
  const existing = s.journal.find((e) => e.title.toLowerCase() === title.toLowerCase());
  if (existing)
    Object.assign(existing, { kind: update.kind, body, status: update.status, round: s.round });
  else {
    const id = Math.max(0, ...s.journal.map((e) => e.id)) + 1;
    s.journal.push({ id, kind: update.kind, title, body, status: update.status, round: s.round });
  }
  if (s.journal.length > 150) s.journal.shift();
}

export interface DmResult {
  turn: DmTurn;
  checks: CheckResult[];
  /** What the party attempted, kept for the DM's memory. */
  party: string;
  script?: CampaignState['script'];
  finished?: boolean;
}

/** Apply a finished DM turn. Everything the DM proposed is validated and clamped here. */
export function applyDmTurn(prev: CampaignState, result: DmResult, now: number): CampaignState {
  const s = structuredClone(prev);
  const { turn } = result;

  for (const hero of activeHeroes(s)) {
    const action = s.actions[hero.userId];
    if (action) addLog(s, now, 'action', hero.name, action);
  }
  for (const c of result.checks) {
    const outcome = c.success ? 'success' : 'failure';
    addLog(
      s,
      now,
      'check',
      c.hero,
      `${c.label}: ${c.total} against ${c.dc}, ${outcome}`,
      c.success,
    );
  }

  const narration = turn.narration.trim().slice(0, 3000) || 'The moment passes in silence.';
  addLog(s, now, 'narration', null, narration);
  s.round += 1;
  s.actions = {};
  s.job = null;
  s.dmError = null;
  s.scene = {
    title: turn.title.trim().slice(0, 80) || 'Onward',
    art: turn.scene,
    narration,
    suggestions: turn.suggestions
      .map((t) => t.trim().slice(0, 140))
      .filter(Boolean)
      .slice(0, 4),
    checks: result.checks,
    safeToRest: turn.safeToRest && !turn.encounter,
  };
  withRng(s, (rng) => turn.effects.slice(0, 8).forEach((e) => applyEffect(s, e, rng, now)));
  turn.journal.slice(0, 6).forEach((update) => applyJournal(s, update));

  s.memory.recent.push({ party: result.party, narration });
  if (turn.storySoFar && turn.storySoFar.trim().length > 40) {
    s.memory.summary = turn.storySoFar.trim().slice(0, 2500);
    s.memory.recent = s.memory.recent.slice(-RECENT_AFTER_SUMMARY);
  }
  // A missed summary must not let the prompt, or the bill, grow without limit.
  s.memory.recent = s.memory.recent.slice(-RECENT_LIMIT * 2);
  if (result.script) s.script = result.script;

  s.phase = result.finished ? 'finished' : 'exploration';
  if (turn.encounter && !result.finished) beginEncounter(s, turn.encounter, now);
  return s;
}

function beginEncounter(
  s: CampaignState,
  encounter: NonNullable<DmTurn['encounter']>,
  now: number,
): void {
  const heroes = activeHeroes(s);
  const monsters = balanceEncounter(encounter.monsters, heroes);
  for (const hero of heroes) hero.hp = Math.max(1, hero.hp);
  withRng(s, (rng) => {
    s.combat = startCombat(
      s.heroes,
      heroes.map((h) => h.userId),
      monsters,
      encounter.map,
      rng,
    );
    runUntilHero({ combat: s.combat, heroes: s.heroes, rng });
  });
  s.phase = 'combat';
  syncHeroes(s);
  addLog(s, now, 'system', null, 'Combat begins!');
  if (s.combat!.outcome) finishCombat(s, now);
}

export function applyRecap(prev: CampaignState, recap: string): CampaignState {
  const s = structuredClone(prev);
  s.recap = recap.trim().slice(0, 1500);
  s.phase = 'lobby';
  s.job = null;
  s.dmError = null;
  return s;
}

export function failJob(prev: CampaignState, jobId: number, message: string): CampaignState {
  if (prev.job?.id !== jobId) return prev;
  return { ...structuredClone(prev), dmError: message };
}

export const needsSummary = (s: CampaignState): boolean => s.memory.recent.length >= RECENT_LIMIT;
