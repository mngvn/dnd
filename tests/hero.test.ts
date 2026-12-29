import { describe, expect, it } from 'vitest';
import { CLASSES, CLASS_IDS } from '@/game/content/classes';
import {
  armorClass,
  awardXp,
  createHero,
  equip,
  longRest,
  maxHp,
  premadeHero,
  savingThrow,
  shortRest,
  skillBonus,
  weaponStats,
} from '@/game/hero';
import { combineEdge, parseDice, rollDice } from '@/game/dice';
import { Rng } from '@/game/rng';
import { pointBuyCost, POINT_BUY_BUDGET } from '@/game/rules';

describe('dice', () => {
  it('parses standard notation and rejects nonsense', () => {
    expect(parseDice('2d6+3')).toEqual({ count: 2, sides: 6, bonus: 3 });
    expect(parseDice('d20')).toEqual({ count: 1, sides: 20, bonus: 0 });
    expect(parseDice('1d8 - 1')).toEqual({ count: 1, sides: 8, bonus: -1 });
    for (const bad of ['', 'd', '99d6', '1d1', '2d6+', 'drop table'])
      expect(parseDice(bad)).toBeNull();
  });

  it('is repeatable from a seed, and doubles dice but not the bonus on a critical', () => {
    expect(rollDice(new Rng(5), '4d6')).toEqual(rollDice(new Rng(5), '4d6'));
    const crit = rollDice(new Rng(1), '2d6+3', { critical: true });
    expect(crit.rolls).toHaveLength(4);
    expect(crit.total).toBe(crit.rolls.reduce((a, b) => a + b) + 3);
  });

  it('cancels advantage against disadvantage', () => {
    expect(combineEdge(true, true)).toBe('none');
    expect(combineEdge(true, false)).toBe('advantage');
  });

  it('rolls a fair d20', () => {
    const rng = new Rng(42);
    const counts = new Array<number>(21).fill(0);
    for (let i = 0; i < 20_000; i++) counts[rng.die(20)]! += 1;
    expect(counts[0]).toBe(0);
    for (const n of counts.slice(1)) expect(Math.abs(n - 1000)).toBeLessThan(150);
  });
});

describe('hero creation', () => {
  it('builds a legal premade for every class', () => {
    for (const id of CLASS_IDS) {
      expect(pointBuyCost(CLASSES[id].scores)).toBeLessThanOrEqual(POINT_BUY_BUDGET);
      const hero = createHero('u', premadeHero(id));
      expect(hero.hp).toBe(maxHp(hero));
      expect(hero.level).toBe(1);
    }
  });

  it('works out a level 1 human fighter as the rules do', () => {
    const hero = createHero('u', premadeHero('fighter'));
    expect(hero.scores.str).toBe(16);
    expect(maxHp(hero)).toBe(12); // d10 max + 2 Constitution
    expect(armorClass(hero)).toBe(19); // chain 16 + shield 2 + style 1
    expect(weaponStats(hero)).toMatchObject({ toHit: 5, damageBonus: 3 });
    expect(savingThrow(hero, 'str')).toBe(5);
    expect(skillBonus(hero, 'athletics')).toBe(5);
  });

  it('rejects cheating', () => {
    const draft = premadeHero('wizard');
    expect(() =>
      createHero('u', {
        ...draft,
        scores: { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 },
      }),
    ).toThrow(/too many points/);
    expect(() => createHero('u', { ...draft, scores: { ...draft.scores, int: 18 } })).toThrow(
      /between 8 and 15/,
    );
    expect(() => createHero('u', { ...draft, skills: ['athletics', 'stealth'] })).toThrow(
      /Choose 2 skills/,
    );
  });
});

describe('progression', () => {
  it('levels up, raising hit points, slots and class resources', () => {
    const hero = createHero('u', premadeHero('cleric'));
    hero.slots = [0];
    expect(awardXp(hero, 299)).toBeNull();
    expect(awardXp(hero, 1)).toBe(2);
    expect(hero.hp).toBe(maxHp(hero));
    expect(hero.slots).toEqual([1]); // one new slot; the spent ones stay spent
    expect(hero.resources.turnUndead).toBe(1);
  });

  it('can jump several levels at once and stops at the cap', () => {
    const hero = createHero('u', premadeHero('fighter'));
    expect(awardXp(hero, 1_000_000)).toBe(5);
    expect(hero.scores.str).toBe(18);
    expect(awardXp(hero, 1_000_000)).toBeNull();
  });
});

describe('rest and equipment', () => {
  it('short rest spends hit dice; long rest restores everything', () => {
    const hero = createHero('u', premadeHero('wizard'));
    hero.hp = 1;
    hero.slots = [0];
    expect(shortRest(hero, new Rng(3))).toBeGreaterThan(0);
    expect(hero.hitDice).toBe(0);
    expect(hero.slots).toEqual([1]);
    longRest(hero);
    expect(hero.hp).toBe(maxHp(hero));
    expect(hero.slots).toEqual([2]);
  });

  it('respects training and free hands', () => {
    const wizard = createHero('u', premadeHero('wizard'));
    wizard.items.push('chainMail');
    expect(() => equip(wizard, 'chainMail')).toThrow(/training/);
    const fighter = createHero('u', premadeHero('fighter'));
    equip(fighter, 'crossbow');
    expect(fighter.shield).toBe(false);
    expect(() => equip(fighter, 'shield')).toThrow(/free hand/);
  });
});
