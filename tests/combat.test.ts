import { describe, expect, it } from 'vitest';
import { runUntilHero } from '@/game/combat/ai';
import { balanceEncounter, encounterBudget } from '@/game/combat/encounter';
import {
  addCondition,
  advance,
  attackEdge,
  current,
  dealDamage,
  heroAct,
  restoreHp,
  startCombat,
  type Battle,
} from '@/game/combat/engine';
import {
  burst,
  cone,
  distance,
  getMap,
  hasSight,
  isBlocked,
  isUp,
  key,
  reachable,
  spawnPoints,
} from '@/game/combat/grid';
import { combatSchema, type Combatant } from '@/game/combat/types';
import type { ClassId } from '@/game/content/classes';
import { MAPS } from '@/game/content/maps';
import { MONSTERS } from '@/game/content/monsters';
import { SPELL_LIST } from '@/game/content/spells';
import { awardXp, createHero, heroSpells, premadeHero, weaponStats, type Hero } from '@/game/hero';
import { Rng } from '@/game/rng';
import { ALL_CLASSES } from './helpers';

function battle(
  classes: ClassId[],
  monsters: string[],
  opts: { map?: string; seed?: number; xp?: number } = {},
): Battle {
  const heroes: Record<string, Hero> = {};
  classes.forEach((id, i) => {
    const hero = createHero(`h${i}`, premadeHero(id));
    if (opts.xp) awardXp(hero, opts.xp);
    heroes[`h${i}`] = hero;
  });
  const rng = new Rng(opts.seed ?? 1);
  return {
    heroes,
    rng,
    combat: startCombat(heroes, Object.keys(heroes), monsters, opts.map ?? 'road', rng),
  };
}

/** Put a hero on turn with a full set of actions. */
function giveTurn(b: Battle, id: string): Combatant {
  b.combat.turnIndex = b.combat.order.indexOf(id);
  b.combat.turn = { moveLeft: 6, action: true, bonus: true, attacksLeft: 0, sneakUsed: false };
  return b.combat.combatants[id]!;
}

describe('maps', () => {
  it.each(Object.values(MAPS))('$name is well formed and connected', (map) => {
    const width = map.rows[0]!.length;
    expect(map.rows.every((r) => r.length === width)).toBe(true);
    expect(spawnPoints(map, 'P').length).toBeGreaterThanOrEqual(4);
    const foes = spawnPoints(map, 'M');
    expect(foes.length).toBeGreaterThanOrEqual(3);
    const b = battle(['fighter'], ['goblin'], { map: map.id });
    const reach = reachable(b.combat, b.combat.combatants.h0!, 99);
    for (const spot of foes.slice(1)) expect(reach.has(key(spot))).toBe(true);
  });
});

describe('grid', () => {
  it('blocks sight through walls', () => {
    const map = getMap('tavern');
    expect(hasSight(map, { x: 8, y: 1 }, { x: 11, y: 1 })).toBe(false);
    expect(hasSight(map, { x: 10, y: 1 }, { x: 12, y: 1 })).toBe(true);
  });

  it('charges double for rough ground and never ends on a creature', () => {
    const b = battle(['fighter', 'cleric'], ['goblin']);
    const me = b.combat.combatants.h0!;
    me.pos = { x: 3, y: 8 };
    const reach = reachable(b.combat, me, 6);
    expect(reach.get('2,8')!.cost).toBe(2);
    for (const c of Object.values(b.combat.combatants)) expect(reach.has(key(c.pos))).toBe(false);
  });

  it('shapes areas sensibly', () => {
    const map = getMap('road');
    const ball = burst(map, { x: 7, y: 4 }, 2);
    expect(ball.every((p) => Math.hypot(p.x - 7, p.y - 4) <= 2.5)).toBe(true);
    const fan = cone(map, { x: 7, y: 7 }, { x: 7, y: 2 }, 3);
    expect(fan.length).toBeGreaterThan(3);
    expect(fan.every((p) => p.y < 7)).toBe(true);
  });
});

describe('combat rules', () => {
  it('follows 5e for advantage and disadvantage', () => {
    const b = battle(['ranger', 'fighter'], ['wolf']);
    const { h0, h1, 'foe-1': wolf } = b.combat.combatants as Record<string, Combatant>;
    h0!.pos = { x: 5, y: 5 };
    h1!.pos = { x: 1, y: 8 };
    wolf!.pos = { x: 6, y: 5 };
    expect(attackEdge(b, h0!, wolf!, false)).toBe('disadvantage'); // bow with a foe adjacent
    expect(attackEdge(b, h0!, wolf!, true)).toBe('none');
    addCondition(wolf!, 'restrained', 2, 'h1');
    expect(attackEdge(b, h0!, wolf!, true)).toBe('advantage');
    expect(attackEdge(b, h0!, wolf!, false)).toBe('none');
  });

  it('spends the action economy', () => {
    const b = battle(['fighter'], ['ogre']);
    const me = giveTurn(b, 'h0');
    me.pos = { x: 7, y: 5 };
    b.combat.combatants['foe-1']!.pos = { x: 7, y: 4 };
    heroAct(b, me, { do: 'attack', target: 'foe-1' });
    expect(() => heroAct(b, me, { do: 'attack', target: 'foe-1' })).toThrow(
      /already used your action/,
    );
    heroAct(b, me, { do: 'secondWind' });
    expect(() => heroAct(b, me, { do: 'secondWind' })).toThrow(/bonus action/);
  });

  it('gives fighters and rangers a second attack at level 5', () => {
    const b = battle(['fighter'], ['ogre'], { xp: 6500 });
    const me = giveTurn(b, 'h0');
    const foe = b.combat.combatants['foe-1']!;
    me.pos = { x: 7, y: 5 };
    foe.pos = { x: 7, y: 4 };
    foe.hp = foe.maxHp = 500;
    heroAct(b, me, { do: 'attack', target: 'foe-1' });
    heroAct(b, me, { do: 'attack', target: 'foe-1' });
    expect(() => heroAct(b, me, { do: 'attack', target: 'foe-1' })).toThrow();
    heroAct(b, me, { do: 'actionSurge' });
    heroAct(b, me, { do: 'attack', target: 'foe-1' });
  });

  it('enforces range, reach and walls', () => {
    const b = battle(['fighter'], ['goblin'], { map: 'tavern' });
    const me = giveTurn(b, 'h0');
    expect(() => heroAct(b, me, { do: 'attack', target: 'foe-1' })).toThrow(/out of range/);
    expect(() => heroAct(b, me, { do: 'move', to: { x: 13, y: 1 } })).toThrow(/cannot reach/);
  });

  it('triggers one opportunity attack when leaving reach, unless disengaged', () => {
    const setup = () => {
      const b = battle(['fighter'], ['orc']);
      const me = giveTurn(b, 'h0');
      me.pos = { x: 7, y: 5 };
      const orc = b.combat.combatants['foe-1']!;
      orc.pos = { x: 7, y: 4 };
      orc.reaction = true;
      return { b, me, orc };
    };
    const first = setup();
    heroAct(first.b, first.me, { do: 'move', to: { x: 7, y: 7 } });
    expect(first.orc.reaction).toBe(false);
    const second = setup();
    heroAct(second.b, second.me, { do: 'disengage' });
    heroAct(second.b, second.me, { do: 'move', to: { x: 7, y: 7 } });
    expect(second.orc.reaction).toBe(true);
  });

  it('applies resistance, vulnerability and immunity', () => {
    const b = battle(['fighter'], ['skeleton', 'shadow']);
    const [skeleton, shadow] = [b.combat.combatants['foe-1']!, b.combat.combatants['foe-2']!];
    expect(dealDamage(b, skeleton, 4, 'bludgeoning')).toBe(8);
    expect(dealDamage(b, skeleton, 4, 'poison')).toBe(0);
    expect(dealDamage(b, shadow, 9, 'fire')).toBe(4);
  });

  it('runs death saves, stabilises, and wakes a healed hero', () => {
    const b = battle(['fighter', 'cleric'], ['goblin']);
    const c = b.combat.combatants.h0!;
    dealDamage(b, c, 999, 'slashing');
    expect(c).toMatchObject({ hp: 0, dead: false });
    dealDamage(b, c, 5, 'slashing', { critical: true });
    expect(c.deathSaves.failures).toBe(2);
    restoreHp(c, 5);
    expect(c.hp).toBe(5);
    expect(c.deathSaves.failures).toBe(0);
    dealDamage(b, c, 999, 'slashing');
    for (let i = 0; i < 3; i++) dealDamage(b, c, 1, 'slashing');
    expect(c.dead).toBe(true);
    expect(b.heroes.h0!.status).toBe('dead');
  });

  it('lets a half-orc cheat death once', () => {
    const b = battle(['ranger'], ['goblin']);
    const c = b.combat.combatants.h0!;
    dealDamage(b, c, 999, 'slashing');
    expect(c.hp).toBe(1);
    dealDamage(b, c, 999, 'slashing');
    expect(c.hp).toBe(0);
    expect(b.combat.outcome).toBe('defeat');
  });

  it('spends slots, tracks concentration, and ends it when the caster falls', () => {
    const b = battle(['cleric', 'fighter'], ['ogre']);
    const me = giveTurn(b, 'h0');
    heroAct(b, me, { do: 'cast', spell: 'bless', slot: 1 });
    expect(b.heroes.h0!.slots).toEqual([1]);
    expect(b.combat.combatants.h1!.conditions.map((c) => c.id)).toContain('blessed');
    dealDamage(b, me, 999, 'slashing');
    expect(b.combat.combatants.h1!.conditions).toHaveLength(0);
  });

  it('does not charge for a spell that fails to target', () => {
    const b = battle(['wizard'], ['ogre'], { xp: 6500 });
    const me = giveTurn(b, 'h0');
    const before = [...b.heroes.h0!.slots];
    expect(() => heroAct(b, me, { do: 'cast', spell: 'fireball', slot: 3, point: me.pos })).toThrow(
      /Nobody/,
    );
    expect(() =>
      heroAct(b, me, { do: 'cast', spell: 'cureWounds', slot: 1, target: 'h0' }),
    ).toThrow(/do not know/);
    expect(b.heroes.h0!.slots).toEqual(before);
    expect(b.combat.turn.action).toBe(true);
  });

  it('expires effects at the start of the caster’s turn', () => {
    const b = battle(['bard'], ['ogre']);
    const me = giveTurn(b, 'h0');
    const foe = b.combat.combatants['foe-1']!;
    addCondition(foe, 'mocked', 1, me.id);
    advance(b); // to the ogre
    expect(foe.conditions).toHaveLength(1);
    advance(b); // back to the bard
    expect(foe.conditions).toHaveLength(0);
  });
});

describe('encounter balance', () => {
  it('trims fights to what the party can handle but never to nothing', () => {
    const party = [createHero('a', premadeHero('fighter')), createHero('b', premadeHero('cleric'))];
    const foes = balanceEncounter(['emberDrake', 'emberDrake', 'ogre', 'goblin', 'goblin'], party);
    expect(foes.length).toBeGreaterThan(0);
    expect(foes.reduce((n, id) => n + MONSTERS[id]!.xp, 0)).toBeLessThanOrEqual(
      encounterBudget(party) * 1.5,
    );
    expect(balanceEncounter([], party)).not.toHaveLength(0);
  });
});

/** A simple but legal player, used to exercise the whole engine. */
function botTurn(b: Battle): void {
  const me = current(b.combat);
  const hero = b.heroes[me.ref]!;
  const attempt = (action: Parameters<typeof heroAct>[2]) => {
    try {
      heroAct(b, me, action);
      return true;
    } catch {
      return false;
    }
  };
  const foes = () =>
    Object.values(b.combat.combatants)
      .filter((c) => c.side === 'foe' && isUp(c))
      .sort((x, y) => distance(x.pos, me.pos) - distance(y.pos, me.pos));
  const allies = Object.values(b.combat.combatants).filter((c) => c.side === 'party' && !c.dead);
  const hurt = allies.find((c) => c.hp < c.maxHp / 2);
  if (hurt) attempt({ do: 'potion', item: 'healingPotion', target: hurt.id });
  if (me.hp < me.maxHp / 2) attempt({ do: 'secondWind' });

  const { range } = weaponStats(hero).weapon;
  const near = foes()[0];
  if (near && distance(near.pos, me.pos) > range) {
    const spots = [...reachable(b.combat, me, b.combat.turn.moveLeft).keys()].map((k) => {
      const [x, y] = k.split(',').map(Number) as [number, number];
      return { x, y };
    });
    spots.sort((p, q) => distance(p, near.pos) - distance(q, near.pos));
    if (spots[0]) attempt({ do: 'move', to: spots[0] });
  }
  if (me.hp === 0 || b.combat.outcome) return;
  const spells = heroSpells(hero).sort((x, y) => b.rng.next() - 0.5 + (y.level - x.level) * 0.1);
  for (const spell of spells) {
    const foe = foes()[0];
    if (!foe || b.combat.outcome || me.hp === 0) return;
    const target = spell.target.kind === 'ally' ? (hurt ?? me).id : foe.id;
    attempt({ do: 'cast', spell: spell.id, slot: spell.level, target, point: foe.pos });
  }
  for (let i = 0; i < 2; i++) {
    const foe = foes()[0];
    if (foe && !b.combat.outcome) attempt({ do: 'attack', target: foe.id });
  }
}

describe('whole fights', () => {
  it('always finish with sane state, across classes, levels, monsters and maps', () => {
    let wins = 0;
    let total = 0;
    const monsterIds = Object.keys(MONSTERS);
    for (let seed = 1; seed <= 160; seed++) {
      const pick = new Rng(seed * 977);
      const classes = Array.from({ length: 2 + (seed % 3) }, () => pick.pick(ALL_CLASSES));
      const xp = [0, 300, 900, 2700, 6500][seed % 5]!;
      const draft = classes.map((id, i) => {
        const h = createHero(`h${i}`, premadeHero(id));
        if (xp) awardXp(h, xp);
        return h;
      });
      const foes = balanceEncounter(
        Array.from({ length: 4 }, () => pick.pick(monsterIds)),
        draft,
      );
      const b = battle(classes, foes, { seed, xp, map: pick.pick(Object.keys(MAPS)) });
      runUntilHero(b);
      for (let turns = 0; !b.combat.outcome; turns++) {
        if (turns > 400) throw new Error(`Fight ${seed} never ended`);
        botTurn(b);
        if (b.combat.outcome) break;
        advance(b);
        runUntilHero(b);
        const standing = Object.values(b.combat.combatants).filter((c) => !c.dead);
        expect(new Set(standing.map((c) => key(c.pos))).size).toBe(standing.length);
        for (const c of standing) {
          expect(isBlocked(getMap(b.combat.mapId), c.pos)).toBe(false);
          expect(c.hp).toBeLessThanOrEqual(c.maxHp);
        }
        for (const hero of Object.values(b.heroes))
          expect(hero.slots.every((n) => n >= 0)).toBe(true);
      }
      combatSchema.parse(b.combat);
      total += 1;
      if (b.combat.outcome === 'victory') wins += 1;
    }
    // Dangerous but fair: a clumsy bot should still win most fights, and not all of them.
    const rate = wins / total;
    console.info(`Bot win rate: ${(rate * 100).toFixed(0)}%`);
    expect(rate).toBeGreaterThan(0.6);
    expect(rate).toBeLessThan(0.99);
  });

  it('can cast every spell in the book', () => {
    for (const spell of SPELL_LIST) {
      const classId = spell.classes[0]!;
      const b = battle([classId, 'fighter'], ['bandit', 'orc'], { xp: 6500 });
      const me = giveTurn(b, 'h0');
      me.pos = { x: 7, y: 5 };
      b.combat.combatants['foe-1']!.pos = { x: 7, y: 4 };
      b.combat.combatants['foe-2']!.pos = { x: 6, y: 4 };
      const friendly = spell.target.kind === 'ally';
      const point = spell.target.kind === 'teleport' ? { x: 9, y: 7 } : { x: 7, y: 4 };
      heroAct(b, me, {
        do: 'cast',
        spell: spell.id,
        slot: Math.max(1, spell.level),
        target: friendly ? 'h0' : 'foe-1',
        point,
      });
      expect(b.combat.log.some((l) => l.text.includes(spell.name))).toBe(true);
    }
  });
});
