import { activeHeroes } from '@/game/campaign/reducer';
import type { CampaignState, CheckResult } from '@/game/campaign/state';

/** What the heroes attempted this round, one line each. */
export function describeActions(state: CampaignState): string {
  return activeHeroes(state)
    .map((h) => `${h.name}: ${state.actions[h.userId] ?? '(hesitates and stays close)'}`)
    .join('\n');
}

export function describeChecks(checks: CheckResult[]): string {
  if (checks.length === 0) return 'No rolls were needed.';
  return checks
    .map((c) => {
      const natural = c.d20 === 20 ? ' (natural 20)' : c.d20 === 1 ? ' (natural 1)' : '';
      return `${c.hero}, ${c.label}: ${c.total} vs ${c.dc}${natural} = ${c.success ? 'SUCCESS' : 'FAILURE'}. Stakes: ${c.stakes}`;
    })
    .join('\n');
}
