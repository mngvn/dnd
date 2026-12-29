import type { Ability } from '../rules';
import type { ClassId } from './classes';
import type { DamageType } from './items';

export type SpellCondition =
  | 'restrained'
  | 'paralyzed'
  | 'outlined'
  | 'mocked'
  | 'slowed'
  | 'blessed'
  | 'shielded'
  | 'marked'
  | 'asleep';

export type SpellTarget =
  | { kind: 'enemy' }
  | { kind: 'ally' }
  /** Up to `max` allies nearest the caster, chosen automatically. */
  | { kind: 'allies'; max: number }
  | { kind: 'self' }
  /** Everyone within `radius` tiles of a chosen point. */
  | { kind: 'burst'; radius: number }
  /** A cone from the caster towards a chosen point. */
  | { kind: 'cone'; length: number }
  | { kind: 'teleport' };

export interface Spell {
  id: string;
  name: string;
  level: 0 | 1 | 2 | 3;
  classes: ClassId[];
  bonusAction?: boolean;
  /** Range in tiles. */
  range: number;
  target: SpellTarget;
  /** Roll to hit, or let the target save. Neither means it always works. */
  attack?: boolean;
  save?: Ability;
  damage?: { dice: string; type: DamageType; perSlot?: string; halfOnSave?: boolean };
  /** Separate hits, each rolled on its own (Magic Missile). */
  darts?: number;
  heal?: { dice: string; perSlot: string };
  condition?: { id: SpellCondition; rounds: number };
  concentration?: boolean;
  description: string;
}

const list: Spell[] = [
  // Cantrips: damage gains a die at level 5.
  {
    id: 'fireBolt',
    name: 'Fire Bolt',
    level: 0,
    classes: ['wizard'],
    range: 24,
    target: { kind: 'enemy' },
    attack: true,
    damage: { dice: '1d10', type: 'fire' },
    description: 'Hurl a streak of flame.',
  },
  {
    id: 'rayOfFrost',
    name: 'Ray of Frost',
    level: 0,
    classes: ['wizard'],
    range: 12,
    target: { kind: 'enemy' },
    attack: true,
    damage: { dice: '1d8', type: 'cold' },
    condition: { id: 'slowed', rounds: 1 },
    description: 'A freezing beam that slows the target.',
  },
  {
    id: 'sacredFlame',
    name: 'Sacred Flame',
    level: 0,
    classes: ['cleric'],
    range: 12,
    target: { kind: 'enemy' },
    save: 'dex',
    damage: { dice: '1d8', type: 'radiant' },
    description: 'Radiance falls on a foe. Cover does not help them.',
  },
  {
    id: 'viciousMockery',
    name: 'Vicious Mockery',
    level: 0,
    classes: ['bard'],
    range: 12,
    target: { kind: 'enemy' },
    save: 'wis',
    damage: { dice: '1d4', type: 'psychic' },
    condition: { id: 'mocked', rounds: 1 },
    description: 'An insult so cutting that their next attack has disadvantage.',
  },
  // Level 1
  {
    id: 'magicMissile',
    name: 'Magic Missile',
    level: 1,
    classes: ['wizard'],
    range: 24,
    target: { kind: 'enemy' },
    darts: 3,
    damage: { dice: '1d4+1', type: 'force' },
    description: 'Three darts that never miss, plus one per higher slot.',
  },
  {
    id: 'burningHands',
    name: 'Burning Hands',
    level: 1,
    classes: ['wizard'],
    range: 3,
    target: { kind: 'cone', length: 3 },
    save: 'dex',
    damage: { dice: '3d6', type: 'fire', perSlot: '1d6', halfOnSave: true },
    description: 'A fan of flame from your fingertips.',
  },
  {
    id: 'sleep',
    name: 'Sleep',
    level: 1,
    classes: ['wizard', 'bard'],
    range: 18,
    target: { kind: 'burst', radius: 1 },
    save: 'wis',
    condition: { id: 'asleep', rounds: 3 },
    concentration: true,
    description: 'Creatures fall unconscious until hurt.',
  },
  {
    id: 'guidingBolt',
    name: 'Guiding Bolt',
    level: 1,
    classes: ['cleric'],
    range: 24,
    target: { kind: 'enemy' },
    attack: true,
    damage: { dice: '4d6', type: 'radiant', perSlot: '1d6' },
    condition: { id: 'outlined', rounds: 1 },
    description: 'A flash of light; attacks against the target have advantage for a round.',
  },
  {
    id: 'cureWounds',
    name: 'Cure Wounds',
    level: 1,
    classes: ['cleric', 'bard', 'ranger'],
    range: 1,
    target: { kind: 'ally' },
    heal: { dice: '2d8', perSlot: '2d8' },
    description: 'Heal a creature you can touch.',
  },
  {
    id: 'healingWord',
    name: 'Healing Word',
    level: 1,
    classes: ['cleric', 'bard'],
    bonusAction: true,
    range: 12,
    target: { kind: 'ally' },
    heal: { dice: '2d4', perSlot: '2d4' },
    description: 'Heal an ally from a distance, as a bonus action.',
  },
  {
    id: 'bless',
    name: 'Bless',
    level: 1,
    classes: ['cleric'],
    range: 6,
    target: { kind: 'allies', max: 3 },
    condition: { id: 'blessed', rounds: 10 },
    concentration: true,
    description: 'Three allies add 1d4 to attacks and saves.',
  },
  {
    id: 'shieldOfFaith',
    name: 'Shield of Faith',
    level: 1,
    classes: ['cleric'],
    bonusAction: true,
    range: 12,
    target: { kind: 'ally' },
    condition: { id: 'shielded', rounds: 10 },
    concentration: true,
    description: 'An ally gains +2 armour class.',
  },
  {
    id: 'thunderwave',
    name: 'Thunderwave',
    level: 1,
    classes: ['bard', 'wizard'],
    range: 3,
    target: { kind: 'cone', length: 3 },
    save: 'con',
    damage: { dice: '2d8', type: 'thunder', perSlot: '1d8', halfOnSave: true },
    description: 'A wave of thunderous force.',
  },
  {
    id: 'faerieFire',
    name: 'Faerie Fire',
    level: 1,
    classes: ['bard'],
    range: 12,
    target: { kind: 'burst', radius: 2 },
    save: 'dex',
    condition: { id: 'outlined', rounds: 10 },
    concentration: true,
    description: 'Outline foes in light; attacks against them have advantage.',
  },
  {
    id: 'huntersMark',
    name: "Hunter's Mark",
    level: 1,
    classes: ['ranger'],
    bonusAction: true,
    range: 18,
    target: { kind: 'enemy' },
    condition: { id: 'marked', rounds: 10 },
    concentration: true,
    description: 'Your weapon hits on the target deal an extra 1d6.',
  },
  {
    id: 'entangle',
    name: 'Entangle',
    level: 1,
    classes: ['ranger'],
    range: 18,
    target: { kind: 'burst', radius: 2 },
    save: 'str',
    condition: { id: 'restrained', rounds: 3 },
    concentration: true,
    description: 'Grasping vines hold creatures in place.',
  },
  // Level 2
  {
    id: 'scorchingRay',
    name: 'Scorching Ray',
    level: 2,
    classes: ['wizard'],
    range: 24,
    target: { kind: 'enemy' },
    attack: true,
    darts: 3,
    damage: { dice: '2d6', type: 'fire' },
    description: 'Three rays, each with its own attack roll.',
  },
  {
    id: 'mistyStep',
    name: 'Misty Step',
    level: 2,
    classes: ['wizard'],
    bonusAction: true,
    range: 6,
    target: { kind: 'teleport' },
    description: 'Vanish and reappear up to 30 feet away.',
  },
  {
    id: 'holdPerson',
    name: 'Hold Person',
    level: 2,
    classes: ['wizard', 'cleric', 'bard'],
    range: 12,
    target: { kind: 'enemy' },
    save: 'wis',
    condition: { id: 'paralyzed', rounds: 5 },
    concentration: true,
    description: 'Freeze a humanoid in place. Nearby hits on it are critical.',
  },
  {
    id: 'shatter',
    name: 'Shatter',
    level: 2,
    classes: ['bard', 'wizard'],
    range: 12,
    target: { kind: 'burst', radius: 2 },
    save: 'con',
    damage: { dice: '3d8', type: 'thunder', perSlot: '1d8', halfOnSave: true },
    description: 'A painfully loud ringing noise erupts.',
  },
  {
    id: 'prayerOfHealing',
    name: 'Prayer of Healing',
    level: 2,
    classes: ['cleric'],
    range: 6,
    target: { kind: 'allies', max: 5 },
    heal: { dice: '2d8', perSlot: '1d8' },
    description: 'Heal up to five nearby allies.',
  },
  // Level 3
  {
    id: 'fireball',
    name: 'Fireball',
    level: 3,
    classes: ['wizard'],
    range: 30,
    target: { kind: 'burst', radius: 4 },
    save: 'dex',
    damage: { dice: '8d6', type: 'fire', halfOnSave: true },
    description: 'A bright streak, a low roar, and then fire.',
  },
  {
    id: 'spiritGuardians',
    name: 'Radiant Burst',
    level: 3,
    classes: ['cleric'],
    range: 0,
    target: { kind: 'burst', radius: 3 },
    save: 'wis',
    damage: { dice: '5d8', type: 'radiant', halfOnSave: true },
    description: 'Holy light bursts outward from you, sparing allies.',
  },
  {
    id: 'massHealingWord',
    name: 'Mass Healing Word',
    level: 3,
    classes: ['cleric', 'bard'],
    bonusAction: true,
    range: 12,
    target: { kind: 'allies', max: 6 },
    heal: { dice: '2d4', perSlot: '1d4' },
    description: 'Heal up to six allies as a bonus action.',
  },
];

export const SPELLS: Record<string, Spell> = Object.fromEntries(
  list.map((spell) => [spell.id, spell]),
);
export const SPELL_LIST: readonly Spell[] = list;

/** Spell slots by class level. Index 0 is level-1 slots. */
const FULL_CASTER: Record<number, number[]> = {
  1: [2],
  2: [3],
  3: [4, 2],
  4: [4, 3],
  5: [4, 3, 2],
};
const HALF_CASTER: Record<number, number[]> = { 1: [], 2: [2], 3: [3], 4: [3], 5: [4, 2] };

export function spellSlots(classId: ClassId, level: number): number[] {
  if (classId === 'wizard' || classId === 'cleric' || classId === 'bard')
    return FULL_CASTER[level] ?? [];
  if (classId === 'ranger') return HALF_CASTER[level] ?? [];
  return [];
}

/** Every spell the class can cast at this level. Lists are short, so nobody has to prepare spells. */
export function knownSpells(classId: ClassId, level: number): Spell[] {
  const highest = spellSlots(classId, level).length;
  return list.filter((s) => s.classes.includes(classId) && s.level <= highest);
}
