import type { ClassId } from '@/game/content/classes';
import type { Monster } from '@/game/content/monsters';

/** Emblems on a 24 by 24 grid, so heroes and monsters read at a glance on the map. */
const CLASS_PATHS: Record<ClassId, string> = {
  fighter: 'M12 2l2 3v9h3v2h-3.6v4.2h1.1V22H9.5v-1.8h1.1V16H7v-2h3V5z',
  rogue: 'M4.5 3l8 6.5 2-2 1.7 1.7-1.3 1.3 5.6 6.2-2.3 2.3-6.2-5.6-1.3 1.3L9 13l2-2z',
  wizard: 'M12 2l2.3 6.7L21 9.5l-5.4 4.2L17.5 21 12 16.9 6.5 21l1.9-7.3L3 9.5l6.7-.8z',
  cleric: 'M10.5 2h3v4.5H18v3h-4.5V22h-3V9.5H6v-3h4.5z',
  ranger:
    'M4 3c8 .5 15.5 8 16 16l-1.8.2C17.6 12.5 11.5 6.4 4.8 5.8zM3 19.5L14.5 8H12V6h6v6h-2V9.5L4.5 21z',
  bard: 'M14.5 2h4v2h-2v11.2A4.8 4.8 0 1 1 14 11zM11 14.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
};
const KIND_PATHS: Record<Monster['kind'], string> = {
  humanoid: 'M12 2c4.5 0 7 3 7 7.5V17l-4 4v-7h2v-3H7v3h2v7l-4-4V9.5C5 5 7.5 2 12 2z',
  beast:
    'M7 4a2 2.7 0 1 1 0 5.4A2 2.7 0 0 1 7 4zm10 0a2 2.7 0 1 1 0 5.4A2 2.7 0 0 1 17 4zM3.5 10a1.8 2.4 0 1 1 0 4.8 1.8 2.4 0 0 1 0-4.8zm17 0a1.8 2.4 0 1 1 0 4.8 1.8 2.4 0 0 1 0-4.8zM12 11c3.5 0 6 4 6 6.8 0 3.2-3.5 2-6 2s-6 1.2-6-2C6 15 8.5 11 12 11z',
  undead:
    'M12 2c5 0 8 3.3 8 7.8 0 2.7-1.2 4.6-3 5.7V19h-2v2.5h-2V19h-2v2.5H9V19H7v-3.5c-1.8-1.1-3-3-3-5.7C4 5.3 7 2 12 2zM8.5 8.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  monstrosity:
    'M12 5c5 0 8.5 3.8 10.5 7-2 3.2-5.5 7-10.5 7S3.5 15.2 1.5 12C3.5 8.8 7 5 12 5zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 1.5c.9 0 1.2 1.2 1.2 2.5s-.3 2.5-1.2 2.5-1.2-1.2-1.2-2.5.3-2.5 1.2-2.5z',
  giant: 'M15 2c4 0 6 2.5 6 5.5 0 3.5-3 5.5-6 5.3L6.5 22 3 18.5l8.3-9C11 5.5 12 2 15 2z',
  dragon: 'M2 6l7 2 3-6 3 6 7-2-3 7 2 7-5-3-4 5-4-5-5 3 2-7z',
  fiend:
    'M4 2c0 4 2 6 4.5 6.5 2-1 5-1 7 0C18 8 20 6 20 2c2.5 4 1.5 8-1 10 0 5-3 9.5-7 9.5S5 17 5 12C2.5 10 1.5 6 4 2zm4.5 10l3 2.5-3 .8zm7 0l-3 2.5 3 .8z',
};

export const classPath = (id: ClassId): string => CLASS_PATHS[id];
export const kindPath = (kind: Monster['kind']): string => KIND_PATHS[kind];

/** Hero portrait: class emblem inside a ring that shows remaining hit points. */
export function Portrait({
  classId,
  hp,
  max,
  size = 48,
}: {
  classId: ClassId;
  hp: number;
  max: number;
  size?: number;
}) {
  const part = Math.max(0, Math.min(1, hp / max));
  const round = 2 * Math.PI * 21;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <circle cx="24" cy="24" r="21" fill="#191c22" stroke="#ffffff22" strokeWidth="4" />
      <circle
        cx="24"
        cy="24"
        r="21"
        fill="none"
        strokeWidth="4"
        strokeDasharray={`${round * part} ${round}`}
        transform="rotate(-90 24 24)"
        className={`transition-[stroke-dasharray] duration-500 ${part > 0.35 ? 'stroke-good' : 'stroke-bad'}`}
      />
      <path
        d={CLASS_PATHS[classId]}
        transform="translate(12 12)"
        className={hp > 0 ? 'fill-bone' : 'fill-white/30'}
      />
    </svg>
  );
}

export function D20({
  value,
  success,
  size = 56,
}: {
  value: number;
  success?: boolean;
  size?: number;
}) {
  const tone = success === undefined ? 'text-accent' : success ? 'text-good' : 'text-bad';
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className={`shrink-0 ${tone}`}>
      <g className="animate-tumble" style={{ transformOrigin: 'center' }}>
        <path
          d="M32 3l25 14.5v29L32 61 7 46.5v-29z"
          fill="#0f1115"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M32 3L16 40h32zM7 17.5L16 40M57 17.5L48 40M7 46.5L16 40l16 21 16-21 9 6.5M7 17.5L32 3l25 14.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity="0.55"
        />
        <text
          x="32"
          y="36"
          textAnchor="middle"
          className="fill-bone font-sans font-bold"
          fontSize="17"
        >
          {value}
        </text>
      </g>
    </svg>
  );
}
