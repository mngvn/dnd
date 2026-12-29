import { z } from 'zod';
import { ITEM_IDS } from '../content/items';
import { MAP_IDS } from '../content/maps';
import { MONSTER_IDS } from '../content/monsters';
import { SCENE_IDS } from '../content/scenes';
import { ABILITIES, SKILL_IDS } from '../rules';

/**
 * What a Dungeon Master is allowed to say. A DM (Claude, the handwritten adventure, or
 * something added later) proposes; `applyDmTurn` checks and applies. Nothing here can set hit
 * points, roll dice or decide success, so the rules hold whoever is telling the story.
 *
 * Limits live in descriptions and in `applyDmTurn`, because structured outputs do not
 * support every JSON Schema bound.
 */
export const checkRequestSchema = z.object({
  hero: z.string().describe('Exact name of the hero making the check.'),
  type: z.enum(['skill', 'save']),
  skill: z.enum(SKILL_IDS).nullable().describe('Set when type is skill.'),
  ability: z.enum(ABILITIES).nullable().describe('Set when type is save.'),
  dc: z.number().int().describe('Difficulty from 5 (trivial) to 25 (heroic). Usually 10 to 15.'),
  edge: z.enum(['none', 'advantage', 'disadvantage']),
  stakes: z.string().describe('What is at risk, in under 12 words.'),
});
export type CheckRequest = z.infer<typeof checkRequestSchema>;

export const adjudicationSchema = z.object({
  checks: z
    .array(checkRequestSchema)
    .describe('At most one per hero. Leave empty when success is certain or failure is dull.'),
});
export type Adjudication = z.infer<typeof adjudicationSchema>;

export const effectSchema = z.object({
  kind: z.enum(['damage', 'heal', 'gold', 'item', 'trinket', 'loseTrinket', 'xp']),
  hero: z.string().nullable().describe('Exact hero name, or null for the whole party.'),
  amount: z
    .string()
    .nullable()
    .describe(
      'Dice like "1d6" for damage or heal; a whole number for gold (negative to spend); small, medium or large for xp.',
    ),
  item: z.enum(ITEM_IDS).nullable().describe('Catalogue item, when kind is item.'),
  trinket: z
    .string()
    .nullable()
    .describe('Name of a story object, when kind is trinket or loseTrinket.'),
});
export type Effect = z.infer<typeof effectSchema>;

export const journalUpdateSchema = z.object({
  kind: z.enum(['quest', 'person', 'place', 'clue']),
  title: z.string().describe('Reuse the exact existing title to update an entry.'),
  body: z.string().describe('One or two sentences the players would write down.'),
  status: z.enum(['active', 'done', 'failed']),
});
export type JournalUpdate = z.infer<typeof journalUpdateSchema>;

export const dmTurnSchema = z.object({
  title: z.string().describe('Two to five words naming this moment.'),
  scene: z.enum(SCENE_IDS).describe('Backdrop that best fits where the party is now.'),
  narration: z.string().describe('What happens, in 60 to 160 words of second-person prose.'),
  suggestions: z.array(z.string()).describe('Exactly three different things the party could try.'),
  effects: z.array(effectSchema),
  journal: z.array(journalUpdateSchema),
  encounter: z
    .object({
      monsters: z.array(z.enum(MONSTER_IDS)).describe('One entry per creature.'),
      map: z.enum(MAP_IDS),
    })
    .nullable()
    .describe('Set only when a fight begins right now.'),
  safeToRest: z.boolean().describe('True when the party could sleep here undisturbed.'),
  storySoFar: z
    .string()
    .nullable()
    .describe('Null unless asked for. Then: the whole story so far in at most 250 words.'),
});
export type DmTurn = z.infer<typeof dmTurnSchema>;
