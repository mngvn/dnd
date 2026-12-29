import { z } from 'zod';
import { combatSchema } from '../combat/types';
import { SCENE_IDS, SETTING_IDS, TONE_IDS } from '../content/scenes';
import { heroSchema } from '../hero';

export const settingsSchema = z.object({
  name: z.string().trim().min(1).max(60),
  setting: z.enum(SETTING_IDS),
  tone: z.enum(TONE_IDS),
  /** Topics the table does not want. Passed to the DM as hard limits. */
  limits: z.string().trim().max(300),
  dm: z.enum(['claude', 'adventure']),
  model: z.enum(['best', 'balanced', 'economy']),
  /** The host's own ceiling on AI spend for this campaign each calendar month, in US cents. */
  monthlyCapCents: z.number().int().min(50).max(20_000),
});
export type Settings = z.infer<typeof settingsSchema>;

export const checkResultSchema = z.object({
  hero: z.string(),
  label: z.string(),
  dc: z.number().int(),
  rolls: z.array(z.number().int()),
  d20: z.number().int(),
  bonus: z.number().int(),
  total: z.number().int(),
  success: z.boolean(),
  stakes: z.string(),
});
export type CheckResult = z.infer<typeof checkResultSchema>;

export const logEntrySchema = z.object({
  id: z.number().int(),
  at: z.number(),
  kind: z.enum(['narration', 'action', 'check', 'chat', 'roll', 'system']),
  author: z.string().nullable(),
  text: z.string(),
  success: z.boolean().optional(),
});
export type LogEntry = z.infer<typeof logEntrySchema>;

export const journalEntrySchema = z.object({
  id: z.number().int(),
  kind: z.enum(['quest', 'person', 'place', 'clue']),
  title: z.string(),
  body: z.string(),
  status: z.enum(['active', 'done', 'failed']),
  round: z.number().int(),
});
export type JournalEntry = z.infer<typeof journalEntrySchema>;

/** Work waiting on the DM. Stored so that a crashed or slow request can be picked up again. */
export const jobSchema = z.object({
  id: z.number().int(),
  kind: z.enum(['opening', 'round', 'aftermath', 'recap']),
  startedAt: z.number(),
  outcome: z.enum(['victory', 'defeat']).nullable(),
});
export type Job = z.infer<typeof jobSchema>;

export const campaignSchema = z.object({
  schema: z.literal(1),
  settings: settingsSchema,
  hostId: z.string(),
  phase: z.enum(['lobby', 'exploration', 'resolving', 'combat', 'finished']),
  session: z.object({ number: z.number().int(), startRound: z.number().int() }),
  /** Everyone who has joined, in order. */
  members: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Who is at the table for this session. */
  present: z.array(z.string()),
  heroes: z.record(z.string(), heroSchema),
  party: z.object({ gold: z.number().int().min(0), trinkets: z.array(z.string()) }),
  scene: z
    .object({
      title: z.string(),
      art: z.enum(SCENE_IDS),
      narration: z.string(),
      suggestions: z.array(z.string()),
      checks: z.array(checkResultSchema),
      safeToRest: z.boolean(),
    })
    .nullable(),
  round: z.number().int(),
  actions: z.record(z.string(), z.string()),
  shortRests: z.number().int(),
  combat: combatSchema.nullable(),
  job: jobSchema.nullable(),
  nextJobId: z.number().int(),
  dmError: z.string().nullable(),
  log: z.array(logEntrySchema),
  nextLogId: z.number().int(),
  journal: z.array(journalEntrySchema),
  recap: z.string().nullable(),
  /** The DM's memory: a running summary plus the last few exchanges word for word. */
  memory: z.object({
    summary: z.string(),
    recent: z.array(z.object({ party: z.string(), narration: z.string() })),
  }),
  /** Position in the handwritten adventure. */
  script: z.object({ node: z.string(), flags: z.array(z.string()) }),
  rng: z.number().int(),
});
export type CampaignState = z.infer<typeof campaignSchema>;

/** What the browser receives. Dice state, DM memory and story position stay on the server. */
export type CampaignView = Omit<CampaignState, 'rng' | 'memory' | 'script' | 'schema'>;

export function toView(state: CampaignState): CampaignView {
  const view: Partial<CampaignState> = { ...state };
  delete view.rng;
  delete view.memory;
  delete view.script;
  delete view.schema;
  return view as CampaignView;
}

export function newCampaign(
  settings: Settings,
  host: { id: string; name: string },
  seed: number,
): CampaignState {
  return {
    schema: 1,
    settings,
    hostId: host.id,
    phase: 'lobby',
    session: { number: 0, startRound: 0 },
    members: [host],
    present: [host.id],
    heroes: {},
    party: { gold: 0, trinkets: [] },
    scene: null,
    round: 0,
    actions: {},
    shortRests: 0,
    combat: null,
    job: null,
    nextJobId: 1,
    dmError: null,
    log: [],
    nextLogId: 1,
    journal: [],
    recap: null,
    memory: { summary: '', recent: [] },
    script: { node: 'start', flags: [] },
    rng: seed | 0,
  };
}
