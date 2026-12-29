import type { Ability, AbilityScores, Skill } from '../rules';
import type { ItemId } from './items';

export const CLASS_IDS = ['fighter', 'rogue', 'wizard', 'cleric', 'ranger', 'bard'] as const;
export type ClassId = (typeof CLASS_IDS)[number];

export interface ClassFeature {
  level: number;
  name: string;
  description: string;
}

export interface HeroClass {
  id: ClassId;
  name: string;
  blurb: string;
  hitDie: number;
  primary: Ability;
  saves: [Ability, Ability];
  spellAbility: Ability | null;
  armor: 'none' | 'light' | 'medium' | 'heavy';
  shields: boolean;
  skillChoices: number;
  skills: Skill[];
  /** Suggested scores before species bonuses; also the point-buy starting position. */
  scores: AbilityScores;
  gear: {
    items: ItemId[];
    weapon: ItemId;
    offWeapon?: ItemId;
    armor: ItemId | null;
    shield: boolean;
  };
  features: ClassFeature[];
}

export const CLASSES: Record<ClassId, HeroClass> = {
  fighter: {
    id: 'fighter',
    name: 'Fighter',
    blurb: 'Holds the line. Heavy armour, reliable damage, and the last one standing.',
    hitDie: 10,
    primary: 'str',
    saves: ['str', 'con'],
    spellAbility: null,
    armor: 'heavy',
    shields: true,
    skillChoices: 2,
    skills: [
      'acrobatics',
      'athletics',
      'history',
      'insight',
      'intimidation',
      'perception',
      'survival',
    ],
    scores: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
    gear: {
      items: ['longsword', 'crossbow', 'chainMail', 'shield', 'healingPotion'],
      weapon: 'longsword',
      armor: 'chainMail',
      shield: true,
    },
    features: [
      {
        level: 1,
        name: 'Second Wind',
        description: 'Bonus action: regain 1d10 + your level hit points. Once per rest.',
      },
      { level: 1, name: 'Defensive Style', description: '+1 armour class while wearing armour.' },
      {
        level: 2,
        name: 'Action Surge',
        description: 'Take one extra action on your turn. Once per rest.',
      },
      {
        level: 3,
        name: 'Improved Critical',
        description: 'Weapon attacks are critical hits on a 19 or 20.',
      },
      {
        level: 5,
        name: 'Extra Attack',
        description: 'Attack twice when you take the Attack action.',
      },
    ],
  },
  rogue: {
    id: 'rogue',
    name: 'Rogue',
    blurb: 'Slips past guards and strikes where it hurts. Deadly beside an ally.',
    hitDie: 8,
    primary: 'dex',
    saves: ['dex', 'int'],
    spellAbility: null,
    armor: 'light',
    shields: false,
    skillChoices: 4,
    skills: [
      'acrobatics',
      'athletics',
      'deception',
      'insight',
      'intimidation',
      'investigation',
      'perception',
      'persuasion',
      'sleightOfHand',
      'stealth',
    ],
    scores: { str: 8, dex: 15, con: 14, int: 13, wis: 10, cha: 12 },
    gear: {
      items: ['rapier', 'shortbow', 'leather', 'healingPotion'],
      weapon: 'rapier',
      armor: 'leather',
      shield: false,
    },
    features: [
      {
        level: 1,
        name: 'Sneak Attack',
        description:
          'Once per turn, deal extra damage when you have advantage or an ally is next to your target.',
      },
      {
        level: 1,
        name: 'Expertise',
        description: 'Double proficiency in Stealth and Sleight of Hand when trained in them.',
      },
      { level: 2, name: 'Cunning Action', description: 'Dash or Disengage as a bonus action.' },
      {
        level: 5,
        name: 'Uncanny Dodge',
        description: 'The first attack to hit you each round deals half damage.',
      },
    ],
  },
  wizard: {
    id: 'wizard',
    name: 'Wizard',
    blurb: 'Fragile and formidable. Reshapes a battlefield with a few words.',
    hitDie: 6,
    primary: 'int',
    saves: ['int', 'wis'],
    spellAbility: 'int',
    armor: 'none',
    shields: false,
    skillChoices: 2,
    skills: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'],
    scores: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    gear: {
      items: ['quarterstaff', 'dagger', 'healingPotion'],
      weapon: 'quarterstaff',
      armor: null,
      shield: false,
    },
    features: [
      { level: 1, name: 'Spellcasting', description: 'Cast wizard spells using Intelligence.' },
      {
        level: 1,
        name: 'Arcane Recovery',
        description: 'Your first short rest each day also restores a spell slot.',
      },
      { level: 2, name: 'Sculpt Spells', description: 'Your area spells never harm your allies.' },
    ],
  },
  cleric: {
    id: 'cleric',
    name: 'Cleric',
    blurb: 'Keeps the party alive, and makes the dead regret getting up.',
    hitDie: 8,
    primary: 'wis',
    saves: ['wis', 'cha'],
    spellAbility: 'wis',
    armor: 'medium',
    shields: true,
    skillChoices: 2,
    skills: ['history', 'insight', 'medicine', 'persuasion', 'religion'],
    scores: { str: 14, dex: 10, con: 13, int: 8, wis: 15, cha: 12 },
    gear: {
      items: ['mace', 'scaleMail', 'shield', 'healingPotion'],
      weapon: 'mace',
      armor: 'scaleMail',
      shield: true,
    },
    features: [
      { level: 1, name: 'Spellcasting', description: 'Cast cleric spells using Wisdom.' },
      {
        level: 1,
        name: 'Disciple of Life',
        description: 'Healing spells restore extra hit points: 2 + the spell level.',
      },
      {
        level: 2,
        name: 'Turn Undead',
        description: 'Undead within 30 feet must save or flee in fear. Once per rest.',
      },
    ],
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    blurb: 'Reads the wild like a book and rarely misses from the treeline.',
    hitDie: 10,
    primary: 'dex',
    saves: ['str', 'dex'],
    spellAbility: 'wis',
    armor: 'medium',
    shields: true,
    skillChoices: 3,
    skills: [
      'animalHandling',
      'athletics',
      'insight',
      'investigation',
      'nature',
      'perception',
      'stealth',
      'survival',
    ],
    scores: { str: 12, dex: 15, con: 13, int: 8, wis: 14, cha: 10 },
    gear: {
      items: ['longbow', 'shortsword', 'studdedLeather', 'healingPotion'],
      weapon: 'longbow',
      armor: 'studdedLeather',
      shield: false,
    },
    features: [
      {
        level: 1,
        name: "Hunter's Eye",
        description: '+1d4 damage against a creature that is already wounded.',
      },
      { level: 2, name: 'Archery', description: '+2 to attack rolls with ranged weapons.' },
      { level: 2, name: 'Spellcasting', description: 'Cast ranger spells using Wisdom.' },
      {
        level: 5,
        name: 'Extra Attack',
        description: 'Attack twice when you take the Attack action.',
      },
    ],
  },
  bard: {
    id: 'bard',
    name: 'Bard',
    blurb: 'Talks the party into trouble, then sings it back out again.',
    hitDie: 8,
    primary: 'cha',
    saves: ['dex', 'cha'],
    spellAbility: 'cha',
    armor: 'light',
    shields: false,
    skillChoices: 3,
    skills: [
      'acrobatics',
      'deception',
      'history',
      'insight',
      'intimidation',
      'investigation',
      'perception',
      'performance',
      'persuasion',
      'sleightOfHand',
      'stealth',
    ],
    scores: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 },
    gear: {
      items: ['rapier', 'leather', 'dagger', 'healingPotion'],
      weapon: 'rapier',
      armor: 'leather',
      shield: false,
    },
    features: [
      { level: 1, name: 'Spellcasting', description: 'Cast bard spells using Charisma.' },
      {
        level: 1,
        name: 'Bardic Inspiration',
        description:
          'Bonus action: an ally adds 1d6 to their next attack. Uses equal your Charisma modifier per rest.',
      },
      {
        level: 2,
        name: 'Jack of All Trades',
        description: 'Add half your proficiency to skills you are not trained in.',
      },
    ],
  },
};
