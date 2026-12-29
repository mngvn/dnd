import { MAPS, type BattleMap } from '../content/maps';
import type { Combat, Combatant, Point } from './types';

export function getMap(id: string): BattleMap {
  const map = MAPS[id];
  if (!map) throw new Error(`Unknown map: ${id}`);
  return map;
}

export const key = (p: Point): string => `${p.x},${p.y}`;
export const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

/** Distance in tiles. Diagonals count as one, as on a standard 5e grid. */
export function distance(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function tileAt(map: BattleMap, p: Point): string {
  return map.rows[p.y]?.[p.x] ?? '#';
}

export const isWall = (map: BattleMap, p: Point): boolean => tileAt(map, p) === '#';
export const isBlocked = (map: BattleMap, p: Point): boolean => '#o'.includes(tileAt(map, p));
export const moveCost = (map: BattleMap, p: Point): number => (tileAt(map, p) === ',' ? 2 : 1);

export function spawnPoints(map: BattleMap, mark: 'P' | 'M'): Point[] {
  return map.rows.flatMap((row, y) =>
    [...row].flatMap((tile, x) => (tile === mark ? [{ x, y }] : [])),
  );
}

export function neighbours(map: BattleMap, p: Point): Point[] {
  const result: Point[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const next = { x: p.x + dx, y: p.y + dy };
      if (isBlocked(map, next)) continue;
      // No squeezing diagonally past a wall corner.
      if (dx !== 0 && dy !== 0) {
        if (isWall(map, { x: p.x + dx, y: p.y }) || isWall(map, { x: p.x, y: p.y + dy })) continue;
      }
      result.push(next);
    }
  }
  return result;
}

/** Tiles on the straight line between two points, excluding both ends. */
export function lineBetween(a: Point, b: Point): Point[] {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return Array.from({ length: Math.max(0, steps - 1) }, (_, i) => {
    const t = (i + 1) / steps;
    return { x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t) };
  });
}

export function hasSight(map: BattleMap, a: Point, b: Point): boolean {
  return lineBetween(a, b).every((p) => !isWall(map, p));
}

/** Half cover: a low obstacle sits on the line of fire. */
export function hasCover(map: BattleMap, a: Point, b: Point): boolean {
  return lineBetween(a, b).some((p) => tileAt(map, p) === 'o');
}

export const isUp = (c: Combatant): boolean => !c.dead && c.hp > 0;

export function occupantAt(combat: Combat, p: Point): Combatant | undefined {
  return Object.values(combat.combatants).find((c) => !c.dead && samePoint(c.pos, p));
}

export interface Reach {
  cost: number;
  path: Point[];
}

/**
 * Every tile a creature can end its move on, with the cheapest path to it. Allies can be
 * passed through but not stood on; enemies block the way unless they are down.
 */
export function reachable(combat: Combat, mover: Combatant, budget: number): Map<string, Reach> {
  const map = getMap(combat.mapId);
  const best = new Map<string, Reach>([[key(mover.pos), { cost: 0, path: [] }]]);
  const queue: Point[] = [mover.pos];
  while (queue.length > 0) {
    queue.sort((a, b) => best.get(key(a))!.cost - best.get(key(b))!.cost);
    const current = queue.shift()!;
    const from = best.get(key(current))!;
    for (const next of neighbours(map, current)) {
      const cost = from.cost + moveCost(map, next);
      if (cost > budget) continue;
      const occupant = occupantAt(combat, next);
      if (occupant && occupant.side !== mover.side && occupant.hp > 0) continue;
      const known = best.get(key(next));
      if (known && known.cost <= cost) continue;
      best.set(key(next), { cost, path: [...from.path, next] });
      queue.push(next);
    }
  }
  best.delete(key(mover.pos));
  for (const c of Object.values(combat.combatants)) if (!c.dead) best.delete(key(c.pos));
  return best;
}

export function burst(map: BattleMap, centre: Point, radius: number): Point[] {
  const result: Point[] = [];
  for (let y = centre.y - radius; y <= centre.y + radius; y++) {
    for (let x = centre.x - radius; x <= centre.x + radius; x++) {
      const p = { x, y };
      const round = Math.hypot(x - centre.x, y - centre.y) <= radius + 0.5;
      if (round && !isWall(map, p) && hasSight(map, centre, p)) result.push(p);
    }
  }
  return result;
}

export function cone(map: BattleMap, from: Point, towards: Point, length: number): Point[] {
  const aim = Math.atan2(towards.y - from.y, towards.x - from.x);
  const result: Point[] = [];
  for (let y = from.y - length; y <= from.y + length; y++) {
    for (let x = from.x - length; x <= from.x + length; x++) {
      const p = { x, y };
      if (samePoint(p, from) || distance(p, from) > length || isWall(map, p)) continue;
      let turn = Math.abs(Math.atan2(y - from.y, x - from.x) - aim);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn <= Math.PI / 5 + 0.01 && hasSight(map, from, p)) result.push(p);
    }
  }
  return result;
}
