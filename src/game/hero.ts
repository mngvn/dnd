import { z } from 'zod';
import { CLASSES, CLASS_IDS } from './content/classes';
import { getItem, ITEMS, ITEM_IDS, type Weapon } from './content/items';
import { BACKGROUNDS, BACKGROUND_IDS, SPECIES, SPECIES_IDS } from './content/origins';
import { knownSpells, spellSlots, type Spell } from './content/spells';
import { rollDice } from './dice';
import {
  ABILITIES,
  abilityModifier,
  levelForXp,
  POINT_BUY_BUDGET,
  pointBuyCost,
  proficiencyBonus,
  SKILLS,
  SKILL_IDS,
  type Ability,
  type AbilityScores,
  type Skill,
} from './rules';
import type { Rng } from './rng';

const score = z.number().int().min(1).max(24);
export const abilityScoresSchema = z.object({
  str: score,
  dex: score,
  con: score,
  int: score,
  wis: score,
  cha: score,
});

/** What a player submits. Everything else on the sheet is worked out from it. */
export const heroDraftSchema = z.object({
  name: z.string().trim().min(1).max(30),
  species: z.enum(SPECIES_IDS),
  classId: z.enum(CLASS_IDS),
  background: z.enum(BACKGROUND_IDS),
  scores: abilityScoresSchema,
  skills: z.array(z.enum(SKILL_IDS)).max(6),
  story: z.string().trim().max(400).default(''),
});
export type HeroDraft = z.infer<typeof heroDraftSchema>;

export const resourcesSchema = z.object({
  secondWind: z.number().int().min(0),
  actionSurge: z.number().int().min(0),
  turnUndead: z.number().int().min(0),
  inspiration: z.number().int().min(0),
  arcaneRecovery: z.number().int().min(0),
  relentless: z.number().int().min(0),
});
export type Resources = z.infer<typeof resourcesSchema>;

export const heroSchema = z.object({
  userId: z.string(),
  name: z.string(),
  species: z.enum(SPECIES_IDS),
  classId: z.enum(CLASS_IDS),
  background: z.enum(BACKGROUND_IDS),
  story: z.string(),
  scores: abilityScoresSchema,
  skills: z.array(z.enum(SKILL_IDS)),
  level: z.number().int().min(1).max(5),
  xp: z.number().int().min(0),
  hp: z.number().int().min(0),
  hitDice: z.number().int().min(0),
  slots: z.array(z.number().int().min(0)),
  resources: resourcesSchema,
  items: z.array(z.enum(ITEM_IDS)),
  weapon: z.enum(ITEM_IDS),
  armor: z.enum(ITEM_IDS).nullable(),
  shield: z.boolean(),
  poisoned: z.boolean().default(false),
  status: z.enum(['alive', 'dead']),
});
export type Hero = z.infer<typeof heroSchema>;

export class RuleError extends Error {}

export function maxHp(hero: Pick<Hero, 'classId' | 'species' | 'level' | 'scores'>): number {
  const { hitDie } = CLASSES[hero.classId];
  const con = abilityModifier(hero.scores.con);
  const perLevel = hitDie / 2 + 1 + con;
  const dwarf = hero.species === 'dwarf' ? hero.level : 0;
  return Math.max(hero.level, hitDie + con + (hero.level - 1) * perLevel + dwarf);
}

function maxResources(hero: Pick<Hero, 'classId' | 'species' | 'level' | 'scores'>): Resources {
  const is = (id: Hero['classId'], level = 1) => hero.classId === id && hero.level >= level;
  return {
    secondWind: is('fighter') ? 1 : 0,
    actionSurge: is('fighter', 2) ? 1 : 0,
    turnUndead: is('cleric', 2) ? 1 : 0,
    inspiration: is('bard') ? Math.max(1, abilityModifier(hero.scores.cha)) : 0,
    arcaneRecovery: is('wizard') ? 1 : 0,
    relentless: hero.species === 'halfOrc' ? 1 : 0,
  };
}

export function createHero(userId: string, draft: HeroDraft, level = 1): Hero {
  const cls = CLASSES[draft.classId];
  const species = SPECIES[draft.species];
  const background = BACKGROUNDS[draft.background];

  const cost = pointBuyCost(draft.scores);
  if (cost === null) throw new RuleError('Each ability score must start between 8 and 15.');
  if (cost > POINT_BUY_BUDGET) throw new RuleError('Those ability scores cost too many points.');

  const chosen = [...new Set(draft.skills)];
  if (chosen.length !== cls.skillChoices || chosen.some((s) => !cls.skills.includes(s))) {
    throw new RuleError(`Choose ${cls.skillChoices} skills from the ${cls.name} list.`);
  }

  const scores = { ...draft.scores };
  for (const ability of ABILITIES) scores[ability] += species.bonuses[ability] ?? 0;
  if (level >= 4) scores[cls.primary] = Math.min(20, scores[cls.primary] + 2);

  const skills = new Set<Skill>([...chosen, ...background.skills]);
  if (draft.species === 'elf') skills.add('perception');

  const base = { classId: draft.classId, species: draft.species, level, scores };
  return {
    ...base,
    userId,
    name: draft.name,
    background: draft.background,
    story: draft.story,
    skills: [...skills],
    xp: 0,
    hp: maxHp(base),
    hitDice: level,
    slots: spellSlots(draft.classId, level),
    resources: maxResources(base),
    items: [...cls.gear.items],
    weapon: cls.gear.weapon,
    armor: cls.gear.armor,
    shield: cls.gear.shield,
    poisoned: false,
    status: 'alive',
  };
}

export function armorClass(hero: Hero): number {
  const dex = abilityModifier(hero.scores.dex);
  const armor = hero.armor ? getItem(hero.armor) : undefined;
  let ac = 10 + dex;
  if (armor?.kind === 'armor') {
    if (armor.weight === 'light') ac = armor.ac + dex;
    else if (armor.weight === 'medium') ac = armor.ac + Math.min(2, dex);
    else ac = armor.ac;
    if (hero.classId === 'fighter') ac += 1;
  } else if (hero.classId === 'wizard') {
    // Mage Armor is assumed: every wizard keeps it running, so there is nothing to track.
    ac = 13 + dex;
  }
  return ac + (hero.shield ? ITEMS.shield.ac : 0);
}

export function savingThrow(hero: Hero, ability: Ability): number {
  const trained = CLASSES[hero.classId].saves.includes(ability);
  return abilityModifier(hero.scores[ability]) + (trained ? proficiencyBonus(hero.level) : 0);
}

export function skillBonus(hero: Hero, skill: Skill): number {
  const prof = proficiencyBonus(hero.level);
  const base = abilityModifier(hero.scores[SKILLS[skill].ability]);
  if (hero.skills.includes(skill)) {
    const expert = hero.classId === 'rogue' && (skill === 'stealth' || skill === 'sleightOfHand');
    return base + (expert ? prof * 2 : prof);
  }
  return base + (hero.classId === 'bard' && hero.level >= 2 ? Math.floor(prof / 2) : 0);
}

export interface WeaponStats {
  weapon: Weapon;
  toHit: number;
  damageBonus: number;
}

export function weaponStats(hero: Hero, itemId: string = hero.weapon): WeaponStats {
  const item = getItem(itemId);
  if (item?.kind !== 'weapon') throw new RuleError('That is not a weapon.');
  const str = abilityModifier(hero.scores.str);
  const dex = abilityModifier(hero.scores.dex);
  const mod = item.ranged ? dex : item.finesse ? Math.max(str, dex) : str;
  const magic = item.magic ?? 0;
  const archery = item.ranged && hero.classId === 'ranger' && hero.level >= 2 ? 2 : 0;
  return {
    weapon: item,
    toHit: mod + proficiencyBonus(hero.level) + magic + archery,
    damageBonus: mod + magic,
  };
}

export function spellNumbers(hero: Hero): { attack: number; dc: number; modifier: number } {
  const ability = CLASSES[hero.classId].spellAbility;
  const modifier = ability ? abilityModifier(hero.scores[ability]) : 0;
  const prof = proficiencyBonus(hero.level);
  return { attack: modifier + prof, dc: 8 + modifier + prof, modifier };
}

export function heroSpells(hero: Hero): Spell[] {
  return CLASSES[hero.classId].spellAbility ? knownSpells(hero.classId, hero.level) : [];
}

export function maxSlots(hero: Hero): number[] {
  return spellSlots(hero.classId, hero.level);
}

/** Add XP and apply any level gained. Returns the new level when the hero levelled up. */
export function awardXp(hero: Hero, amount: number): number | null {
  hero.xp += Math.max(0, Math.round(amount));
  const target = levelForXp(hero.xp);
  if (target <= hero.level) return null;
  const before = maxHp(hero);
  if (hero.level < 4 && target >= 4) {
    const { primary } = CLASSES[hero.classId];
    hero.scores[primary] = Math.min(20, hero.scores[primary] + 2);
  }
  hero.hitDice += target - hero.level;
  const oldSlots = maxSlots(hero);
  const oldResources = maxResources(hero);
  hero.level = target;
  hero.hp = Math.min(maxHp(hero), hero.hp + (maxHp(hero) - before));
  hero.slots = maxSlots(hero).map((max, i) => max - ((oldSlots[i] ?? 0) - (hero.slots[i] ?? 0)));
  const nextResources = maxResources(hero);
  for (const key of Object.keys(nextResources) as (keyof Resources)[]) {
    hero.resources[key] += nextResources[key] - oldResources[key];
  }
  return target;
}

export function heal(hero: Hero, amount: number): number {
  const before = hero.hp;
  hero.hp = Math.min(maxHp(hero), hero.hp + Math.max(0, amount));
  return hero.hp - before;
}

/** Spend hit dice until healthy, and recover short-rest abilities. */
export function shortRest(hero: Hero, rng: Rng): number {
  const con = abilityModifier(hero.scores.con);
  let healed = 0;
  while (hero.hitDice > 0 && maxHp(hero) - hero.hp >= CLASSES[hero.classId].hitDie / 2) {
    hero.hitDice -= 1;
    healed += heal(
      hero,
      Math.max(1, rollDice(rng, `1d${CLASSES[hero.classId].hitDie}`).total + con),
    );
  }
  const full = maxResources(hero);
  hero.resources.secondWind = full.secondWind;
  hero.resources.actionSurge = full.actionSurge;
  hero.resources.turnUndead = full.turnUndead;
  hero.resources.inspiration = full.inspiration;
  if (hero.resources.arcaneRecovery > 0) {
    const index = maxSlots(hero).findIndex((max, i) => (hero.slots[i] ?? 0) < max);
    if (index >= 0) {
      hero.slots[index] = (hero.slots[index] ?? 0) + 1;
      hero.resources.arcaneRecovery = 0;
    }
  }
  return healed;
}

export function longRest(hero: Hero): void {
  hero.hp = maxHp(hero);
  hero.hitDice = hero.level;
  hero.slots = maxSlots(hero);
  hero.resources = maxResources(hero);
  hero.poisoned = false;
}

/** Whether the hero's training lets them use an item. */
export function canEquip(hero: Hero, itemId: string): boolean {
  const item = getItem(itemId);
  const cls = CLASSES[hero.classId];
  if (item?.kind === 'weapon') return true;
  if (item?.kind === 'shield') return cls.shields;
  if (item?.kind === 'armor') {
    const order = ['none', 'light', 'medium', 'heavy'];
    return order.indexOf(item.weight) <= order.indexOf(cls.armor);
  }
  return false;
}

export function equip(hero: Hero, itemId: Hero['weapon']): void {
  if (!hero.items.includes(itemId)) throw new RuleError('You are not carrying that.');
  if (!canEquip(hero, itemId)) throw new RuleError('Your training does not cover that item.');
  const item = getItem(itemId)!;
  if (item.kind === 'weapon') {
    hero.weapon = itemId;
    if (item.twoHanded) hero.shield = false;
  } else if (item.kind === 'armor') {
    hero.armor = hero.armor === itemId ? null : itemId;
  } else if (item.kind === 'shield') {
    const held = getItem(hero.weapon);
    if (!hero.shield && held?.kind === 'weapon' && held.twoHanded) {
      throw new RuleError('You need a free hand for a shield.');
    }
    hero.shield = !hero.shield;
  }
}

/** Ready-made heroes for people who want to start playing right away. */
export function premadeHero(classId: Hero['classId']): HeroDraft {
  const presets = {
    fighter: {
      name: 'Bram Holloway',
      species: 'human',
      background: 'soldier',
      skills: ['perception', 'survival'],
      story: 'The last gate-guard of a town that no longer has a gate.',
    },
    rogue: {
      name: 'Pip Underbough',
      species: 'halfling',
      background: 'outlaw',
      skills: ['acrobatics', 'investigation', 'perception', 'sleightOfHand'],
      story: 'Returned something she stole, once. Everyone was furious.',
    },
    wizard: {
      name: 'Ysolde Marrow',
      species: 'elf',
      background: 'scholar',
      skills: ['investigation', 'insight'],
      story: 'Expelled for being right about the thing in the archive.',
    },
    cleric: {
      name: 'Dagna Emberhand',
      species: 'dwarf',
      background: 'acolyte',
      skills: ['medicine', 'persuasion'],
      story: 'Tends a flame that has not gone out in nine hundred years.',
    },
    ranger: {
      name: 'Corin Ashlark',
      species: 'halfOrc',
      background: 'wanderer',
      skills: ['athletics', 'nature', 'stealth'],
      story: 'Maps the places other maps leave blank.',
    },
    bard: {
      name: 'Lisette Quill',
      species: 'tiefling',
      background: 'performer',
      skills: ['deception', 'insight', 'perception'],
      story: 'Is writing the ballad of this party, and needs a better ending.',
    },
  } as const satisfies Record<
    Hero['classId'],
    Omit<HeroDraft, 'classId' | 'scores' | 'skills'> & { skills: readonly Skill[] }
  >;
  const preset = presets[classId];
  const scores: AbilityScores = { ...CLASSES[classId].scores };
  return { ...preset, classId, scores, skills: [...preset.skills] };
}
