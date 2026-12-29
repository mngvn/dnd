import type { AbilityScores } from '../rules';
import type { DamageType } from './items';

export interface MonsterAttack {
  name: string;
  bonus: number;
  damage: string;
  type: DamageType;
  range: number;
  /** Extra effect on a hit unless the target makes a save. */
  rider?: {
    save: 'str' | 'con';
    dc: number;
    condition: 'poisoned' | 'prone' | 'restrained' | 'paralyzed';
    rounds: number;
  };
}

export interface Monster {
  id: string;
  name: string;
  kind: 'humanoid' | 'beast' | 'undead' | 'monstrosity' | 'giant' | 'dragon' | 'fiend';
  glyph: string;
  ac: number;
  hp: number;
  speed: number;
  scores: AbilityScores;
  attacks: MonsterAttack[];
  multiattack: number;
  xp: number;
  resist?: DamageType[];
  vulnerable?: DamageType[];
  immune?: DamageType[];
  /** Advantage when an ally is next to the target. */
  packTactics?: boolean;
  /** Picks the weakest target it can reach, rather than the nearest. */
  cunning?: boolean;
  boss?: boolean;
}

const s = (
  str: number,
  dex: number,
  con: number,
  int: number,
  wis: number,
  cha: number,
): AbilityScores => ({ str, dex, con, int, wis, cha });

const list: Monster[] = [
  {
    id: 'giantRat',
    name: 'Giant Rat',
    kind: 'beast',
    glyph: 'R',
    ac: 12,
    hp: 7,
    speed: 6,
    scores: s(7, 15, 11, 2, 10, 4),
    multiattack: 1,
    xp: 25,
    packTactics: true,
    attacks: [{ name: 'Bite', bonus: 4, damage: '1d4+2', type: 'piercing', range: 1 }],
  },
  {
    id: 'kobold',
    name: 'Kobold',
    kind: 'humanoid',
    glyph: 'K',
    ac: 12,
    hp: 5,
    speed: 6,
    scores: s(7, 15, 9, 8, 7, 8),
    multiattack: 1,
    xp: 25,
    packTactics: true,
    attacks: [
      { name: 'Dagger', bonus: 4, damage: '1d4+2', type: 'piercing', range: 1 },
      { name: 'Sling', bonus: 4, damage: '1d4+2', type: 'bludgeoning', range: 6 },
    ],
  },
  {
    id: 'bandit',
    name: 'Bandit',
    kind: 'humanoid',
    glyph: 'B',
    ac: 12,
    hp: 11,
    speed: 6,
    scores: s(11, 12, 12, 10, 10, 10),
    multiattack: 1,
    xp: 25,
    attacks: [
      { name: 'Scimitar', bonus: 3, damage: '1d6+1', type: 'slashing', range: 1 },
      { name: 'Light Crossbow', bonus: 3, damage: '1d8+1', type: 'piercing', range: 16 },
    ],
  },
  {
    id: 'cultist',
    name: 'Cultist',
    kind: 'humanoid',
    glyph: 'C',
    ac: 12,
    hp: 9,
    speed: 6,
    scores: s(11, 12, 10, 10, 11, 10),
    multiattack: 1,
    xp: 25,
    attacks: [{ name: 'Sickle', bonus: 3, damage: '1d6+1', type: 'slashing', range: 1 }],
  },
  {
    id: 'goblin',
    name: 'Goblin',
    kind: 'humanoid',
    glyph: 'G',
    ac: 13,
    hp: 7,
    speed: 6,
    scores: s(8, 14, 10, 10, 8, 8),
    multiattack: 1,
    xp: 50,
    cunning: true,
    attacks: [
      { name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing', range: 1 },
      { name: 'Shortbow', bonus: 4, damage: '1d6+2', type: 'piercing', range: 16 },
    ],
  },
  {
    id: 'skeleton',
    name: 'Skeleton',
    kind: 'undead',
    glyph: 'S',
    ac: 13,
    hp: 13,
    speed: 6,
    scores: s(10, 14, 15, 6, 8, 5),
    multiattack: 1,
    xp: 50,
    vulnerable: ['bludgeoning'],
    immune: ['poison'],
    attacks: [
      { name: 'Shortsword', bonus: 4, damage: '1d6+2', type: 'piercing', range: 1 },
      { name: 'Shortbow', bonus: 4, damage: '1d6+2', type: 'piercing', range: 16 },
    ],
  },
  {
    id: 'zombie',
    name: 'Zombie',
    kind: 'undead',
    glyph: 'Z',
    ac: 8,
    hp: 22,
    speed: 4,
    scores: s(13, 6, 16, 3, 6, 5),
    multiattack: 1,
    xp: 50,
    immune: ['poison'],
    attacks: [{ name: 'Slam', bonus: 3, damage: '1d6+1', type: 'bludgeoning', range: 1 }],
  },
  {
    id: 'wolf',
    name: 'Wolf',
    kind: 'beast',
    glyph: 'W',
    ac: 13,
    hp: 11,
    speed: 8,
    scores: s(12, 15, 12, 3, 12, 6),
    multiattack: 1,
    xp: 50,
    packTactics: true,
    attacks: [
      {
        name: 'Bite',
        bonus: 4,
        damage: '2d4+2',
        type: 'piercing',
        range: 1,
        rider: { save: 'str', dc: 11, condition: 'prone', rounds: 1 },
      },
    ],
  },
  {
    id: 'orc',
    name: 'Orc',
    kind: 'humanoid',
    glyph: 'O',
    ac: 13,
    hp: 15,
    speed: 6,
    scores: s(16, 12, 16, 7, 11, 10),
    multiattack: 1,
    xp: 100,
    attacks: [
      { name: 'Greataxe', bonus: 5, damage: '1d12+3', type: 'slashing', range: 1 },
      { name: 'Javelin', bonus: 5, damage: '1d6+3', type: 'piercing', range: 6 },
    ],
  },
  {
    id: 'shadow',
    name: 'Shadow',
    kind: 'undead',
    glyph: 'H',
    ac: 12,
    hp: 16,
    speed: 8,
    scores: s(6, 14, 13, 6, 10, 8),
    multiattack: 1,
    xp: 100,
    vulnerable: ['radiant'],
    resist: ['fire', 'cold', 'slashing', 'piercing', 'bludgeoning'],
    immune: ['necrotic', 'poison'],
    attacks: [{ name: 'Draining Touch', bonus: 4, damage: '2d6+2', type: 'necrotic', range: 1 }],
  },
  {
    id: 'ghoul',
    name: 'Ghoul',
    kind: 'undead',
    glyph: 'U',
    ac: 12,
    hp: 22,
    speed: 6,
    scores: s(13, 15, 10, 7, 10, 6),
    multiattack: 1,
    xp: 200,
    immune: ['poison'],
    attacks: [
      {
        name: 'Claws',
        bonus: 4,
        damage: '2d4+2',
        type: 'slashing',
        range: 1,
        rider: { save: 'con', dc: 10, condition: 'paralyzed', rounds: 1 },
      },
    ],
  },
  {
    id: 'giantSpider',
    name: 'Giant Spider',
    kind: 'beast',
    glyph: 'X',
    ac: 14,
    hp: 26,
    speed: 6,
    scores: s(14, 16, 12, 2, 11, 4),
    multiattack: 1,
    xp: 200,
    attacks: [
      {
        name: 'Bite',
        bonus: 5,
        damage: '1d8+3',
        type: 'piercing',
        range: 1,
        rider: { save: 'con', dc: 11, condition: 'poisoned', rounds: 2 },
      },
      {
        name: 'Web',
        bonus: 5,
        damage: '1',
        type: 'bludgeoning',
        range: 6,
        rider: { save: 'str', dc: 12, condition: 'restrained', rounds: 2 },
      },
    ],
  },
  {
    id: 'direWolf',
    name: 'Dire Wolf',
    kind: 'beast',
    glyph: 'D',
    ac: 14,
    hp: 37,
    speed: 10,
    scores: s(17, 15, 15, 3, 12, 7),
    multiattack: 1,
    xp: 200,
    packTactics: true,
    attacks: [
      {
        name: 'Bite',
        bonus: 5,
        damage: '2d6+3',
        type: 'piercing',
        range: 1,
        rider: { save: 'str', dc: 13, condition: 'prone', rounds: 1 },
      },
    ],
  },
  {
    id: 'goblinBoss',
    name: 'Goblin Boss',
    kind: 'humanoid',
    glyph: 'G',
    ac: 17,
    hp: 21,
    speed: 6,
    scores: s(10, 14, 10, 10, 8, 10),
    multiattack: 2,
    xp: 200,
    cunning: true,
    boss: true,
    attacks: [{ name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing', range: 1 }],
  },
  {
    id: 'banditCaptain',
    name: 'Bandit Captain',
    kind: 'humanoid',
    glyph: 'B',
    ac: 15,
    hp: 65,
    speed: 6,
    scores: s(15, 16, 14, 14, 11, 14),
    multiattack: 2,
    xp: 450,
    cunning: true,
    boss: true,
    attacks: [
      { name: 'Scimitar', bonus: 5, damage: '1d6+3', type: 'slashing', range: 1 },
      { name: 'Thrown Dagger', bonus: 5, damage: '1d4+3', type: 'piercing', range: 4 },
    ],
  },
  {
    id: 'cultFanatic',
    name: 'Cult Fanatic',
    kind: 'humanoid',
    glyph: 'F',
    ac: 13,
    hp: 33,
    speed: 6,
    scores: s(11, 14, 12, 10, 13, 14),
    multiattack: 2,
    xp: 450,
    cunning: true,
    attacks: [
      { name: 'Ritual Knife', bonus: 4, damage: '1d4+2', type: 'piercing', range: 1 },
      { name: 'Dark Bolt', bonus: 4, damage: '1d8+2', type: 'necrotic', range: 12 },
    ],
  },
  {
    id: 'ogre',
    name: 'Ogre',
    kind: 'giant',
    glyph: 'O',
    ac: 11,
    hp: 59,
    speed: 8,
    scores: s(19, 8, 16, 5, 7, 7),
    multiattack: 1,
    xp: 450,
    boss: true,
    attacks: [{ name: 'Greatclub', bonus: 6, damage: '2d8+4', type: 'bludgeoning', range: 1 }],
  },
  {
    id: 'wight',
    name: 'Wight',
    kind: 'undead',
    glyph: 'T',
    ac: 14,
    hp: 45,
    speed: 6,
    scores: s(15, 14, 16, 10, 13, 15),
    multiattack: 2,
    xp: 700,
    resist: ['necrotic'],
    immune: ['poison'],
    boss: true,
    attacks: [
      { name: 'Longsword', bonus: 4, damage: '1d8+2', type: 'slashing', range: 1 },
      { name: 'Longbow', bonus: 4, damage: '1d8+2', type: 'piercing', range: 30 },
    ],
  },
  {
    id: 'owlbear',
    name: 'Owlbear',
    kind: 'monstrosity',
    glyph: 'O',
    ac: 13,
    hp: 59,
    speed: 8,
    scores: s(20, 12, 17, 3, 12, 7),
    multiattack: 2,
    xp: 700,
    boss: true,
    attacks: [{ name: 'Claws', bonus: 7, damage: '1d8+5', type: 'slashing', range: 1 }],
  },
  {
    id: 'hellHound',
    name: 'Hell Hound',
    kind: 'fiend',
    glyph: 'H',
    ac: 15,
    hp: 45,
    speed: 10,
    scores: s(17, 12, 14, 6, 13, 6),
    multiattack: 1,
    xp: 700,
    immune: ['fire'],
    packTactics: true,
    attacks: [{ name: 'Burning Bite', bonus: 5, damage: '3d6+3', type: 'fire', range: 1 }],
  },
  {
    id: 'emberDrake',
    name: 'Ember Drake',
    kind: 'dragon',
    glyph: 'D',
    ac: 17,
    hp: 85,
    speed: 8,
    scores: s(19, 12, 17, 12, 11, 15),
    multiattack: 2,
    xp: 1800,
    immune: ['fire'],
    boss: true,
    attacks: [
      { name: 'Bite', bonus: 7, damage: '2d8+4', type: 'piercing', range: 1 },
      { name: 'Fire Spit', bonus: 6, damage: '3d6', type: 'fire', range: 8 },
    ],
  },
];

export const MONSTERS: Record<string, Monster> = Object.fromEntries(list.map((m) => [m.id, m]));
export const MONSTER_IDS = list.map((m) => m.id) as [string, ...string[]];
