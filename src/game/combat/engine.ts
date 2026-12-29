import { getItem, type DamageType } from '../content/items';
import { MONSTERS, type Monster, type MonsterAttack } from '../content/monsters';
import { SPELLS, type Spell } from '../content/spells';
import { SPECIES } from '../content/origins';
import { combineEdge, rollD20, rollDice, type Edge } from '../dice';
import {
  armorClass,
  heroSpells,
  maxHp,
  RuleError,
  savingThrow,
  spellNumbers,
  weaponStats,
  type Hero,
} from '../hero';
import type { Rng } from '../rng';
import { abilityModifier, type Ability } from '../rules';
import {
  burst,
  cone,
  distance,
  getMap,
  hasCover,
  hasSight,
  isBlocked,
  isUp,
  key,
  occupantAt,
  reachable,
  samePoint,
  spawnPoints,
  neighbours,
} from './grid';
import type { Combat, CombatAction, Combatant, CombatLogEntry, ConditionId, Point } from './types';

/**
 * The combat engine. Every function works on a draft that the campaign reducer has already
 * cloned, so mutating here is safe and the public API stays pure.
 */
export interface Battle {
  combat: Combat;
  heroes: Record<string, Hero>;
  rng: Rng;
}

const LOG_LIMIT = 120;

export function say(
  b: Battle,
  tone: CombatLogEntry['tone'],
  text: string,
  actor?: Combatant,
): void {
  b.combat.log.push({
    id: b.combat.nextLogId++,
    round: b.combat.round,
    actor: actor?.id ?? null,
    tone,
    text,
  });
  if (b.combat.log.length > LOG_LIMIT) b.combat.log.splice(0, b.combat.log.length - LOG_LIMIT);
}

export const has = (c: Combatant, id: ConditionId): boolean =>
  c.conditions.some((x) => x.id === id);

export function isHelpless(c: Combatant): boolean {
  return c.hp === 0 || has(c, 'paralyzed') || has(c, 'asleep');
}

export function current(combat: Combat): Combatant {
  return combat.combatants[combat.order[combat.turnIndex]!]!;
}

export const heroOf = (b: Battle, c: Combatant): Hero | null =>
  c.side === 'party' ? (b.heroes[c.ref] ?? null) : null;

const monsterOf = (c: Combatant): Monster | null =>
  c.side === 'foe' ? (MONSTERS[c.ref] ?? null) : null;

export function effectiveAc(c: Combatant): number {
  return c.ac + (has(c, 'shielded') ? 2 : 0);
}

export function speedOf(c: Combatant): number {
  if (has(c, 'restrained') || isHelpless(c)) return 0;
  return Math.max(0, c.speed - (has(c, 'slowed') ? 2 : 0));
}

// ------------------------------------------------------------------ setup

const freshTurn = { moveLeft: 0, action: false, bonus: false, attacksLeft: 0, sneakUsed: false };

export function startCombat(
  heroes: Record<string, Hero>,
  present: string[],
  monsterIds: string[],
  mapId: string,
  rng: Rng,
): Combat {
  const map = getMap(mapId);
  const fighters = present.map((id) => heroes[id]!).filter((h) => h.status === 'alive' && h.hp > 0);
  if (fighters.length === 0) throw new RuleError('Nobody is able to fight.');

  const taken = new Set<string>();
  const place = (spots: Point[]): Point => {
    const queue = [...spots];
    const seen = new Set(queue.map(key));
    while (queue.length > 0) {
      const p = queue.shift()!;
      if (!taken.has(key(p)) && !isBlocked(map, p)) {
        taken.add(key(p));
        return p;
      }
      for (const n of neighbours(map, p)) {
        if (!seen.has(key(n))) {
          seen.add(key(n));
          queue.push(n);
        }
      }
    }
    throw new Error(`No room left on map ${mapId}`);
  };

  const shared = {
    conditions: [],
    concentrating: null,
    reaction: true,
    dodged: false,
    deathSaves: { successes: 0, failures: 0 },
    stable: false,
    dead: false,
  };
  const combatants: Record<string, Combatant> = {};
  for (const hero of fighters) {
    combatants[hero.userId] = {
      ...structuredClone(shared),
      id: hero.userId,
      side: 'party',
      name: hero.name,
      glyph: hero.name.slice(0, 1).toUpperCase(),
      ref: hero.userId,
      pos: place(spawnPoints(map, 'P')),
      hp: hero.hp,
      maxHp: maxHp(hero),
      ac: armorClass(hero),
      speed: SPECIES[hero.species].speed,
      initiative: rollD20(rng).d20 + abilityModifier(hero.scores.dex),
    };
  }

  const totals: Record<string, number> = {};
  for (const id of monsterIds) totals[id] = (totals[id] ?? 0) + 1;
  const seen: Record<string, number> = {};
  monsterIds.forEach((id, i) => {
    const monster = MONSTERS[id];
    if (!monster) throw new Error(`Unknown monster: ${id}`);
    seen[id] = (seen[id] ?? 0) + 1;
    combatants[`foe-${i + 1}`] = {
      ...structuredClone(shared),
      id: `foe-${i + 1}`,
      side: 'foe',
      name: totals[id]! > 1 ? `${monster.name} ${seen[id]}` : monster.name,
      glyph: monster.glyph,
      ref: id,
      pos: place(spawnPoints(map, 'M')),
      hp: monster.hp,
      maxHp: monster.hp,
      ac: monster.ac,
      speed: monster.speed,
      initiative: rollD20(rng).d20 + abilityModifier(monster.scores.dex),
    };
  });

  const order = Object.values(combatants)
    .sort((a, b) => b.initiative - a.initiative || (a.side === 'party' ? -1 : 1))
    .map((c) => c.id);

  const combat: Combat = {
    mapId,
    round: 1,
    order,
    turnIndex: 0,
    turn: { ...freshTurn },
    combatants,
    log: [],
    nextLogId: 1,
    outcome: null,
  };
  const battle = { combat, heroes, rng };
  say(battle, 'info', `Roll for initiative! ${current(combat).name} goes first.`);
  beginTurn(battle);
  return combat;
}

// ------------------------------------------------------------------ rolls

function lucky(b: Battle, c: Combatant, edge: Edge) {
  const roll = rollD20(b.rng, edge);
  if (roll.d20 === 1 && heroOf(b, c)?.species === 'halfling') return rollD20(b.rng, edge);
  return roll;
}

function saveBonus(b: Battle, c: Combatant, ability: Ability): number {
  const hero = heroOf(b, c);
  const base = hero ? savingThrow(hero, ability) : abilityModifier(monsterOf(c)!.scores[ability]);
  return base + (has(c, 'blessed') ? b.rng.die(4) : 0);
}

export function rollSave(b: Battle, c: Combatant, ability: Ability, dc: number): boolean {
  const physical = ability === 'str' || ability === 'dex';
  if (physical && isHelpless(c)) return false;
  const hampered = ability === 'dex' && has(c, 'restrained');
  const edge = combineEdge(ability === 'dex' && has(c, 'dodging'), hampered);
  return lucky(b, c, edge).d20 + saveBonus(b, c, ability) >= dc;
}

export function addCondition(
  c: Combatant,
  id: ConditionId,
  rounds: number,
  source: string,
  opts: { concentration?: boolean; save?: { ability: Ability; dc: number } } = {},
): void {
  c.conditions = c.conditions.filter((x) => x.id !== id);
  c.conditions.push({
    id,
    rounds,
    source,
    concentration: opts.concentration ?? false,
    save: opts.save ?? null,
  });
}

const removeCondition = (c: Combatant, id: ConditionId): void => {
  c.conditions = c.conditions.filter((x) => x.id !== id);
};

function dropConcentration(b: Battle, caster: Combatant): void {
  if (!caster.concentrating) return;
  caster.concentrating = null;
  for (const c of Object.values(b.combat.combatants)) {
    c.conditions = c.conditions.filter((x) => !(x.concentration && x.source === caster.id));
  }
}

// ------------------------------------------------------------------ damage and healing

function adjustForType(b: Battle, target: Combatant, amount: number, type: DamageType): number {
  const monster = monsterOf(target);
  const hero = heroOf(b, target);
  if (monster?.immune?.includes(type)) return 0;
  let result = amount;
  if (monster?.resist?.includes(type)) result = Math.floor(result / 2);
  if (monster?.vulnerable?.includes(type)) result *= 2;
  if (hero?.species === 'tiefling' && type === 'fire') result = Math.floor(result / 2);
  if (hero?.species === 'dwarf' && type === 'poison') result = Math.floor(result / 2);
  return result;
}

export function dealDamage(
  b: Battle,
  target: Combatant,
  amount: number,
  type: DamageType,
  opts: { critical?: boolean } = {},
): number {
  const dealt = adjustForType(b, target, amount, type);
  if (dealt <= 0 || target.dead) return 0;

  if (target.hp === 0) {
    target.stable = false;
    target.deathSaves.failures += opts.critical ? 2 : 1;
    checkDeath(b, target);
    return dealt;
  }

  target.hp = Math.max(0, target.hp - dealt);
  removeCondition(target, 'asleep');
  const hero = heroOf(b, target);
  if (target.hp === 0 && hero && hero.resources.relentless > 0) {
    hero.resources.relentless = 0;
    target.hp = 1;
    say(b, 'info', `${target.name} refuses to fall.`, target);
  }
  if (target.hp === 0) {
    fall(b, target);
  } else if (target.concentrating) {
    const dc = Math.max(10, Math.floor(dealt / 2));
    if (!rollSave(b, target, 'con', dc)) {
      const name = SPELLS[target.concentrating]?.name ?? 'their spell';
      dropConcentration(b, target);
      say(b, 'info', `${target.name} loses concentration on ${name}.`, target);
    }
  }
  return dealt;
}

function fall(b: Battle, c: Combatant): void {
  dropConcentration(b, c);
  c.conditions = [];
  if (c.side === 'foe') {
    c.dead = true;
    say(b, 'down', `${c.name} is slain.`, c);
  } else {
    c.deathSaves = { successes: 0, failures: 0 };
    c.stable = false;
    say(b, 'down', `${c.name} falls unconscious.`, c);
  }
  checkOutcome(b);
}

function checkDeath(b: Battle, c: Combatant): void {
  if (c.deathSaves.failures < 3) return;
  c.dead = true;
  const hero = heroOf(b, c);
  if (hero) hero.status = 'dead';
  say(b, 'down', `${c.name} has died.`, c);
  checkOutcome(b);
}

export function restoreHp(c: Combatant, amount: number): number {
  if (c.dead) return 0;
  const before = c.hp;
  c.hp = Math.min(c.maxHp, c.hp + amount);
  if (before === 0 && c.hp > 0) {
    c.deathSaves = { successes: 0, failures: 0 };
    c.stable = false;
    addCondition(c, 'prone', 99, c.id);
  }
  return c.hp - before;
}

function checkOutcome(b: Battle): void {
  const all = Object.values(b.combat.combatants);
  if (!all.some((c) => c.side === 'foe' && isUp(c))) b.combat.outcome = 'victory';
  else if (!all.some((c) => c.side === 'party' && isUp(c))) b.combat.outcome = 'defeat';
}

// ------------------------------------------------------------------ attacks

interface AttackProfile {
  name: string;
  toHit: number;
  damage: string;
  damageBonus: number;
  type: DamageType;
  range: number;
  melee: boolean;
  critOn: number;
  weapon: boolean;
}

function adjacentFoes(b: Battle, c: Combatant): Combatant[] {
  return Object.values(b.combat.combatants).filter(
    (o) => o.side !== c.side && isUp(o) && !isHelpless(o) && distance(o.pos, c.pos) <= 1,
  );
}

function allyBeside(b: Battle, attacker: Combatant, target: Combatant): boolean {
  return Object.values(b.combat.combatants).some(
    (o) =>
      o.id !== attacker.id &&
      o.side === attacker.side &&
      isUp(o) &&
      !isHelpless(o) &&
      distance(o.pos, target.pos) <= 1,
  );
}

export function attackEdge(
  b: Battle,
  attacker: Combatant,
  target: Combatant,
  melee: boolean,
): Edge {
  const near = distance(attacker.pos, target.pos) <= 1;
  const prone = has(target, 'prone');
  const advantage =
    isHelpless(target) ||
    has(target, 'restrained') ||
    has(target, 'outlined') ||
    (prone && near) ||
    Boolean(monsterOf(attacker)?.packTactics && allyBeside(b, attacker, target));
  const disadvantage =
    has(target, 'dodging') ||
    has(attacker, 'poisoned') ||
    has(attacker, 'restrained') ||
    has(attacker, 'prone') ||
    has(attacker, 'mocked') ||
    has(attacker, 'frightened') ||
    (prone && !near) ||
    (!melee && adjacentFoes(b, attacker).length > 0);
  return combineEdge(advantage, disadvantage);
}

/** Roll one attack and apply its damage. Returns whether it hit. */
function strike(b: Battle, attacker: Combatant, target: Combatant, p: AttackProfile): boolean {
  const edge = attackEdge(b, attacker, target, p.melee);
  const roll = lucky(b, attacker, edge);
  removeCondition(attacker, 'mocked');

  let bonus = p.toHit;
  if (has(attacker, 'blessed')) bonus += b.rng.die(4);
  if (has(attacker, 'inspired')) {
    bonus += b.rng.die(6);
    removeCondition(attacker, 'inspired');
  }
  const cover = !p.melee && hasCover(getMap(b.combat.mapId), attacker.pos, target.pos) ? 2 : 0;
  const ac = effectiveAc(target) + cover;
  const total = roll.d20 + bonus;
  const natural = roll.d20 >= p.critOn;
  const hit = roll.d20 !== 1 && (natural || total >= ac);
  const how =
    edge === 'none' ? '' : edge === 'advantage' ? ' with advantage' : ' with disadvantage';
  if (!hit) {
    say(
      b,
      'miss',
      `${attacker.name} misses ${target.name} with ${p.name}${how} (${total} vs ${ac}).`,
      attacker,
    );
    return false;
  }

  const critical = natural || (isHelpless(target) && distance(attacker.pos, target.pos) <= 1);
  let damage = rollDice(b.rng, p.damage, { critical }).total + p.damageBonus;
  const extras: string[] = [];
  const hero = heroOf(b, attacker);
  const own = current(b.combat).id === attacker.id;
  if (
    p.weapon &&
    has(target, 'marked') &&
    target.conditions.some((c) => c.id === 'marked' && c.source === attacker.id)
  ) {
    damage += rollDice(b.rng, '1d6', { critical }).total;
    extras.push("Hunter's Mark");
  }
  if (p.weapon && hero?.classId === 'ranger' && target.hp < target.maxHp) {
    damage += rollDice(b.rng, '1d4', { critical }).total;
  }
  if (
    p.weapon &&
    hero?.classId === 'rogue' &&
    own &&
    !b.combat.turn.sneakUsed &&
    edge !== 'disadvantage'
  ) {
    if (edge === 'advantage' || allyBeside(b, attacker, target)) {
      b.combat.turn.sneakUsed = true;
      damage += rollDice(b.rng, `${Math.ceil(hero.level / 2)}d6`, { critical }).total;
      extras.push('Sneak Attack');
    }
  }
  const defender = heroOf(b, target);
  if (defender?.classId === 'rogue' && defender.level >= 5 && !target.dodged && target.hp > 0) {
    target.dodged = true;
    damage = Math.floor(damage / 2);
    extras.push(`${target.name} dodges the worst of it`);
  }

  const amount = Math.max(1, damage);
  const shown = adjustForType(b, target, amount, p.type);
  const note = extras.length > 0 ? ` (${extras.join(', ')})` : '';
  const opener = critical ? 'Critical hit! ' : '';
  say(
    b,
    critical ? 'crit' : 'hit',
    `${opener}${attacker.name} hits ${target.name} with ${p.name}${how} for ${shown} ${p.type} damage${note}.`,
    attacker,
  );
  dealDamage(b, target, amount, p.type, { critical });
  return true;
}

export function monsterStrike(
  b: Battle,
  attacker: Combatant,
  target: Combatant,
  attack: MonsterAttack,
): void {
  const hit = strike(b, attacker, target, {
    name: attack.name,
    toHit: attack.bonus,
    damage: attack.damage,
    damageBonus: 0,
    type: attack.type,
    range: attack.range,
    melee: attack.range <= 1,
    critOn: 20,
    weapon: true,
  });
  const { rider } = attack;
  if (!hit || !rider || !isUp(target) || has(target, rider.condition)) return;
  if (rollSave(b, target, rider.save, rider.dc)) return;
  const repeats = rider.condition === 'restrained' || rider.condition === 'paralyzed';
  addCondition(target, rider.condition, rider.rounds, attacker.id, {
    save: repeats ? { ability: rider.save, dc: rider.dc } : undefined,
  });
  say(b, 'info', `${target.name} is ${rider.condition}.`, target);
}

// ------------------------------------------------------------------ movement

/** Walk a path one tile at a time, giving enemies their opportunity attacks. */
export function walk(b: Battle, mover: Combatant, path: Point[]): void {
  removeCondition(mover, 'prone');
  for (const step of path) {
    if (!has(mover, 'disengaged')) {
      for (const foe of Object.values(b.combat.combatants)) {
        const leaving = distance(foe.pos, mover.pos) <= 1 && distance(foe.pos, step) > 1;
        if (foe.side === mover.side || !isUp(foe) || isHelpless(foe) || !foe.reaction || !leaving)
          continue;
        if (has(foe, 'frightened')) continue;
        foe.reaction = false;
        say(b, 'info', `${foe.name} strikes as ${mover.name} moves away.`, foe);
        const hero = heroOf(b, foe);
        if (hero) {
          const stats = weaponStats(hero);
          if (stats.weapon.ranged) continue;
          strike(b, foe, mover, heroProfile(hero, stats));
        } else {
          const melee = monsterOf(foe)!.attacks.find((a) => a.range <= 1);
          if (melee) monsterStrike(b, foe, mover, melee);
        }
        if (!isUp(mover) || isHelpless(mover)) return;
      }
    }
    mover.pos = step;
  }
}

function heroProfile(hero: Hero, stats = weaponStats(hero)): AttackProfile {
  return {
    name: stats.weapon.name,
    toHit: stats.toHit,
    damage: stats.weapon.damage,
    damageBonus: stats.damageBonus,
    type: stats.weapon.type,
    range: stats.weapon.range,
    melee: !stats.weapon.ranged,
    critOn: hero.classId === 'fighter' && hero.level >= 3 ? 19 : 20,
    weapon: true,
  };
}

// ------------------------------------------------------------------ turn order

export function beginTurn(b: Battle): void {
  const { combat } = b;
  const c = current(combat);
  // Effects this creature placed on others run down at the start of its turn.
  for (const other of Object.values(combat.combatants)) {
    for (const condition of other.conditions) if (condition.source === c.id) condition.rounds -= 1;
    other.conditions = other.conditions.filter((x) => x.rounds > 0);
  }
  const lasting = Object.values(combat.combatants).some((o) =>
    o.conditions.some((x) => x.concentration && x.source === c.id),
  );
  if (c.concentrating && !lasting) c.concentrating = null;

  c.reaction = true;
  c.dodged = false;
  if (c.dead) return;
  if (c.side === 'party' && c.hp === 0 && !c.stable) deathSave(b, c);

  const able = isUp(c) && !isHelpless(c);
  combat.turn = {
    moveLeft: able ? speedOf(c) : 0,
    action: able,
    bonus: able,
    attacksLeft: 0,
    sneakUsed: false,
  };
  if (able && has(c, 'prone')) combat.turn.moveLeft = Math.ceil(combat.turn.moveLeft / 2);
}

function deathSave(b: Battle, c: Combatant): void {
  const { d20 } = lucky(b, c, 'none');
  if (d20 === 20) {
    restoreHp(c, 1);
    say(b, 'heal', `${c.name} rolls a natural 20 and gasps back to life!`, c);
    return;
  }
  if (d20 >= 10) c.deathSaves.successes += 1;
  else c.deathSaves.failures += d20 === 1 ? 2 : 1;
  const { successes, failures } = c.deathSaves;
  say(
    b,
    'info',
    `${c.name} fights for life: ${successes} saved, ${Math.min(3, failures)} failed.`,
    c,
  );
  if (successes >= 3) {
    c.stable = true;
    say(b, 'info', `${c.name} is stable.`, c);
  }
  checkDeath(b, c);
}

/** End the current turn and start the next one. */
export function advance(b: Battle): void {
  const { combat } = b;
  const ending = current(combat);
  if (isUp(ending)) {
    for (const condition of [...ending.conditions]) {
      if (!condition.save) continue;
      const { ability, dc } = condition.save;
      const base = lucky(b, ending, 'none').d20 + saveBonus(b, ending, ability);
      if (base >= dc) {
        removeCondition(ending, condition.id);
        say(b, 'info', `${ending.name} shakes off being ${condition.id}.`, ending);
      }
    }
  }
  if (combat.outcome) return;
  combat.turnIndex += 1;
  if (combat.turnIndex >= combat.order.length) {
    combat.turnIndex = 0;
    combat.round += 1;
  }
  beginTurn(b);
}

// ------------------------------------------------------------------ player actions

function needAction(b: Battle): void {
  if (!b.combat.turn.action) throw new RuleError('You have already used your action.');
}
function needBonus(b: Battle): void {
  if (!b.combat.turn.bonus) throw new RuleError('You have already used your bonus action.');
}

function findTarget(b: Battle, id: string | undefined): Combatant {
  const target = id ? b.combat.combatants[id] : undefined;
  if (!target || target.dead) throw new RuleError('Choose a target.');
  return target;
}

function checkRange(b: Battle, from: Point, to: Point, range: number): void {
  if (distance(from, to) > range) throw new RuleError('That is out of range.');
  if (!hasSight(getMap(b.combat.mapId), from, to)) throw new RuleError('A wall is in the way.');
}

export function heroAct(b: Battle, me: Combatant, action: CombatAction): void {
  const hero = heroOf(b, me);
  if (!hero) throw new RuleError('Only heroes take commands.');
  const { turn } = b.combat;

  switch (action.do) {
    case 'move': {
      const reach = reachable(b.combat, me, turn.moveLeft).get(key(action.to));
      if (!reach) throw new RuleError('You cannot reach that spot this turn.');
      walk(b, me, reach.path);
      turn.moveLeft -= reach.cost;
      return;
    }

    case 'attack': {
      const target = findTarget(b, action.target);
      if (target.side === me.side) throw new RuleError('That is an ally.');
      const profile = heroProfile(hero);
      checkRange(b, me.pos, target.pos, profile.range);
      if (turn.attacksLeft > 0) {
        turn.attacksLeft -= 1;
      } else {
        needAction(b);
        turn.action = false;
        const extra = hero.level >= 5 && (hero.classId === 'fighter' || hero.classId === 'ranger');
        turn.attacksLeft = extra ? 1 : 0;
      }
      strike(b, me, target, profile);
      return;
    }

    case 'cast':
      castSpell(b, me, hero, action);
      return;

    case 'dash':
    case 'disengage': {
      const cunning = hero.classId === 'rogue' && hero.level >= 2 && turn.bonus;
      if (cunning) {
        turn.bonus = false;
      } else {
        needAction(b);
        turn.action = false;
      }
      if (action.do === 'dash') turn.moveLeft += speedOf(me);
      else addCondition(me, 'disengaged', 1, me.id);
      say(b, 'info', `${me.name} ${action.do === 'dash' ? 'dashes' : 'disengages'}.`, me);
      return;
    }

    case 'dodge':
      needAction(b);
      turn.action = false;
      addCondition(me, 'dodging', 1, me.id);
      say(b, 'info', `${me.name} takes a defensive stance.`, me);
      return;

    case 'secondWind': {
      needBonus(b);
      if (hero.resources.secondWind < 1)
        throw new RuleError('Second Wind is spent until you rest.');
      turn.bonus = false;
      hero.resources.secondWind -= 1;
      const healed = restoreHp(me, rollDice(b.rng, '1d10').total + hero.level);
      say(b, 'heal', `${me.name} catches a second wind and recovers ${healed} hit points.`, me);
      return;
    }

    case 'actionSurge':
      if (hero.resources.actionSurge < 1)
        throw new RuleError('Action Surge is spent until you rest.');
      if (turn.action) throw new RuleError('You still have your action.');
      hero.resources.actionSurge -= 1;
      turn.action = true;
      say(b, 'info', `${me.name} surges into action again!`, me);
      return;

    case 'turnUndead': {
      needAction(b);
      if (hero.resources.turnUndead < 1)
        throw new RuleError('Turn Undead is spent until you rest.');
      turn.action = false;
      hero.resources.turnUndead -= 1;
      say(b, 'spell', `${me.name} raises a holy symbol and commands the dead to flee!`, me);
      const { dc } = spellNumbers(hero);
      for (const foe of Object.values(b.combat.combatants)) {
        if (monsterOf(foe)?.kind !== 'undead' || !isUp(foe) || distance(foe.pos, me.pos) > 6)
          continue;
        if (!rollSave(b, foe, 'wis', dc)) {
          addCondition(foe, 'frightened', 3, me.id);
          say(b, 'info', `${foe.name} recoils in terror.`, foe);
        }
      }
      return;
    }

    case 'inspire': {
      needBonus(b);
      if (hero.resources.inspiration < 1)
        throw new RuleError('You have no inspiration left until you rest.');
      const target = findTarget(b, action.target);
      if (target.side !== me.side || target.id === me.id)
        throw new RuleError('Choose an ally to inspire.');
      checkRange(b, me.pos, target.pos, 12);
      turn.bonus = false;
      hero.resources.inspiration -= 1;
      addCondition(target, 'inspired', 10, me.id);
      say(b, 'info', `${me.name} inspires ${target.name}.`, me);
      return;
    }

    case 'potion': {
      const item = getItem(action.item);
      const index = hero.items.findIndex((id) => id === action.item);
      if (item?.kind !== 'consumable' || !item.heal || index < 0)
        throw new RuleError('You are not carrying that.');
      const target = findTarget(b, action.target);
      if (target.side !== me.side) throw new RuleError('Choose an ally.');
      if (distance(me.pos, target.pos) > 1) throw new RuleError('You need to be next to them.');
      needBonus(b);
      turn.bonus = false;
      hero.items.splice(index, 1);
      const healed = restoreHp(target, rollDice(b.rng, item.heal).total);
      const who = target.id === me.id ? 'drinks' : `gives ${target.name}`;
      say(b, 'heal', `${me.name} ${who} a ${item.name}, restoring ${healed} hit points.`, me);
      return;
    }

    case 'endTurn':
      return;
  }
}

/** Cantrips gain a second damage die at level 5. */
export function spellDamage(spell: Spell, level: number, slot: number): string[] {
  if (!spell.damage) return [];
  const { dice, perSlot } = spell.damage;
  if (spell.level === 0) return level >= 5 ? [dice, dice] : [dice];
  return perSlot ? [dice, ...Array.from({ length: slot - spell.level }, () => perSlot)] : [dice];
}

function castSpell(
  b: Battle,
  me: Combatant,
  hero: Hero,
  action: Extract<CombatAction, { do: 'cast' }>,
): void {
  const spell = SPELLS[action.spell];
  if (!spell || !heroSpells(hero).some((s) => s.id === spell.id))
    throw new RuleError('You do not know that spell.');
  const slot = spell.level === 0 ? 0 : Math.max(spell.level, action.slot);
  if (slot > 0 && (hero.slots[slot - 1] ?? 0) < 1)
    throw new RuleError('You have no spell slots of that level left.');
  if (spell.bonusAction) needBonus(b);
  else needAction(b);

  const map = getMap(b.combat.mapId);
  const all = Object.values(b.combat.combatants).filter((c) => !c.dead);
  const { target: shape } = spell;
  const sculpt = (hero.classId === 'wizard' && hero.level >= 2) || spell.id === 'spiritGuardians';
  let targets: Combatant[] = [];

  switch (shape.kind) {
    case 'enemy':
    case 'ally': {
      const target = findTarget(b, action.target);
      if ((target.side === me.side) !== (shape.kind === 'ally')) {
        throw new RuleError(shape.kind === 'ally' ? 'Choose an ally.' : 'Choose an enemy.');
      }
      checkRange(b, me.pos, target.pos, spell.range);
      targets = [target];
      break;
    }
    case 'allies':
      targets = all
        .filter((c) => c.side === me.side && distance(c.pos, me.pos) <= spell.range)
        .sort((x, y) =>
          spell.heal
            ? x.hp / x.maxHp - y.hp / y.maxHp
            : distance(x.pos, me.pos) - distance(y.pos, me.pos),
        )
        .slice(0, shape.max);
      break;
    case 'self':
      targets = [me];
      break;
    case 'burst':
    case 'cone': {
      const point = spell.range === 0 ? me.pos : action.point;
      if (!point) throw new RuleError('Choose where to aim.');
      if (shape.kind === 'burst') checkRange(b, me.pos, point, spell.range);
      else if (samePoint(point, me.pos)) throw new RuleError('Choose a direction.');
      const area =
        shape.kind === 'burst'
          ? burst(map, point, shape.radius)
          : cone(map, me.pos, point, shape.length);
      const tiles = new Set(area.map(key));
      targets = all.filter(
        (c) => tiles.has(key(c.pos)) && c.id !== me.id && !(sculpt && c.side === me.side),
      );
      if (targets.length === 0) throw new RuleError('Nobody would be caught in that.');
      break;
    }
    case 'teleport': {
      const point = action.point;
      if (!point) throw new RuleError('Choose where to appear.');
      checkRange(b, me.pos, point, spell.range);
      if (isBlocked(map, point) || occupantAt(b.combat, point))
        throw new RuleError('That spot is taken.');
      break;
    }
  }

  // Everything is valid, so pay for it.
  if (spell.bonusAction) b.combat.turn.bonus = false;
  else b.combat.turn.action = false;
  if (slot > 0) hero.slots[slot - 1]! -= 1;
  if (spell.concentration) {
    dropConcentration(b, me);
    me.concentrating = spell.id;
  }
  say(b, 'spell', `${me.name} casts ${spell.name}.`, me);

  if (shape.kind === 'teleport') {
    me.pos = action.point!;
    return;
  }

  const numbers = spellNumbers(hero);
  const dice = spellDamage(spell, hero.level, slot);
  const rollAll = () => dice.reduce((sum, d) => sum + rollDice(b.rng, d).total, 0);
  const condition = (target: Combatant) => {
    if (!spell.condition || !isUp(target)) return;
    if (
      spell.condition.id === 'paralyzed' &&
      monsterOf(target) &&
      monsterOf(target)!.kind !== 'humanoid'
    ) {
      say(b, 'info', `${target.name} is not affected.`, target);
      return;
    }
    const lingering = spell.save && ['paralyzed', 'restrained'].includes(spell.condition.id);
    addCondition(target, spell.condition.id, spell.condition.rounds, me.id, {
      concentration: spell.concentration,
      save: lingering ? { ability: spell.save!, dc: numbers.dc } : undefined,
    });
  };

  if (spell.heal) {
    for (const target of targets) {
      const parts = [
        spell.heal.dice,
        ...Array.from({ length: slot - spell.level }, () => spell.heal!.perSlot),
      ];
      const life = hero.classId === 'cleric' ? 2 + slot : 0;
      const amount =
        parts.reduce((sum, d) => sum + rollDice(b.rng, d).total, 0) + numbers.modifier + life;
      const healed = restoreHp(target, amount);
      if (healed > 0) say(b, 'heal', `${target.name} recovers ${healed} hit points.`, target);
    }
    return;
  }

  if (spell.attack) {
    const target = targets[0]!;
    const shots = (spell.darts ?? 1) + (spell.darts ? slot - spell.level : 0);
    for (let i = 0; i < shots && isUp(target); i++) {
      const [first, ...rest] = dice;
      const extra = rest.reduce((sum, d) => sum + rollDice(b.rng, d).total, 0);
      const hit = strike(b, me, target, {
        name: spell.name,
        toHit: numbers.attack,
        damage: first!,
        damageBonus: extra,
        type: spell.damage!.type,
        range: spell.range,
        melee: false,
        critOn: 20,
        weapon: false,
      });
      if (hit) condition(target);
    }
    return;
  }

  if (spell.save) {
    const rolled = rollAll();
    for (const target of targets) {
      const saved = rollSave(b, target, spell.save, numbers.dc);
      if (spell.damage) {
        const amount = saved ? (spell.damage.halfOnSave ? Math.floor(rolled / 2) : 0) : rolled;
        if (amount > 0) {
          const shown = adjustForType(b, target, amount, spell.damage.type);
          say(
            b,
            'hit',
            `${target.name} ${saved ? 'resists, but still takes' : 'takes'} ${shown} ${spell.damage.type} damage.`,
            target,
          );
          dealDamage(b, target, amount, spell.damage.type);
        } else {
          say(b, 'miss', `${target.name} avoids it.`, target);
        }
      } else if (saved) {
        say(b, 'miss', `${target.name} resists.`, target);
      }
      if (!saved) condition(target);
    }
    if (
      spell.concentration &&
      !Object.values(b.combat.combatants).some((c) =>
        c.conditions.some((x) => x.source === me.id && x.concentration),
      )
    ) {
      me.concentrating = null;
    }
    return;
  }

  if (spell.darts && spell.damage) {
    const target = targets[0]!;
    let total = 0;
    for (let i = 0; i < spell.darts + (slot - spell.level); i++) total += rollAll();
    const shown = adjustForType(b, target, total, spell.damage.type);
    say(b, 'hit', `${target.name} takes ${shown} ${spell.damage.type} damage.`, target);
    dealDamage(b, target, total, spell.damage.type);
    return;
  }

  for (const target of targets) condition(target);
}
