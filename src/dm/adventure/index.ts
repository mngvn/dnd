import { activeHeroes } from '@/game/campaign/reducer';
import type { Adjudication, DmTurn } from '@/game/campaign/dm-contract';
import type { CampaignState, CheckResult } from '@/game/campaign/state';
import type { DmContext, DungeonMaster, NarrationResult } from '../types';
import { START_JOURNAL, STORY, type Choice, type Outcome, type StoryNode } from './story';

const FIRST = 'arrival';

function isOpen(choice: Choice, flags: string[]): boolean {
  if (!choice.when) return true;
  return choice.when.startsWith('!')
    ? !flags.includes(choice.when.slice(1))
    : flags.includes(choice.when);
}

export function openChoices(node: StoryNode, flags: string[]): Choice[] {
  return node.choices.filter((c) => isOpen(c, flags));
}

const words = (text: string): string[] => text.toLowerCase().match(/[a-z]+/g) ?? [];

/** Match what a player typed to one of the open choices. An exact pick always wins. */
export function matchChoice(text: string, choices: Choice[]): Choice | null {
  const exact = choices.find((c) => c.label.toLowerCase() === text.trim().toLowerCase());
  if (exact) return exact;
  const typed = new Set(words(text));
  let best: Choice | null = null;
  let bestScore = 0;
  for (const choice of choices) {
    const score = choice.words.filter((w) => typed.has(w)).length;
    if (score > bestScore) [best, bestScore] = [choice, score];
  }
  return best;
}

interface Decision {
  choice: Choice;
  /** Heroes who asked for this choice, and so are the ones to roll. */
  backers: string[];
}

/** The party goes with the most popular idea; the earliest one listed breaks a tie. */
export function decide(state: CampaignState): Decision | null {
  const node = STORY[state.script.node];
  if (!node) return null;
  const votes = new Map<Choice, string[]>();
  for (const hero of activeHeroes(state)) {
    const action = state.actions[hero.userId];
    const choice = action ? matchChoice(action, openChoices(node, state.script.flags)) : null;
    if (choice) votes.set(choice, [...(votes.get(choice) ?? []), hero.name]);
  }
  const [winner] = [...votes].sort((a, b) => b[1].length - a[1].length);
  return winner ? { choice: winner[0], backers: winner[1] } : null;
}

function arrive(outcome: Outcome | null, nodeId: string, flags: string[]): NarrationResult {
  const node = STORY[nodeId]!;
  const nextFlags =
    outcome?.flag && !flags.includes(outcome.flag) ? [...flags, outcome.flag] : flags;
  const turn: DmTurn = {
    title: node.title,
    scene: node.scene,
    narration: [outcome?.text, node.text].filter(Boolean).join('\n\n'),
    suggestions: openChoices(node, nextFlags).map((c) => c.label),
    effects: outcome?.effects ?? [],
    journal: outcome?.journal ?? [],
    encounter: node.fight ? { monsters: node.fight.monsters, map: node.fight.map } : null,
    safeToRest: node.safeToRest ?? false,
    storySoFar: null,
  };
  return { turn, script: { node: nodeId, flags: nextFlags }, finished: node.ending };
}

export const adventureDm: DungeonMaster = {
  async adjudicate({ state, job }: DmContext): Promise<Adjudication> {
    const decision = job.kind === 'round' ? decide(state) : null;
    const check = decision?.choice.check;
    if (!decision || !check) return { checks: [] };
    return {
      checks: decision.backers.map((hero) => ({
        hero,
        type: 'skill' as const,
        skill: check.skill,
        ability: null,
        dc: check.dc,
        edge: 'none' as const,
        stakes: check.stakes,
      })),
    };
  },

  async narrate({ state, job }: DmContext, checks: CheckResult[]): Promise<NarrationResult> {
    const { node: nodeId, flags } = state.script;
    if (job.kind === 'opening') {
      const result = arrive(null, FIRST, []);
      return { ...result, turn: { ...result.turn, journal: START_JOURNAL } };
    }
    const node = STORY[nodeId]!;
    if (job.kind === 'aftermath' && node.fight) {
      const outcome = job.outcome === 'defeat' ? node.fight.defeat : node.fight.victory;
      return arrive(outcome, outcome.to, flags);
    }
    const decision = decide(state);
    if (!decision) {
      const again = arrive(null, nodeId, flags);
      const nudge =
        'You weigh it up, but this tale turns on the paths in front of you. Which will it be?';
      return { ...again, turn: { ...again.turn, narration: nudge, encounter: null } };
    }
    // One success is enough: the party helps each other.
    const passed = checks.length === 0 || checks.some((c) => c.success);
    const outcome = passed
      ? decision.choice.success
      : (decision.choice.failure ?? decision.choice.success);
    return arrive(outcome, outcome.to, flags);
  },

  async recap({ state }: DmContext): Promise<string> {
    const done = state.journal.filter((e) => e.status === 'done').map((e) => e.body);
    const open = state.journal
      .filter((e) => e.kind === 'quest' && e.status === 'active')
      .map((e) => e.body);
    const where = state.scene ? `You were last seen at: ${state.scene.title}.` : '';
    return [...done.slice(-3), where, ...open].filter(Boolean).join(' ');
  },
};
