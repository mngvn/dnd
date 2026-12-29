import { z } from 'zod';
import { ABILITIES } from '../rules';

export const pointSchema = z.object({ x: z.number().int().min(0), y: z.number().int().min(0) });
export type Point = z.infer<typeof pointSchema>;

export const CONDITION_IDS = [
  'restrained',
  'paralyzed',
  'outlined',
  'mocked',
  'slowed',
  'blessed',
  'shielded',
  'marked',
  'asleep',
  'poisoned',
  'prone',
  'dodging',
  'disengaged',
  'frightened',
  'inspired',
] as const;
export type ConditionId = (typeof CONDITION_IDS)[number];

export const conditionSchema = z.object({
  id: z.enum(CONDITION_IDS),
  /** Counts down at the start of the source's turns. */
  rounds: z.number().int(),
  source: z.string(),
  concentration: z.boolean(),
  /** When set, the creature repeats this save at the end of each of its turns. */
  save: z.object({ ability: z.enum(ABILITIES), dc: z.number().int() }).nullable(),
});
export type Condition = z.infer<typeof conditionSchema>;

export const combatantSchema = z.object({
  id: z.string(),
  side: z.enum(['party', 'foe']),
  name: z.string(),
  glyph: z.string(),
  /** User id for heroes, content id for monsters. */
  ref: z.string(),
  pos: pointSchema,
  hp: z.number().int().min(0),
  maxHp: z.number().int().min(1),
  ac: z.number().int(),
  speed: z.number().int(),
  initiative: z.number(),
  conditions: z.array(conditionSchema),
  concentrating: z.string().nullable(),
  reaction: z.boolean(),
  /** Used for Uncanny Dodge, which works once per round. */
  dodged: z.boolean(),
  deathSaves: z.object({ successes: z.number().int(), failures: z.number().int() }),
  stable: z.boolean(),
  dead: z.boolean(),
});
export type Combatant = z.infer<typeof combatantSchema>;

export const combatLogSchema = z.object({
  id: z.number().int(),
  round: z.number().int(),
  actor: z.string().nullable(),
  tone: z.enum(['hit', 'miss', 'crit', 'heal', 'down', 'info', 'spell']),
  text: z.string(),
});
export type CombatLogEntry = z.infer<typeof combatLogSchema>;

export const turnSchema = z.object({
  moveLeft: z.number().int().min(0),
  action: z.boolean(),
  bonus: z.boolean(),
  attacksLeft: z.number().int().min(0),
  sneakUsed: z.boolean(),
});
export type Turn = z.infer<typeof turnSchema>;

export const combatSchema = z.object({
  mapId: z.string(),
  round: z.number().int(),
  order: z.array(z.string()),
  turnIndex: z.number().int(),
  turn: turnSchema,
  combatants: z.record(z.string(), combatantSchema),
  log: z.array(combatLogSchema),
  nextLogId: z.number().int(),
  outcome: z.enum(['victory', 'defeat']).nullable(),
});
export type Combat = z.infer<typeof combatSchema>;

export const combatActionSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('move'), to: pointSchema }),
  z.object({ do: z.literal('attack'), target: z.string() }),
  z.object({
    do: z.literal('cast'),
    spell: z.string(),
    slot: z.number().int().min(0).max(3),
    target: z.string().optional(),
    point: pointSchema.optional(),
  }),
  z.object({ do: z.literal('dash') }),
  z.object({ do: z.literal('disengage') }),
  z.object({ do: z.literal('dodge') }),
  z.object({ do: z.literal('secondWind') }),
  z.object({ do: z.literal('actionSurge') }),
  z.object({ do: z.literal('turnUndead') }),
  z.object({ do: z.literal('inspire'), target: z.string() }),
  z.object({ do: z.literal('potion'), item: z.string(), target: z.string() }),
  z.object({ do: z.literal('endTurn') }),
]);
export type CombatAction = z.infer<typeof combatActionSchema>;
