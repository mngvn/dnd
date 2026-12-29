export type DamageType =
  | 'slashing'
  | 'piercing'
  | 'bludgeoning'
  | 'fire'
  | 'cold'
  | 'lightning'
  | 'thunder'
  | 'poison'
  | 'necrotic'
  | 'radiant'
  | 'psychic'
  | 'force';

export interface Weapon {
  kind: 'weapon';
  name: string;
  damage: string;
  type: DamageType;
  /** Reach or normal range in tiles (1 tile = 5 ft). */
  range: number;
  ranged?: boolean;
  /** May use Dexterity instead of Strength. */
  finesse?: boolean;
  twoHanded?: boolean;
  /** Enchantment added to attack and damage. */
  magic?: number;
  value: number;
}

export interface Armor {
  kind: 'armor';
  name: string;
  weight: 'light' | 'medium' | 'heavy';
  ac: number;
  value: number;
}

export interface Shield {
  kind: 'shield';
  name: string;
  ac: number;
  value: number;
}

export interface Consumable {
  kind: 'consumable';
  name: string;
  heal?: string;
  description: string;
  value: number;
}

export type Item = Weapon | Armor | Shield | Consumable;

export const ITEMS = {
  dagger: {
    kind: 'weapon',
    name: 'Dagger',
    damage: '1d4',
    type: 'piercing',
    range: 1,
    finesse: true,
    value: 2,
  },
  mace: { kind: 'weapon', name: 'Mace', damage: '1d6', type: 'bludgeoning', range: 1, value: 5 },
  quarterstaff: {
    kind: 'weapon',
    name: 'Quarterstaff',
    damage: '1d8',
    type: 'bludgeoning',
    range: 1,
    twoHanded: true,
    value: 1,
  },
  shortsword: {
    kind: 'weapon',
    name: 'Shortsword',
    damage: '1d6',
    type: 'piercing',
    range: 1,
    finesse: true,
    value: 10,
  },
  rapier: {
    kind: 'weapon',
    name: 'Rapier',
    damage: '1d8',
    type: 'piercing',
    range: 1,
    finesse: true,
    value: 25,
  },
  longsword: {
    kind: 'weapon',
    name: 'Longsword',
    damage: '1d8',
    type: 'slashing',
    range: 1,
    value: 15,
  },
  warhammer: {
    kind: 'weapon',
    name: 'Warhammer',
    damage: '1d8',
    type: 'bludgeoning',
    range: 1,
    value: 15,
  },
  greatsword: {
    kind: 'weapon',
    name: 'Greatsword',
    damage: '2d6',
    type: 'slashing',
    range: 1,
    twoHanded: true,
    value: 50,
  },
  glaive: {
    kind: 'weapon',
    name: 'Glaive',
    damage: '1d10',
    type: 'slashing',
    range: 2,
    twoHanded: true,
    value: 20,
  },
  shortbow: {
    kind: 'weapon',
    name: 'Shortbow',
    damage: '1d6',
    type: 'piercing',
    range: 16,
    ranged: true,
    twoHanded: true,
    value: 25,
  },
  longbow: {
    kind: 'weapon',
    name: 'Longbow',
    damage: '1d8',
    type: 'piercing',
    range: 30,
    ranged: true,
    twoHanded: true,
    value: 50,
  },
  crossbow: {
    kind: 'weapon',
    name: 'Light Crossbow',
    damage: '1d8',
    type: 'piercing',
    range: 16,
    ranged: true,
    twoHanded: true,
    value: 25,
  },
  moonsilverBlade: {
    kind: 'weapon',
    name: 'Moonsilver Blade',
    damage: '1d8',
    type: 'slashing',
    range: 1,
    finesse: true,
    magic: 1,
    value: 400,
  },
  wardensHammer: {
    kind: 'weapon',
    name: "Warden's Hammer",
    damage: '1d8',
    type: 'bludgeoning',
    range: 1,
    magic: 1,
    value: 400,
  },
  hollowwoodBow: {
    kind: 'weapon',
    name: 'Hollowwood Bow',
    damage: '1d8',
    type: 'piercing',
    range: 30,
    ranged: true,
    twoHanded: true,
    magic: 1,
    value: 400,
  },

  leather: { kind: 'armor', name: 'Leather Armor', weight: 'light', ac: 11, value: 10 },
  studdedLeather: { kind: 'armor', name: 'Studded Leather', weight: 'light', ac: 12, value: 45 },
  chainShirt: { kind: 'armor', name: 'Chain Shirt', weight: 'medium', ac: 13, value: 50 },
  scaleMail: { kind: 'armor', name: 'Scale Mail', weight: 'medium', ac: 14, value: 50 },
  chainMail: { kind: 'armor', name: 'Chain Mail', weight: 'heavy', ac: 16, value: 75 },
  splint: { kind: 'armor', name: 'Splint Armor', weight: 'heavy', ac: 17, value: 200 },
  shield: { kind: 'shield', name: 'Shield', ac: 2, value: 10 },

  healingPotion: {
    kind: 'consumable',
    name: 'Healing Potion',
    heal: '2d4+2',
    description: 'Restores 2d4+2 hit points.',
    value: 50,
  },
  greaterHealingPotion: {
    kind: 'consumable',
    name: 'Greater Healing Potion',
    heal: '4d4+4',
    description: 'Restores 4d4+4 hit points.',
    value: 150,
  },
} as const satisfies Record<string, Item>;

export type ItemId = keyof typeof ITEMS;
export const ITEM_IDS = Object.keys(ITEMS) as [ItemId, ...ItemId[]];

export function getItem(id: string): Item | undefined {
  return (ITEMS as Record<string, Item>)[id];
}
