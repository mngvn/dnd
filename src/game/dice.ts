import type { Rng } from './rng';

export interface DiceSpec {
  count: number;
  sides: number;
  bonus: number;
}

export interface DiceRoll {
  notation: string;
  rolls: number[];
  bonus: number;
  total: number;
}

const NOTATION = /^(\d{1,2})?d(\d{1,3})\s*([+-]\s*\d{1,3})?$/i;
const FLAT = /^\d{1,4}$/;

/** Parse "2d6+3", "d20" or a flat "5". Returns null for anything else. */
export function parseDice(notation: string): DiceSpec | null {
  const text = notation.trim();
  if (FLAT.test(text)) return { count: 0, sides: 0, bonus: Number(text) };
  const match = NOTATION.exec(text);
  if (!match) return null;
  const count = match[1] ? Number(match[1]) : 1;
  const sides = Number(match[2]);
  if (count < 1 || count > 40 || sides < 2 || sides > 100) return null;
  return { count, sides, bonus: match[3] ? Number(match[3].replace(/\s/g, '')) : 0 };
}

/** Roll dice. A critical hit doubles the dice but not the bonus. */
export function rollDice(rng: Rng, notation: string, opts: { critical?: boolean } = {}): DiceRoll {
  const spec = parseDice(notation);
  if (!spec) throw new Error(`Invalid dice notation: ${notation}`);
  const count = opts.critical ? spec.count * 2 : spec.count;
  const rolls = Array.from({ length: count }, () => rng.die(spec.sides));
  return {
    notation,
    rolls,
    bonus: spec.bonus,
    total: Math.max(0, rolls.reduce((a, b) => a + b, 0) + spec.bonus),
  };
}

export type Edge = 'advantage' | 'disadvantage' | 'none';

/** Any number of sources of each cancel out to a straight roll, as in 5e. */
export function combineEdge(advantage: boolean, disadvantage: boolean): Edge {
  if (advantage === disadvantage) return 'none';
  return advantage ? 'advantage' : 'disadvantage';
}

export interface D20Roll {
  /** The die that counted. */
  d20: number;
  rolls: number[];
  edge: Edge;
}

export function rollD20(rng: Rng, edge: Edge = 'none'): D20Roll {
  const first = rng.die(20);
  if (edge === 'none') return { d20: first, rolls: [first], edge };
  const second = rng.die(20);
  const d20 = edge === 'advantage' ? Math.max(first, second) : Math.min(first, second);
  return { d20, rolls: [first, second], edge };
}
