import { MONSTERS } from '../content/monsters';
import type { Hero } from '../hero';

/** XP a hero of each level can handle in a dangerous but fair fight. */
const BUDGET: Record<number, number> = { 1: 75, 2: 175, 3: 325, 4: 450, 5: 900 };
const crowd = (count: number): number =>
  count <= 1 ? 1 : count === 2 ? 1.5 : count <= 6 ? 2 : 2.5;
const MAX_FOES = 8;

export function encounterBudget(heroes: Hero[]): number {
  return heroes.reduce((sum, h) => sum + BUDGET[h.level]!, 0);
}

function difficulty(ids: string[]): number {
  return ids.reduce((sum, id) => sum + MONSTERS[id]!.xp, 0) * crowd(ids.length);
}

/**
 * The DM proposes the cast of a fight; this keeps it winnable. Foes are dropped, cheapest
 * first so the leader stays, until the fight fits. A lone foe that is still far too strong
 * is replaced by the toughest one the party could face.
 */
export function balanceEncounter(proposed: string[], heroes: Hero[]): string[] {
  const budget = encounterBudget(heroes);
  let foes = proposed.filter((id) => MONSTERS[id]).slice(0, MAX_FOES);
  if (foes.length === 0) foes = ['bandit', 'bandit'];
  while (foes.length > 1 && difficulty(foes) > budget) {
    const weakest = foes.reduce((a, b) => (MONSTERS[b]!.xp < MONSTERS[a]!.xp ? b : a));
    foes.splice(foes.lastIndexOf(weakest), 1);
  }
  if (difficulty(foes) > budget * 1.5) {
    const kind = MONSTERS[foes[0]!]!.kind;
    const options = Object.values(MONSTERS).filter((m) => m.xp <= budget * 1.2);
    const best = (list: typeof options) => [...list].sort((a, b) => b.xp - a.xp)[0];
    foes = [(best(options.filter((m) => m.kind === kind)) ?? best(options))!.id];
  }
  return foes;
}

export function encounterXp(ids: string[]): number {
  return ids.reduce((sum, id) => sum + (MONSTERS[id]?.xp ?? 0), 0);
}
