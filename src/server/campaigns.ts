import 'server-only';
import { randomInt } from 'node:crypto';
import { and, desc, eq, gte, sql, sum } from 'drizzle-orm';
import { adventureDm } from '@/dm/adventure';
import { claudeDm } from '@/dm/claude';
import { describeActions, describeChecks } from '@/dm/party';
import { costMicros } from '@/dm/pricing';
import { DmError, type DungeonMaster } from '@/dm/types';
import {
  applyCommand,
  applyDmTurn,
  applyRecap,
  failJob,
  joinCampaign,
  rollChecks,
  type Command,
} from '@/game/campaign/reducer';
import {
  campaignSchema,
  newCampaign,
  toView,
  type CampaignState,
  type CampaignView,
  type Settings,
} from '@/game/campaign/state';
import type { User } from './auth';
import { db } from './db/client';
import { aiUsage, campaigns, members } from './db/schema';
import { AppError } from './errors';
import { readKey } from './keys';
import { announce } from './realtime';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_CAMPAIGNS = 20;
const SAVE_ATTEMPTS = 6;

export interface Snapshot {
  id: string;
  code: string;
  version: number;
  you: string;
  view: CampaignView;
  /** What the host has spent on Claude for this campaign this month. Only the host sees it. */
  spentMicros: number | null;
}

const newCode = (): string =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

export async function createCampaign(user: User, settings: Settings): Promise<string> {
  const database = await db();
  const mine = await database
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(eq(campaigns.hostId, user.id));
  if (mine.length >= MAX_CAMPAIGNS)
    throw new AppError(409, 'You already host the maximum number of campaigns.');
  const state = newCampaign(settings, { id: user.id, name: user.name }, randomInt(2 ** 31));
  return database.transaction(async (tx) => {
    const [row] = await tx
      .insert(campaigns)
      .values({ code: newCode(), hostId: user.id, name: settings.name, state })
      .returning({ id: campaigns.id });
    await tx.insert(members).values({ campaignId: row!.id, userId: user.id });
    return row!.id;
  });
}

export async function listCampaigns(userId: string) {
  const rows = await (
    await db()
  )
    .select({
      id: campaigns.id,
      name: campaigns.name,
      hostId: campaigns.hostId,
      state: campaigns.state,
      updatedAt: campaigns.updatedAt,
    })
    .from(members)
    .innerJoin(campaigns, eq(members.campaignId, campaigns.id))
    .where(eq(members.userId, userId))
    .orderBy(desc(campaigns.updatedAt));
  return rows.map(({ state, ...row }) => ({
    ...row,
    isHost: row.hostId === userId,
    hero: state.heroes[userId]?.name ?? null,
    session: state.session.number,
    art: state.scene?.art ?? null,
    scene: state.scene?.title ?? null,
    players: state.members.length,
  }));
}

async function load(id: string) {
  const [row] = await (await db()).select().from(campaigns).where(eq(campaigns.id, id));
  if (!row) throw new AppError(404, 'That campaign no longer exists.');
  return { ...row, state: campaignSchema.parse(row.state) };
}

/**
 * Change a campaign. The change is computed from the latest state and saved only if nobody
 * else saved first; otherwise it is computed again. Two players acting at once both succeed.
 */
async function change(
  id: string,
  apply: (state: CampaignState) => CampaignState,
): Promise<{ state: CampaignState; version: number; code: string }> {
  const database = await db();
  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const row = await load(id);
    const state = apply(row.state);
    if (state === row.state) return { state, version: row.version, code: row.code };
    const saved = await database
      .update(campaigns)
      .set({ state, name: state.settings.name, version: row.version + 1, updatedAt: new Date() })
      .where(and(eq(campaigns.id, id), eq(campaigns.version, row.version)))
      .returning({ version: campaigns.version });
    if (saved[0]) {
      await announce(id, saved[0].version);
      return { state, version: saved[0].version, code: row.code };
    }
  }
  throw new AppError(409, 'The table is busy. Please try again.');
}

export async function join(user: User, code: string): Promise<string> {
  const database = await db();
  const [row] = await database
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(eq(campaigns.code, code.trim().toUpperCase()));
  if (!row) throw new AppError(404, 'No campaign has that code.');
  await change(row.id, (s) => joinCampaign(s, { id: user.id, name: user.name }));
  await database
    .insert(members)
    .values({ campaignId: row.id, userId: user.id })
    .onConflictDoNothing();
  return row.id;
}

async function spentThisMonth(campaignId: string): Promise<number> {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [row] = await (
    await db()
  )
    .select({ total: sum(aiUsage.costMicros) })
    .from(aiUsage)
    .where(and(eq(aiUsage.campaignId, campaignId), gte(aiUsage.createdAt, start)));
  return Number(row?.total ?? 0);
}

async function toSnapshot(
  id: string,
  code: string,
  version: number,
  state: CampaignState,
  userId: string,
): Promise<Snapshot> {
  const showCost = state.hostId === userId && state.settings.dm === 'claude';
  return {
    id,
    code,
    version,
    you: userId,
    view: toView(state),
    spentMicros: showCost ? await spentThisMonth(id) : null,
  };
}

/** Returns null when the caller already has this version. */
export async function getSnapshot(id: string, userId: string, since = 0): Promise<Snapshot | null> {
  if (since > 0) {
    const [row] = await (
      await db()
    )
      .select({ version: campaigns.version })
      .from(campaigns)
      .innerJoin(members, and(eq(members.campaignId, campaigns.id), eq(members.userId, userId)))
      .where(eq(campaigns.id, id));
    if (row?.version === since) return null;
  }
  const row = await load(id);
  // The same answer as for a campaign that does not exist, so ids cannot be probed.
  if (!row.state.members.some((m) => m.id === userId))
    throw new AppError(404, 'That campaign no longer exists.');
  return toSnapshot(id, row.code, row.version, row.state, userId);
}

export async function command(
  id: string,
  user: User,
  cmd: Command,
): Promise<{ snapshot: Snapshot; jobId: number | null }> {
  if (cmd.type === 'beginSession') await assertDmReady(id);
  let started: number | null = null;
  const { state, version, code } = await change(id, (s) => {
    if (!s.members.some((m) => m.id === user.id))
      throw new AppError(404, 'That campaign no longer exists.');
    const next = applyCommand(s, { id: user.id }, cmd, Date.now());
    started = next.job && next.job.id !== s.job?.id ? next.job.id : null;
    return next;
  });
  return { snapshot: await toSnapshot(id, code, version, state, user.id), jobId: started };
}

async function assertDmReady(id: string): Promise<void> {
  const { state } = await load(id);
  if (state.settings.dm === 'claude' && !(await readKey(state.hostId))) {
    throw new AppError(
      409,
      'Add a Claude API key in Settings before you begin, or start a campaign with the handwritten adventure.',
    );
  }
}

export async function deleteCampaign(id: string, user: User): Promise<void> {
  const gone = await (
    await db()
  )
    .delete(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.hostId, user.id)))
    .returning({ id: campaigns.id });
  if (gone.length === 0) throw new AppError(403, 'Only the host can delete a campaign.');
}

async function dmFor(id: string, state: CampaignState): Promise<DungeonMaster> {
  if (state.settings.dm === 'adventure') return adventureDm;
  const apiKey = await readKey(state.hostId);
  if (!apiKey) throw new DmError('The host needs to add a Claude API key in Settings.');
  return claudeDm({
    apiKey,
    model: state.settings.model,
    checkBudget: async () => {
      const cap = state.settings.monthlyCapCents * 10_000;
      if ((await spentThisMonth(id)) >= cap) {
        throw new DmError(
          'This campaign has reached the host’s monthly spending cap. The host can raise it in Settings.',
        );
      }
    },
    onUsage: async (usage) => {
      await (await db()).insert(aiUsage).values({
        campaignId: id,
        model: usage.model,
        inputTokens: usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
        outputTokens: usage.outputTokens,
        costMicros: costMicros(usage),
      });
    },
  });
}

/**
 * Do the DM's work for a job. The slow part runs without holding anything open, and its result
 * is applied only if that same job is still waiting, so a retry can never apply twice.
 */
export async function runJob(id: string, jobId: number): Promise<void> {
  try {
    const { state } = await load(id);
    const { job } = state;
    if (job?.id !== jobId) return;
    const dm = await dmFor(id, state);

    if (job.kind === 'recap') {
      const recap = await dm.recap({ state, job });
      await change(id, (s) => (s.job?.id === jobId ? applyRecap(s, recap) : s));
      return;
    }

    const { checks: requests } = await dm.adjudicate({ state, job });
    const rolled = rollChecks(state, requests);
    const result = await dm.narrate({ state, job }, rolled.checks);
    const party =
      job.kind === 'round'
        ? `${describeActions(state)}\n${describeChecks(rolled.checks)}`
        : job.kind === 'aftermath'
          ? `(The party's fight ended in ${job.outcome}.)`
          : '';
    await change(id, (s) =>
      s.job?.id === jobId
        ? applyDmTurn(
            { ...s, rng: rolled.state.rng },
            { ...result, checks: rolled.checks, party },
            Date.now(),
          )
        : s,
    );
  } catch (error) {
    if (!(error instanceof DmError)) console.error('DM job failed', { id, jobId, error });
    const message =
      error instanceof DmError
        ? error.message
        : 'Something went wrong while telling the story. Please retry.';
    await change(id, (s) => failJob(s, jobId, message));
  }
}

export async function databaseReady(): Promise<void> {
  await (await db()).execute(sql`select 1`);
}
