import type { Spell } from '../content/spells';
import { burst, cone, distance, getMap, hasSight, isBlocked, key, occupantAt } from './grid';
import type { Combat, Combatant, Point } from './types';

/**
 * What the map should highlight for a chosen action. Built from the same functions the engine
 * uses to validate moves, so the interface never offers something the rules would refuse.
 */

export const inSight = (combat: Combat, from: Point, to: Point, range: number): boolean =>
  distance(from, to) <= range && hasSight(getMap(combat.mapId), from, to);

export function targetsInRange(
  combat: Combat,
  me: Combatant,
  side: 'foe' | 'party',
  range: number,
): Combatant[] {
  return Object.values(combat.combatants).filter(
    (c) => !c.dead && c.side === side && inSight(combat, me.pos, c.pos, range),
  );
}

/** Tiles a spell may be aimed at, for spells that target a place. */
export function aimTiles(combat: Combat, me: Combatant, spell: Spell): Set<string> {
  const map = getMap(combat.mapId);
  const tiles = new Set<string>();
  map.rows.forEach((row, y) =>
    [...row].forEach((tile, x) => {
      const p = { x, y };
      if (tile === '#') return;
      const { kind } = spell.target;
      if (kind === 'cone') {
        if (key(p) !== key(me.pos)) tiles.add(key(p));
      } else if (kind === 'burst') {
        if (inSight(combat, me.pos, p, spell.range)) tiles.add(key(p));
      } else if (kind === 'teleport') {
        if (inSight(combat, me.pos, p, spell.range) && !isBlocked(map, p) && !occupantAt(combat, p))
          tiles.add(key(p));
      }
    }),
  );
  return tiles;
}

/** The tiles an area spell would cover when aimed at a point. */
export function areaTiles(combat: Combat, me: Combatant, spell: Spell, aim: Point): Set<string> {
  const map = getMap(combat.mapId);
  if (spell.target.kind === 'burst')
    return new Set(burst(map, spell.range === 0 ? me.pos : aim, spell.target.radius).map(key));
  if (spell.target.kind === 'cone')
    return new Set(cone(map, me.pos, aim, spell.target.length).map(key));
  return new Set([key(aim)]);
}
