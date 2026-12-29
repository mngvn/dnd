'use client';

import { useMemo, useState } from 'react';
import { current, effectiveAc, has, isHelpless, speedOf } from '@/game/combat/engine';
import { distance, getMap, isUp, key, occupantAt, reachable } from '@/game/combat/grid';
import { aimTiles, areaTiles, targetsInRange } from '@/game/combat/targeting';
import type { CombatAction, Combatant, CombatLogEntry, Point } from '@/game/combat/types';
import { getItem, type ItemId } from '@/game/content/items';
import type { Spell } from '@/game/content/spells';
import { heroSpells, weaponStats, type Hero } from '@/game/hero';
import type { Snapshot } from '@/server/campaigns';
import { BattleMap, type MapHighlights } from './battle-map';
import type { Send } from './use-campaign';

/** What the player is in the middle of choosing. "Free" lets a tap walk or attack directly. */
type Mode =
  | { kind: 'free' }
  | { kind: 'spell'; spell: Spell; slot: number }
  | { kind: 'inspire' }
  | { kind: 'potion'; item: ItemId };

const FREE: Mode = { kind: 'free' };
const NONE: MapHighlights = { tiles: new Set(), tone: 'move', targets: new Set(), area: new Set() };

const TONES: Record<CombatLogEntry['tone'], string> = {
  hit: 'text-bone',
  miss: 'text-dim',
  crit: 'text-accent font-bold',
  heal: 'text-good',
  down: 'text-bad font-bold',
  info: 'text-dim',
  spell: 'text-accent',
};

export function Battle({
  snapshot,
  send,
  busy,
}: {
  snapshot: Snapshot;
  send: Send;
  busy: boolean;
}) {
  const { view, you } = snapshot;
  const combat = view.combat!;
  const active = current(combat);
  const me = combat.combatants[you];
  const hero = view.heroes[you];
  const myTurn = active.id === you && Boolean(me) && isUp(me!) && !isHelpless(me!);
  const { turn } = combat;

  const [chosen, setMode] = useState<Mode>(FREE);
  const [aim, setAim] = useState<Point | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const mode = myTurn ? chosen : FREE;

  const canAttack = myTurn && (turn.action || turn.attacksLeft > 0);
  const range = hero ? weaponStats(hero).weapon.range : 1;

  const highlights = useMemo<MapHighlights>(() => {
    if (!myTurn || !me) return NONE;
    if (mode.kind === 'free') {
      const foes = canAttack ? targetsInRange(combat, me, 'foe', range) : [];
      return {
        tiles: new Set(reachable(combat, me, turn.moveLeft).keys()),
        tone: 'move',
        targets: new Set(foes.map((c) => c.id)),
        area: new Set(),
      };
    }
    if (mode.kind === 'spell') {
      const { spell } = mode;
      const { kind } = spell.target;
      if (kind === 'enemy' || kind === 'ally') {
        const side = kind === 'enemy' ? 'foe' : 'party';
        const found = targetsInRange(combat, me, side, spell.range);
        return { ...NONE, targets: new Set(found.map((c) => c.id)) };
      }
      const tiles = aimTiles(combat, me, spell);
      const area =
        aim && tiles.has(key(aim)) ? areaTiles(combat, me, spell, aim) : new Set<string>();
      return { tiles, tone: 'aim', targets: new Set(), area };
    }
    const reach = mode.kind === 'inspire' ? 12 : 1;
    const allies = targetsInRange(combat, me, 'party', reach).filter(
      (c) => mode.kind === 'potion' || c.id !== me.id,
    );
    return { ...NONE, targets: new Set(allies.map((c) => c.id)) };
  }, [myTurn, me, mode, canAttack, combat, range, turn.moveLeft, aim]);

  const act = (action: CombatAction) => {
    setMode(FREE);
    setAim(null);
    setHint(null);
    void send({ type: 'combat', action });
  };

  const choose = (target: Combatant) => {
    if (!highlights.targets.has(target.id)) return false;
    if (mode.kind === 'free') act({ do: 'attack', target: target.id });
    else if (mode.kind === 'spell')
      act({ do: 'cast', spell: mode.spell.id, slot: mode.slot, target: target.id });
    else if (mode.kind === 'inspire') act({ do: 'inspire', target: target.id });
    else act({ do: 'potion', item: mode.item, target: target.id });
    return true;
  };

  const pick = (p: Point) => {
    if (!myTurn || busy || !me) return;
    const there = occupantAt(combat, p);
    if (there && choose(there)) return;
    if (highlights.tiles.has(key(p))) {
      if (mode.kind === 'free') act({ do: 'move', to: p });
      // The first tap shows what would be hit; the second confirms it. A mouse aims by hovering.
      else if (aim && key(aim) === key(p) && mode.kind === 'spell') castAt(p);
      else setAim(p);
      return;
    }
    if (there?.side === 'foe') {
      setHint(
        canAttack || mode.kind !== 'free'
          ? `${there.name} is out of reach${distance(me.pos, there.pos) <= range ? ': a wall is in the way' : ''}.`
          : 'You have used your action.',
      );
    }
  };
  const castAt = (p: Point) => {
    if (mode.kind === 'spell') act({ do: 'cast', spell: mode.spell.id, slot: mode.slot, point: p });
  };

  const beginSpell = (spell: Spell, slot: number) => {
    const { kind } = spell.target;
    const instant = kind === 'self' || kind === 'allies' || (kind === 'burst' && spell.range === 0);
    if (instant) act({ do: 'cast', spell: spell.id, slot });
    else {
      setAim(null);
      setHint(null);
      setMode({ kind: 'spell', spell, slot });
    }
  };

  const targets = [...highlights.targets].map((id) => combat.combatants[id]!);
  const isHost = view.hostId === you;

  return (
    <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_minmax(0,1fr)]">
      <TurnOrder combat={combat} />

      <div className="relative min-h-0 lg:p-4 lg:pt-0">
        <BattleMap
          combat={combat}
          heroes={view.heroes}
          highlights={highlights}
          onPick={pick}
          onAim={(p) => {
            if (mode.kind === 'spell') setAim(p);
          }}
        />
      </div>

      <div className="flex min-h-0 flex-col gap-2 border-t border-line bg-ink/80 px-4 py-3 lg:gap-3 lg:p-4 backdrop-blur-md lg:row-span-2 lg:row-start-1 lg:col-start-2 lg:border-t-0 lg:border-l">
        <div className="flex items-start gap-3">
          <div aria-live="polite" className="flex-1">
            <h2 className="text-2xl">
              {myTurn ? 'Your turn' : active.id === you ? 'You are down' : `${active.name}’s turn`}
            </h2>
            {myTurn && (
              <p className="text-dim">
                Move {turn.moveLeft}
                {turn.action
                  ? ', action ready'
                  : turn.attacksLeft > 0
                    ? ', one more attack'
                    : ', action used'}
                {turn.bonus ? ', bonus ready' : ''}
              </p>
            )}
          </div>
          {myTurn && (
            <button className="btn" disabled={busy} onClick={() => act({ do: 'endTurn' })}>
              End turn
            </button>
          )}
        </div>

        {hint && (
          <p role="status" className="text-accent">
            {hint}
          </p>
        )}

        {myTurn && me && hero && (
          <>
            {mode.kind === 'free' ? (
              <>
                {targets.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {targets.map((t) => (
                      <button
                        key={t.id}
                        className="btn btn-primary btn-small min-h-11"
                        disabled={busy}
                        onClick={() => choose(t)}
                      >
                        Attack {t.name}
                      </button>
                    ))}
                  </div>
                )}
                {targets.length === 0 && canAttack && (
                  <p>Tap a lit tile to move{range > 1 ? ' or an enemy to shoot' : ' closer'}.</p>
                )}
                <Actions
                  hero={hero}
                  me={me}
                  turn={turn}
                  busy={busy}
                  act={act}
                  setMode={setMode}
                  beginSpell={beginSpell}
                />
              </>
            ) : (
              <Targeting
                mode={mode}
                targets={targets}
                aim={aim && highlights.tiles.has(key(aim)) ? aim : null}
                onTarget={choose}
                onCast={castAt}
                onCancel={() => {
                  setMode(FREE);
                  setAim(null);
                }}
                busy={busy}
              />
            )}
          </>
        )}

        {!myTurn && isHost && active.side === 'party' && active.id !== you && (
          <button
            className="btn btn-small self-start"
            disabled={busy}
            onClick={() => void send({ type: 'skipTurn' })}
          >
            Skip {active.name}’s turn
          </button>
        )}

        <Log entries={combat.log} />
      </div>
    </main>
  );
}

function TurnOrder({ combat }: { combat: NonNullable<Snapshot['view']['combat']> }) {
  const active = current(combat);
  return (
    <ol
      aria-label="Turn order"
      className="flex gap-1.5 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none]"
    >
      {combat.order
        .map((id) => combat.combatants[id]!)
        .filter((c) => !c.dead)
        .map((c) => (
          <li
            key={c.id}
            aria-current={c.id === active.id || undefined}
            className={`shrink-0 rounded-md border px-2.5 py-1 leading-tight ${c.id === active.id ? 'border-accent bg-accent/20' : 'border-line bg-ink/60'}`}
          >
            <span className="font-bold">{c.name}</span>
            <span className={`block ${c.side === 'party' ? 'text-good' : 'text-bad'}`}>
              {c.hp}/{c.maxHp} HP
              <span className="text-dim"> AC {effectiveAc(c)}</span>
              {c.conditions.length > 0 && (
                <span className="text-accent"> {c.conditions.map((x) => x.id).join(', ')}</span>
              )}
            </span>
          </li>
        ))}
    </ol>
  );
}

function Actions({
  hero,
  me,
  turn,
  busy,
  act,
  setMode,
  beginSpell,
}: {
  hero: Hero;
  me: Combatant;
  turn: NonNullable<Snapshot['view']['combat']>['turn'];
  busy: boolean;
  act: (a: CombatAction) => void;
  setMode: (m: Mode) => void;
  beginSpell: (spell: Spell, slot: number) => void;
}) {
  const spells = heroSpells(hero);
  const { resources } = hero;
  const potions = [...new Set(hero.items)].filter((id) => {
    const item = getItem(id);
    return item?.kind === 'consumable' && item.heal;
  });
  const cunning = hero.classId === 'rogue' && hero.level >= 2 && turn.bonus;
  const small = 'btn btn-small min-h-11 whitespace-nowrap lg:min-h-9';

  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:block lg:space-y-3 lg:overflow-visible lg:px-0">
      {spells.length > 0 && (
        <div className="flex w-max gap-1.5 lg:w-auto lg:flex-wrap" role="group" aria-label="Spells">
          {spells.map((spell) => {
            const slot =
              spell.level === 0
                ? 0
                : hero.slots.findIndex((n, i) => n > 0 && i + 1 >= spell.level) + 1;
            const ready =
              (spell.bonusAction ? turn.bonus : turn.action) && (spell.level === 0 || slot > 0);
            return (
              <button
                key={spell.id}
                title={spell.description}
                className={small}
                disabled={busy || !ready}
                onClick={() => beginSpell(spell, slot)}
              >
                {spell.name}
                {spell.level > 0 && (
                  <span className="text-dim">
                    {slot > 0 ? `${hero.slots[slot - 1]} left` : 'spent'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex w-max gap-1.5 lg:w-auto lg:flex-wrap" role="group" aria-label="Actions">
        {resources.secondWind > 0 && me.hp < me.maxHp && (
          <button
            className={small}
            disabled={busy || !turn.bonus}
            onClick={() => act({ do: 'secondWind' })}
          >
            Second Wind
          </button>
        )}
        {resources.actionSurge > 0 && !turn.action && (
          <button className={small} disabled={busy} onClick={() => act({ do: 'actionSurge' })}>
            Action Surge
          </button>
        )}
        {resources.turnUndead > 0 && (
          <button
            className={small}
            disabled={busy || !turn.action}
            onClick={() => act({ do: 'turnUndead' })}
          >
            Turn Undead
          </button>
        )}
        {resources.inspiration > 0 && (
          <button
            className={small}
            disabled={busy || !turn.bonus}
            onClick={() => setMode({ kind: 'inspire' })}
          >
            Inspire ({resources.inspiration})
          </button>
        )}
        {potions.map((id) => (
          <button
            key={id}
            className={small}
            disabled={busy || !turn.bonus}
            onClick={() => setMode({ kind: 'potion', item: id })}
          >
            {getItem(id)!.name} ({hero.items.filter((i) => i === id).length})
          </button>
        ))}
        <button
          className={small}
          title={`Move another ${speedOf(me)} tiles`}
          disabled={busy || !(turn.action || cunning)}
          onClick={() => act({ do: 'dash' })}
        >
          Dash
        </button>
        <button
          className={small}
          title="Enemies attack you with disadvantage until your next turn"
          disabled={busy || !turn.action}
          onClick={() => act({ do: 'dodge' })}
        >
          Dodge
        </button>
        <button
          className={small}
          title="Move away without being struck"
          disabled={busy || !(turn.action || cunning) || has(me, 'disengaged')}
          onClick={() => act({ do: 'disengage' })}
        >
          Disengage
        </button>
      </div>
    </div>
  );
}

function Targeting({
  mode,
  targets,
  aim,
  onTarget,
  onCast,
  onCancel,
  busy,
}: {
  mode: Exclude<Mode, { kind: 'free' }>;
  targets: Combatant[];
  aim: Point | null;
  onTarget: (c: Combatant) => void;
  onCast: (p: Point) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const spell = mode.kind === 'spell' ? mode.spell : null;
  const name = spell?.name ?? (mode.kind === 'potion' ? getItem(mode.item)!.name : 'Inspire');
  const place = spell && !['enemy', 'ally'].includes(spell.target.kind);
  return (
    <div className="space-y-3">
      <p>
        <strong className="text-accent">{name}.</strong> {spell?.description}{' '}
        {place
          ? 'Choose a spot on the map.'
          : targets.length > 0
            ? 'Choose a target.'
            : 'Nobody is in range.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {targets.map((t) => (
          <button
            key={t.id}
            className="btn btn-primary btn-small min-h-11"
            disabled={busy}
            onClick={() => onTarget(t)}
          >
            {t.name}
          </button>
        ))}
        {place && aim && (
          <button
            className="btn btn-primary btn-small min-h-11"
            disabled={busy}
            onClick={() => onCast(aim)}
          >
            Cast here
          </button>
        )}
        <button className="btn btn-small min-h-11" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function Log({ entries }: { entries: CombatLogEntry[] }) {
  return (
    <div className="flex h-8 shrink-0 flex-col-reverse overflow-y-auto border-t border-line pt-2 lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink">
      <ol className="space-y-1.5" aria-label="Combat log" aria-live="polite">
        {entries.map((e, i) => (
          <li key={e.id} className={`leading-snug ${TONES[e.tone]}`}>
            {entries[i - 1]?.round !== e.round && (
              <span className="mt-2 mb-1 block text-dim">Round {e.round}</span>
            )}
            {e.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

export const mapName = (id: string): string => getMap(id).name;
