/**
 * Seeded random numbers. The state is a single integer stored with the campaign, so every
 * roll happens on the server and any sequence of commands replays to the same result.
 */
export class Rng {
  constructor(public state: number) {}

  /** Next float in [0, 1), using mulberry32. */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Whole number from 1 to `sides`. */
  die(sides: number): number {
    return Math.floor(this.next() * sides) + 1;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Cannot pick from an empty list');
    return items[Math.floor(this.next() * items.length)]!;
  }
}
