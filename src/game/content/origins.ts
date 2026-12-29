import type { AbilityScores, Skill } from '../rules';

export const SPECIES_IDS = ['human', 'elf', 'dwarf', 'halfling', 'halfOrc', 'tiefling'] as const;
export type SpeciesId = (typeof SPECIES_IDS)[number];

export interface Species {
  id: SpeciesId;
  name: string;
  blurb: string;
  bonuses: Partial<AbilityScores>;
  /** Tiles per turn. */
  speed: number;
  trait: { name: string; description: string };
}

export const SPECIES: Record<SpeciesId, Species> = {
  human: {
    id: 'human',
    name: 'Human',
    blurb: 'Adaptable, ambitious and found everywhere trouble is.',
    bonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
    speed: 6,
    trait: { name: 'Versatile', description: '+1 to every ability score.' },
  },
  elf: {
    id: 'elf',
    name: 'Elf',
    blurb: 'Long-lived and keen-eyed, with an old connection to magic.',
    bonuses: { dex: 2, wis: 1 },
    speed: 7,
    trait: {
      name: 'Fleet of Foot',
      description: 'Moves 35 feet a turn, and is always trained in Perception.',
    },
  },
  dwarf: {
    id: 'dwarf',
    name: 'Dwarf',
    blurb: 'Stubborn as bedrock and about as easy to knock down.',
    bonuses: { con: 2, wis: 1 },
    speed: 5,
    trait: { name: 'Stone Blood', description: '+1 hit point per level, and resistant to poison.' },
  },
  halfling: {
    id: 'halfling',
    name: 'Halfling',
    blurb: 'Small, cheerful, and suspiciously fortunate.',
    bonuses: { dex: 2, cha: 1 },
    speed: 5,
    trait: { name: 'Lucky', description: 'Rerolls a natural 1 on attacks, checks and saves.' },
  },
  halfOrc: {
    id: 'halfOrc',
    name: 'Half-Orc',
    blurb: 'Fierce, loyal, and very hard to kill.',
    bonuses: { str: 2, con: 1 },
    speed: 6,
    trait: { name: 'Relentless', description: 'Once a day, drops to 1 hit point instead of 0.' },
  },
  tiefling: {
    id: 'tiefling',
    name: 'Tiefling',
    blurb: 'Marked by an infernal bargain somebody else made.',
    bonuses: { cha: 2, int: 1 },
    speed: 6,
    trait: { name: 'Hellish Resistance', description: 'Takes half damage from fire.' },
  },
};

export const BACKGROUND_IDS = [
  'soldier',
  'scholar',
  'outlaw',
  'acolyte',
  'wanderer',
  'performer',
] as const;
export type BackgroundId = (typeof BACKGROUND_IDS)[number];

export interface Background {
  id: BackgroundId;
  name: string;
  blurb: string;
  skills: [Skill, Skill];
  gold: number;
}

export const BACKGROUNDS: Record<BackgroundId, Background> = {
  soldier: {
    id: 'soldier',
    name: 'Soldier',
    blurb: 'You marched under a banner you no longer carry.',
    skills: ['athletics', 'intimidation'],
    gold: 10,
  },
  scholar: {
    id: 'scholar',
    name: 'Scholar',
    blurb: 'You left the library to see if the books were right.',
    skills: ['arcana', 'history'],
    gold: 10,
  },
  outlaw: {
    id: 'outlaw',
    name: 'Outlaw',
    blurb: 'Somewhere, there is a poster with your face on it.',
    skills: ['stealth', 'deception'],
    gold: 15,
  },
  acolyte: {
    id: 'acolyte',
    name: 'Acolyte',
    blurb: 'Raised in a temple, and still on speaking terms with it.',
    skills: ['insight', 'religion'],
    gold: 15,
  },
  wanderer: {
    id: 'wanderer',
    name: 'Wanderer',
    blurb: 'You know the road better than any town along it.',
    skills: ['survival', 'perception'],
    gold: 10,
  },
  performer: {
    id: 'performer',
    name: 'Performer',
    blurb: 'Every tavern owes you a drink, or the reverse.',
    skills: ['performance', 'persuasion'],
    gold: 15,
  },
};
