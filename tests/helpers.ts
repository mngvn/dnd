import { applyCommand, applyDmTurn, joinCampaign, type Command } from '@/game/campaign/reducer';
import type { DmTurn } from '@/game/campaign/dm-contract';
import { newCampaign, type CampaignState } from '@/game/campaign/state';
import { CLASS_IDS, type ClassId } from '@/game/content/classes';
import { premadeHero } from '@/game/hero';

export const NOW = 1_700_000_000_000;

export function dmTurn(extra: Partial<DmTurn> = {}): DmTurn {
  return {
    title: 'A Quiet Moment',
    scene: 'road',
    narration: 'You stand at a crossroads as evening gathers.',
    suggestions: ['Go left', 'Go right', 'Make camp'],
    effects: [],
    journal: [],
    encounter: null,
    safeToRest: true,
    storySoFar: null,
    ...extra,
  };
}

/** A campaign with one premade hero per class given, past its opening scene. */
export function table(classes: ClassId[] = ['fighter', 'cleric'], seed = 7): CampaignState {
  let s = newCampaign(
    {
      name: 'Test',
      setting: 'heartlands',
      tone: 'heroic',
      limits: '',
      dm: 'claude',
      model: 'best',
      monthlyCapCents: 500,
    },
    { id: 'u0', name: 'Player 0' },
    seed,
  );
  classes.forEach((_, i) => {
    if (i > 0) s = joinCampaign(s, { id: `u${i}`, name: `Player ${i}` });
  });
  classes.forEach((classId, i) => {
    s = run(s, `u${i}`, { type: 'createHero', draft: premadeHero(classId) });
  });
  s = run(s, 'u0', { type: 'beginSession' });
  return applyDmTurn(s, { turn: dmTurn(), checks: [], party: '' }, NOW);
}

export const run = (s: CampaignState, id: string, command: Command): CampaignState =>
  applyCommand(s, { id }, command, NOW);

export const ALL_CLASSES = CLASS_IDS;
