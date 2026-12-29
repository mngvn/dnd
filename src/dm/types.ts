import type { Adjudication, DmTurn } from '@/game/campaign/dm-contract';
import type { CampaignState, CheckResult, Job } from '@/game/campaign/state';

export interface Usage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface DmContext {
  state: CampaignState;
  job: Job;
}

export interface NarrationResult {
  turn: DmTurn;
  script?: CampaignState['script'];
  finished?: boolean;
}

/**
 * Anything that can run the table. Claude and the handwritten adventure both implement this,
 * and a Claude connector would be a third implementation.
 */
export interface DungeonMaster {
  /** Decide which rolls the party's actions call for. */
  adjudicate(ctx: DmContext): Promise<Adjudication>;
  /** Tell what happens, given how those rolls turned out. */
  narrate(ctx: DmContext, checks: CheckResult[]): Promise<NarrationResult>;
  recap(ctx: DmContext): Promise<string>;
}

/** A failure whose message is safe and useful to show at the table. */
export class DmError extends Error {}
