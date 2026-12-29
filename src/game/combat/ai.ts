import { MONSTERS } from '../content/monsters';
import {
  advance,
  current,
  has,
  isHelpless,
  monsterStrike,
  say,
  speedOf,
  walk,
  type Battle,
} from './engine';
import { distance, getMap, hasSight, isUp, key, reachable, type Reach } from './grid';
import type { Combatant, Point } from './types';

interface Option {
  pos: Point;
  reach: Reach;
}

/** Choose who to go after: usually the nearest, but cunning foes hunt the wounded and casters. */
function chooseTarget(b: Battle, me: Combatant): Combatant | null {
  const cunning = MONSTERS[me.ref]?.cunning ?? false;
  const up = Object.values(b.combat.combatants).filter((c) => c.side === 'party' && isUp(c));
  const score = (c: Combatant) => {
    let value = distance(me.pos, c.pos) * 2;
    if (cunning) value += (c.hp / c.maxHp) * 8 - (c.concentrating ? 5 : 0) + (c.ac - 12) * 0.5;
    if (has(c, 'dodging')) value += 3;
    return value;
  };
  return up.sort((x, y) => score(x) - score(y))[0] ?? null;
}

function options(b: Battle, me: Combatant, budget: number): Option[] {
  const here: Option = { pos: me.pos, reach: { cost: 0, path: [] } };
  const others = [...reachable(b.combat, me, budget)].map(([k, reach]) => {
    const [x, y] = k.split(',').map(Number) as [number, number];
    return { pos: { x, y }, reach };
  });
  return [here, ...others];
}

const cheapest = (list: Option[]): Option | undefined =>
  list.sort((x, y) => x.reach.cost - y.reach.cost)[0];

function monsterTurn(b: Battle, me: Combatant): void {
  const monster = MONSTERS[me.ref]!;
  const map = getMap(b.combat.mapId);
  const speed = has(me, 'prone') ? Math.ceil(speedOf(me) / 2) : speedOf(me);
  const target = chooseTarget(b, me);
  if (!target) return;

  if (has(me, 'frightened')) {
    const away = options(b, me, speed).sort(
      (x, y) => distance(y.pos, target.pos) - distance(x.pos, target.pos),
    )[0]!;
    walk(b, me, away.reach.path);
    say(b, 'info', `${me.name} flees in fear.`, me);
    return;
  }

  const melee = monster.attacks.find((a) => a.range <= 1);
  const ranged = monster.attacks.find((a) => a.range > 1);
  const spots = options(b, me, speed);

  const adjacent = melee && cheapest(spots.filter((o) => distance(o.pos, target.pos) <= 1));
  if (melee && adjacent) {
    walk(b, me, adjacent.reach.path);
    // Webs and other snares open against a free target; claws finish the job.
    for (let i = 0; i < monster.multiattack && isUp(me) && isUp(target) && !b.combat.outcome; i++) {
      monsterStrike(b, me, target, melee);
    }
    return;
  }

  if (ranged) {
    const shot = cheapest(
      spots.filter(
        (o) => distance(o.pos, target.pos) <= ranged.range && hasSight(map, o.pos, target.pos),
      ),
    );
    if (shot) {
      walk(b, me, shot.reach.path);
      for (
        let i = 0;
        i < monster.multiattack && isUp(me) && isUp(target) && !b.combat.outcome;
        i++
      ) {
        monsterStrike(b, me, target, ranged);
      }
      return;
    }
  }

  // Too far away: dash towards the target along the real route, not the straight line.
  const route = options(b, me, 60)
    .filter((o) => distance(o.pos, target.pos) <= 1)
    .sort((x, y) => x.reach.cost - y.reach.cost)[0];
  const goal = route?.reach.path ?? [];
  const dash = reachable(b.combat, me, speed * 2);
  const furthest = [...goal].reverse().find((p) => dash.has(key(p)));
  if (furthest) {
    walk(b, me, dash.get(key(furthest))!.path);
    say(b, 'info', `${me.name} rushes closer.`, me);
  } else {
    say(b, 'info', `${me.name} looks for an opening.`, me);
  }
}

/** Play out turns until a hero who can act is up, or the fight is over. */
export function runUntilHero(b: Battle): void {
  for (let guard = 0; guard < 500; guard++) {
    if (b.combat.outcome) return;
    const c = current(b.combat);
    if (!c.dead && isUp(c) && !isHelpless(c)) {
      if (c.side === 'party') return;
      monsterTurn(b, c);
      if (b.combat.outcome) return;
    }
    advance(b);
  }
  throw new Error('Combat did not reach a hero turn');
}
