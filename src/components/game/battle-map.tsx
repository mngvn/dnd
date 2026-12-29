'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { current, isHelpless } from '@/game/combat/engine';
import { getMap, key } from '@/game/combat/grid';
import type { Combat, Combatant, Point } from '@/game/combat/types';
import type { BattleMap as MapData } from '@/game/content/maps';
import { MONSTERS } from '@/game/content/monsters';
import type { Hero } from '@/game/hero';
import { classPath, kindPath } from './emblem';

const T = 40;

interface Theme {
  floor: [string, string];
  rough: string;
  wall: string;
  top: string;
  cover: string;
}
const THEMES: Record<MapData['theme'], Theme> = {
  stone: {
    floor: ['#34373e', '#383b43'],
    rough: '#6b7180',
    wall: '#15171b',
    top: '#23262d',
    cover: '#6d6f78',
  },
  forest: {
    floor: ['#2c3a2b', '#30402f'],
    rough: '#5b7a48',
    wall: '#0f1a12',
    top: '#1d2f20',
    cover: '#6a6a55',
  },
  wood: {
    floor: ['#453123', '#4b3627'],
    rough: '#7c5a3c',
    wall: '#1b120c',
    top: '#2e1f15',
    cover: '#8a6543',
  },
  cavern: {
    floor: ['#26363b', '#2a3c41'],
    rough: '#4e7a7c',
    wall: '#0b1214',
    top: '#172528',
    cover: '#5b6f72',
  },
  snow: {
    floor: ['#6b7c8b', '#728493'],
    rough: '#b9c9d3',
    wall: '#2a3642',
    top: '#46586a',
    cover: '#4c5a66',
  },
  grave: {
    floor: ['#2d3533', '#323b38'],
    rough: '#5c6b52',
    wall: '#11161a',
    top: '#222b30',
    cover: '#7d8584',
  },
};

export interface MapHighlights {
  /** Tiles that can be walked to or aimed at. */
  tiles: Set<string>;
  tone: 'move' | 'aim';
  /** Combatants that can be chosen. */
  targets: Set<string>;
  /** Tiles that would be hit at the current aim. */
  area: Set<string>;
}

export function BattleMap({
  combat,
  heroes,
  highlights,
  onPick,
  onAim,
}: {
  combat: Combat;
  heroes: Record<string, Hero>;
  highlights: MapHighlights;
  onPick: (p: Point) => void;
  onAim: (p: Point | null) => void;
}) {
  const map = getMap(combat.mapId);
  const theme = THEMES[map.theme];
  const [w, h] = [map.rows[0]!.length, map.rows.length];
  const active = current(combat);
  const scroller = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<Point | null>(null);

  // On a phone the map is wider than the screen, so keep whoever is acting in view.
  const { x: ax, y: ay } = active.pos;
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const tile = box.scrollWidth / w;
    box.scrollTo({
      left: (ax + 0.5) * tile - box.clientWidth / 2,
      top: (ay + 0.5) * tile - box.clientHeight / 2,
      behavior: 'smooth',
    });
  }, [ax, ay, w]);

  const onKeyDown = (e: KeyboardEvent) => {
    const steps: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const from = cursor ?? active.pos;
    const step = steps[e.key];
    if (step) {
      e.preventDefault();
      const next = {
        x: Math.min(w - 1, Math.max(0, from.x + step[0])),
        y: Math.min(h - 1, Math.max(0, from.y + step[1])),
      };
      setCursor(next);
      onAim(next);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(from);
    }
  };

  const bodies = Object.values(combat.combatants).sort(
    (a, b) => Number(b.dead || b.hp === 0) - Number(a.dead || a.hp === 0),
  );

  return (
    <div
      ref={scroller}
      className="flex size-full overflow-auto overscroll-contain [scrollbar-width:none]"
    >
      <svg
        viewBox={`0 0 ${w * T} ${h * T}`}
        width={w * T}
        height={h * T}
        className="m-auto block shrink-0 touch-pan-x touch-pan-y select-none lg:size-full lg:shrink"
        role="application"
        aria-label={`${map.name}. Use the arrow keys to move the cursor and Enter to choose a tile.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setCursor(null)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && onAim(null)}
      >
        <Terrain map={map} theme={theme} />

        <g>
          {map.rows.map((row, y) =>
            [...row].map((_, x) => {
              const k = key({ x, y });
              const open = highlights.tiles.has(k);
              const hit = highlights.area.has(k);
              return (
                <rect
                  key={k}
                  data-tile={k}
                  data-open={open || undefined}
                  x={x * T + 1.5}
                  y={y * T + 1.5}
                  width={T - 3}
                  height={T - 3}
                  rx={4}
                  className={
                    hit
                      ? 'fill-bad/50'
                      : open
                        ? highlights.tone === 'move'
                          ? 'cursor-pointer fill-accent/10 stroke-accent/35 hover:fill-accent/40'
                          : 'cursor-pointer fill-white/10 hover:fill-white/25'
                        : 'fill-transparent'
                  }
                  onClick={() => onPick({ x, y })}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && onAim({ x, y })}
                />
              );
            }),
          )}
        </g>

        {bodies.map((c) => (
          <Token
            key={c.id}
            c={c}
            hero={c.side === 'party' ? heroes[c.ref] : undefined}
            active={c.id === active.id}
            target={highlights.targets.has(c.id)}
            onClick={() => onPick(c.pos)}
            onEnter={() => onAim(c.pos)}
          />
        ))}

        {cursor && (
          <rect
            x={cursor.x * T + 1}
            y={cursor.y * T + 1}
            width={T - 2}
            height={T - 2}
            rx={4}
            className="pointer-events-none fill-none stroke-white"
            strokeWidth={2.5}
          />
        )}
      </svg>
    </div>
  );
}

/** Deterministic variety, so tiles differ but never flicker between renders. */
const noise = (x: number, y: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function Terrain({ map, theme }: { map: MapData; theme: Theme }) {
  return (
    <g>
      {map.rows.map((row, y) =>
        [...row].map((tile, x) => {
          const [px, py] = [x * T, y * T];
          const n = noise(x, y);
          if (tile === '#') {
            const open = map.rows[y + 1]?.[x] !== undefined && map.rows[y + 1]![x] !== '#';
            return (
              <g key={`${x},${y}`}>
                <rect x={px} y={py} width={T + 0.5} height={T + 0.5} fill={theme.top} />
                {map.theme === 'forest' ? (
                  <circle
                    cx={px + T / 2 + (n - 0.5) * 8}
                    cy={py + T / 2}
                    r={15 + n * 7}
                    fill={theme.wall}
                  />
                ) : (
                  <path
                    d={`M${px + 4} ${py + 9 + n * 12}h${12 + n * 16}M${px + 14} ${py + 28}h${10 + n * 12}`}
                    stroke={theme.wall}
                    strokeWidth={2}
                  />
                )}
                {open && (
                  <rect x={px} y={py + T - 9} width={T + 0.5} height={9.5} fill={theme.wall} />
                )}
              </g>
            );
          }
          return (
            <g key={`${x},${y}`}>
              <rect
                x={px}
                y={py}
                width={T + 0.5}
                height={T + 0.5}
                fill={theme.floor[(x + y) % 2]}
              />
              {n > 0.72 && tile !== ',' && (
                <path
                  d={`M${px + 8 + n * 9} ${py + 12}l${6 * n} ${8}l${-4} ${7}`}
                  fill="none"
                  stroke="#000"
                  strokeOpacity={0.2}
                  strokeWidth={1.5}
                />
              )}
              {tile === ',' && (
                <path
                  d={`M${px + 7} ${py + 16}l3-8 3 8M${px + 23} ${py + 13}l3-8 3 8M${px + 14} ${py + 32}l3-9 3 9M${px + 28} ${py + 34}l2-7 3 7`}
                  fill="none"
                  stroke={theme.rough}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={0.8}
                />
              )}
              {tile === 'o' &&
                (map.theme === 'wood' ? (
                  <g>
                    <rect x={px + 5} y={py + 8} width={30} height={26} rx={3} fill="#0006" />
                    <rect x={px + 5} y={py + 5} width={30} height={26} rx={3} fill={theme.cover} />
                    <path d={`M${px + 5} ${py + 14}h30M${px + 5} ${py + 22}h30`} stroke="#0003" />
                  </g>
                ) : map.theme === 'grave' ? (
                  <path
                    d={`M${px + 9} ${py + 34}V${py + 16}q11-15 22 0v18z`}
                    fill={theme.cover}
                    stroke="#0006"
                    strokeWidth={2}
                  />
                ) : (
                  <path
                    d={`M${px + 5} ${py + 29}l${5 + n * 3}-17 13-5 11 12 1 12-13 5z`}
                    fill={theme.cover}
                    stroke="#0006"
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                ))}
            </g>
          );
        }),
      )}
    </g>
  );
}

function Token({
  c,
  hero,
  active,
  target,
  onClick,
  onEnter,
}: {
  c: Combatant;
  hero?: Hero;
  active: boolean;
  target: boolean;
  onClick: () => void;
  onEnter: () => void;
}) {
  const monster = MONSTERS[c.ref];
  const party = c.side === 'party';
  const icon = hero ? classPath(hero.classId) : kindPath(monster?.kind ?? 'humanoid');
  const part = c.hp / c.maxHp;
  const down = c.dead || c.hp === 0;
  const round = 2 * Math.PI * 16;
  return (
    <g
      data-token={c.id}
      style={{ transform: `translate(${c.pos.x * T + T / 2}px, ${c.pos.y * T + T / 2}px)` }}
      className={`transition-transform duration-500 ease-out ${c.dead ? 'pointer-events-none opacity-25' : down ? 'opacity-60' : ''} ${target ? 'cursor-pointer' : ''}`}
      onClick={onClick}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onEnter()}
    >
      <title>{`${c.name}, ${c.hp} of ${c.maxHp} hit points`}</title>
      <g transform={monster?.boss ? 'scale(1.18)' : undefined}>
        <ellipse cy={14} rx={14} ry={5} fill="#000" opacity={0.4} />
        {active && (
          <circle r={19} className="animate-flicker fill-none stroke-accent" strokeWidth={2.5} />
        )}
        {target && (
          <circle
            r={19}
            className={`fill-none ${party ? 'stroke-good' : 'stroke-bad'}`}
            strokeWidth={2.5}
            strokeDasharray="5 3"
          />
        )}
        <circle r={16} fill={party ? '#20334a' : '#4a201d'} stroke="#0009" strokeWidth={3} />
        <circle
          r={16}
          fill="none"
          strokeWidth={3}
          strokeDasharray={`${round * part} ${round}`}
          transform="rotate(-90)"
          className={`transition-[stroke-dasharray] duration-500 ${party ? 'stroke-good' : 'stroke-bad'}`}
        />
        <path d={icon} transform="translate(-9.6 -9.6) scale(0.8)" fill="#f3ecdf" />
        {isHelpless(c) && !c.dead && (
          <path d="M-9 -9L9 9M9 -9L-9 9" className="stroke-bad" strokeWidth={3} />
        )}
      </g>
      {!c.dead && c.conditions.length > 0 && (
        <g>
          <circle cx={13} cy={-13} r={6.5} fill="#0b0c0f" className="stroke-accent" />
          <text
            x={13}
            y={-10}
            textAnchor="middle"
            fontSize={9}
            className="fill-bone font-sans font-bold"
          >
            {c.conditions.length}
          </text>
        </g>
      )}
      {!party && /\d$/.test(c.name) && !c.dead && (
        <g>
          <circle cx={-13} cy={-13} r={6.5} fill="#0b0c0f" className="stroke-bad" />
          <text
            x={-13}
            y={-9.5}
            textAnchor="middle"
            fontSize={10}
            className="fill-bone font-sans font-bold"
          >
            {c.name.slice(-1)}
          </text>
        </g>
      )}
    </g>
  );
}
