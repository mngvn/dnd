import { memo } from 'react';
import type { SceneId } from '@/game/content/scenes';
import { Rng } from '@/game/rng';

/**
 * The scene library. Every backdrop is drawn from a few layered silhouettes and one light
 * source, so it stays sharp at any size, weighs nothing, and shares a single visual voice.
 */
interface Palette {
  sky: [string, string, string];
  far: string;
  mid: string;
  near: string;
  /** The light in the scene, which also becomes the interface accent colour. */
  accent: string;
  light: [x: number, y: number, radius: number];
}

export const PALETTES: Record<SceneId, Palette> = {
  village: {
    sky: ['#10161f', '#26323b', '#6f7a72'],
    far: '#2b373c',
    mid: '#182126',
    near: '#0a0e11',
    accent: '#e3b063',
    light: [1080, 470, 420],
  },
  tavern: {
    sky: ['#160d08', '#3a2010', '#70401c'],
    far: '#2c180c',
    mid: '#1c0f08',
    near: '#0c0704',
    accent: '#eda24c',
    light: [1050, 560, 620],
  },
  forest: {
    sky: ['#0b1512', '#1d342b', '#5c7a5a'],
    far: '#223a30',
    mid: '#12211b',
    near: '#070d0b',
    accent: '#b4c971',
    light: [980, 330, 480],
  },
  road: {
    sky: ['#151a2a', '#48435a', '#c07f61'],
    far: '#3a3748',
    mid: '#211f2b',
    near: '#0d0c12',
    accent: '#eb9f74',
    light: [1000, 520, 520],
  },
  mountain: {
    sky: ['#0f1826', '#39506a', '#b9c4c8'],
    far: '#4b6076',
    mid: '#26364a',
    near: '#0c131c',
    accent: '#a9cfe6',
    light: [1120, 260, 440],
  },
  cavern: {
    sky: ['#05090c', '#0d2027', '#1f4a50'],
    far: '#10282e',
    mid: '#0a181c',
    near: '#04090b',
    accent: '#6fd0c5',
    light: [940, 520, 460],
  },
  crypt: {
    sky: ['#07090b', '#152022', '#38504a'],
    far: '#18262a',
    mid: '#0e1719',
    near: '#050809',
    accent: '#a5d8a8',
    light: [980, 500, 430],
  },
  graveyard: {
    sky: ['#0a0f18', '#1f2d3d', '#5b7282'],
    far: '#223140',
    mid: '#121c26',
    near: '#070b10',
    accent: '#b6cadb',
    light: [1120, 230, 420],
  },
  ruins: {
    sky: ['#1a1420', '#4a3545', '#b07a62'],
    far: '#43313f',
    mid: '#251b26',
    near: '#0e0a0f',
    accent: '#e59b7e',
    light: [1040, 440, 480],
  },
  castle: {
    sky: ['#0d1020', '#2b2c4c', '#7b6a86'],
    far: '#2a2b46',
    mid: '#171829',
    near: '#090a12',
    accent: '#c9a9e0',
    light: [1130, 280, 420],
  },
  swamp: {
    sky: ['#0c120e', '#28352a', '#75805a'],
    far: '#2a382c',
    mid: '#161f18',
    near: '#080c09',
    accent: '#cfd06f',
    light: [1000, 500, 440],
  },
  coast: {
    sky: ['#0c1722', '#2b4a5c', '#c9a982'],
    far: '#2f4d5d',
    mid: '#17303d',
    near: '#081118',
    accent: '#f0c08a',
    light: [1080, 480, 480],
  },
  temple: {
    sky: ['#0f0d14', '#322a38', '#8b7455'],
    far: '#2b2430',
    mid: '#1a161e',
    near: '#0a080c',
    accent: '#f0cf87',
    light: [1000, 300, 520],
  },
  city: {
    sky: ['#0b1220', '#23384f', '#7f7f86'],
    far: '#263a50',
    mid: '#142231',
    near: '#080e16',
    accent: '#f0b872',
    light: [1100, 500, 460],
  },
  camp: {
    sky: ['#080c16', '#17223a', '#33415c'],
    far: '#18253c',
    mid: '#0f1828',
    near: '#060910',
    accent: '#f39a4e',
    light: [980, 640, 400],
  },
  fire: {
    sky: ['#180806', '#5a1c0e', '#d8642a'],
    far: '#4a180d',
    mid: '#270c07',
    near: '#0f0403',
    accent: '#ff9254',
    light: [1000, 600, 680],
  },
};

const W = 1600;
const H = 900;
const f = (n: number) => n.toFixed(0);

function ridge(rng: Rng, y: number, height: number, step: number): string {
  let d = `M0 ${H}L0 ${f(y)}`;
  for (let x = 0; x <= W; x += step)
    d += `L${f(x + rng.next() * step * 0.5)} ${f(y - rng.next() * height)}`;
  return `${d}L${W} ${f(y)}L${W} ${H}Z`;
}

/** Overlapping sine waves: soft hills, water edges and drifts. */
function hills(rng: Rng, y: number, height: number): string {
  const [a, b] = [rng.next() * 6, rng.next() * 6];
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 40) {
    d += `L${x} ${f(y - height * (0.6 * Math.sin(x / 260 + a) + 0.4 * Math.sin(x / 97 + b)))}`;
  }
  return `${d}L${W} ${H}Z`;
}

function pines(rng: Rng, base: number, count: number, size: number): string {
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = (i + rng.next() * 0.8) * (W / count);
    const h = size * (0.6 + rng.next() * 0.7);
    const w = h * 0.17;
    const y = base + rng.next() * 30;
    d += `M${f(x)} ${f(y - h)}`;
    for (let t = 1; t <= 4; t++)
      d += `L${f(x + (w * t) / 4)} ${f(y - h + (h * t) / 4.4)}L${f(x + (w * t) / 8)} ${f(y - h + (h * t) / 4.4)}`;
    d += `L${f(x)} ${f(y + 60)}`;
    for (let t = 4; t >= 1; t--)
      d += `L${f(x - (w * t) / 8)} ${f(y - h + (h * t) / 4.4)}L${f(x - (w * t) / 4)} ${f(y - h + (h * t) / 4.4)}`;
    d += 'Z';
  }
  return d;
}

function trunks(rng: Rng, count: number, width: number): string {
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = (i + rng.next()) * (W / count);
    const w = width * (0.6 + rng.next());
    const lean = (rng.next() - 0.5) * 60;
    d += `M${f(x)} 0L${f(x + w)} 0L${f(x + w * 1.2 + lean)} ${H - 130}Q${f(x + w * 1.6 + lean)} ${H - 60} ${f(x + w * 2.4 + lean)} ${H}L${f(x - w * 1.4 + lean)} ${H}Q${f(x - w * 0.4 + lean)} ${H - 60} ${f(x - w * 0.1 + lean)} ${H - 130}Z`;
  }
  return d;
}

interface Built {
  shape: string;
  windows: { x: number; y: number; w: number; h: number }[];
}

function houses(rng: Rng, base: number, count: number, size: number, tall = 1): Built {
  let shape = '';
  const windows: Built['windows'] = [];
  for (let i = 0; i < count; i++) {
    const w = size * (0.7 + rng.next() * 0.6);
    const h = size * (0.5 + rng.next() * 0.5) * tall;
    const x = (i + rng.next() * 0.5) * (W / count) - 20;
    const y = base - h + rng.next() * 20;
    const roof = size * (0.35 + rng.next() * 0.25);
    shape += `M${f(x)} ${H}L${f(x)} ${f(y)}L${f(x - 10)} ${f(y)}L${f(x + w / 2)} ${f(y - roof)}L${f(x + w + 10)} ${f(y)}L${f(x + w)} ${f(y)}L${f(x + w)} ${H}Z`;
    const rows = tall > 1 ? 3 : 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 2; c++) {
        if (rng.next() < 0.62)
          windows.push({
            x: x + w * (0.22 + c * 0.38),
            y: y + h * 0.16 + r * size * 0.42,
            w: size * 0.11,
            h: size * 0.17,
          });
      }
    }
  }
  return { shape, windows };
}

function tower(x: number, w: number, top: number, spire: number): string {
  const m = w / 7;
  let d = `M${x} ${H}L${x} ${top}`;
  if (spire > 0)
    return `${d}L${x - 8} ${top}L${x + w / 2} ${top - spire}L${x + w + 8} ${top}L${x + w} ${top}L${x + w} ${H}Z`;
  for (let i = 0; i < 7; i++)
    d += `L${f(x + i * m)} ${top - (i % 2 === 0 ? 22 : 0)}L${f(x + (i + 1) * m)} ${top - (i % 2 === 0 ? 22 : 0)}`;
  return `${d}L${x + w} ${H}Z`;
}

/** A wall pierced by pointed or round arches; the holes show the light behind. */
function arcade(count: number, inset: number, spring: number, pointed: boolean): string {
  let d = `M0 0H${W}V${H}H0Z`;
  const span = W / count;
  for (let i = 0; i < count; i++) {
    const [l, r] = [i * span + inset, (i + 1) * span - inset];
    const c = (l + r) / 2;
    const rise = pointed ? (r - l) * 0.8 : (r - l) * 0.5;
    d += pointed
      ? `M${f(l)} ${H}V${spring}Q${f(l)} ${f(spring - rise * 0.6)} ${f(c)} ${f(spring - rise)}Q${f(r)} ${f(spring - rise * 0.6)} ${f(r)} ${spring}V${H}Z`
      : `M${f(l)} ${H}V${spring}A${f((r - l) / 2)} ${f(rise)} 0 0 1 ${f(r)} ${spring}V${H}Z`;
  }
  return d;
}

function stalactites(rng: Rng, depth: number): string {
  let d = 'M0 0';
  for (let x = 0; x <= W; x += 46)
    d += `L${x} ${f(depth * 0.3 + rng.next() * 30)}L${x + 23} ${f(depth * (0.4 + rng.next() * 0.9))}`;
  return `${d}L${W} 0Z`;
}

function graves(rng: Rng, base: number, count: number): string {
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = (i + rng.next() * 0.7) * (W / count);
    const [w, h] = [34 + rng.next() * 26, 60 + rng.next() * 60];
    const y = base + rng.next() * 60;
    const t = (rng.next() - 0.5) * 16;
    d +=
      rng.next() < 0.3
        ? `M${f(x)} ${f(y)}l${f(t)} ${f(-h * 1.5)}h12l${f(-t)} ${f(h * 1.5)}ZM${f(x - 20 + t * 0.7)} ${f(y - h)}h54v12h-54Z`
        : `M${f(x)} ${f(y + 40)}L${f(x + t)} ${f(y - h * 0.6)}Q${f(x + w / 2 + t)} ${f(y - h * 1.2)} ${f(x + w + t)} ${f(y - h * 0.6)}L${f(x + w)} ${f(y + 40)}Z`;
  }
  return d;
}

function bareTree(x: number, y: number, s: number): string {
  return `M${x} ${y}q${8 * s} ${-120 * s} ${-6 * s} ${-220 * s}q${-50 * s} ${-60 * s} ${-120 * s} ${-90 * s}q${80 * s} ${20 * s} ${118 * s} ${64 * s}q${-10 * s} ${-90 * s} ${-50 * s} ${-160 * s}q${56 * s} ${60 * s} ${66 * s} ${150 * s}q${30 * s} ${-80 * s} ${100 * s} ${-120 * s}q${-60 * s} ${66 * s} ${-84 * s} ${150 * s}q${60 * s} ${-30 * s} ${130 * s} ${-30 * s}q${-90 * s} ${24 * s} ${-128 * s} ${80 * s}q${10 * s} ${90 * s} ${22 * s} ${176 * s}Z`;
}

const at = (d: string, fill: string, key: string) => (
  <path key={key} d={d} fill={fill} fillRule="evenodd" />
);

function lit(built: Built, colour: string, key: string) {
  return (
    <g key={key} fill={colour} className="animate-flicker">
      {built.windows.map((w, i) => (
        <rect key={i} x={f(w.x)} y={f(w.y)} width={f(w.w)} height={f(w.h)} rx={2} />
      ))}
    </g>
  );
}

function layers(id: SceneId, p: Palette, rng: Rng) {
  switch (id) {
    case 'village':
    case 'city': {
      const tall = id === 'city' ? 1.8 : 1;
      const back = houses(rng, 610, 11, 130, tall);
      const front = houses(rng, 760, 7, 200, tall);
      return [
        at(hills(rng, 560, 50), p.far, 'hills'),
        at(back.shape, p.mid, 'back'),
        at(hills(rng, 690, 12), p.mid, 'street'),
        at(tower(1010, 62, 330, 150), p.mid, 'church'),
        lit(back, p.accent, 'lit-back'),
        at(front.shape, p.near, 'front'),
        lit(front, p.accent, 'lit-front'),
        at(hills(rng, 840, 16), p.near, 'ground'),
      ];
    }
    case 'tavern':
      return [
        at(arcade(5, 34, 330, false), p.far, 'wall'),
        <rect key="beam" y={150} width={W} height={46} fill={p.mid} />,
        <g key="beams" fill={p.near}>
          {[150, 520, 890, 1260].map((x) => (
            <path
              key={x}
              d={`M${x} 0h54v${H}h-54Z M${x - 90} 196l90 96v-96Z M${x + 144} 196l-90 96v-96Z`}
            />
          ))}
        </g>,
        <g key="lamps" fill={p.accent} className="animate-flicker">
          {[360, 730, 1100, 1450].map((x) => (
            <path key={x} d={`M${x} 196v60h3v-60Z M${x - 13} 256h29l6 40h-41Z`} />
          ))}
        </g>,
        at(hills(rng, 800, 14), p.near, 'crowd'),
      ];
    case 'forest':
      return [
        at(pines(rng, 640, 26, 330), p.far, 'far'),
        at(trunks(rng, 9, 26), p.mid, 'mid'),
        at(trunks(rng, 4, 62), p.near, 'near'),
        at(hills(rng, 820, 24), p.near, 'floor'),
      ];
    case 'road':
      return [
        at(ridge(rng, 600, 120, 130), p.far, 'far'),
        at(hills(rng, 660, 40), p.mid, 'mid'),
        <path
          key="road"
          d={`M930 652Q1060 700 860 760T640 ${H}H1240Q1080 800 1100 740T960 652Z`}
          fill={p.far}
          opacity={0.75}
        />,
        at(pines(rng, 760, 13, 190), p.near, 'near'),
        at(hills(rng, 850, 26), p.near, 'floor'),
      ];
    case 'mountain':
      return [
        at(ridge(rng, 600, 420, 150), p.far, 'far'),
        at(ridge(rng, 700, 300, 120), p.mid, 'mid'),
        at(pines(rng, 850, 24, 150), p.near, 'near'),
      ];
    case 'cavern':
      return [
        at(stalactites(rng, 300), p.far, 'top-far'),
        at(ridge(rng, 740, 130, 70), p.far, 'far'),
        at(stalactites(rng, 190), p.near, 'top'),
        <ellipse key="pool" cx={960} cy={735} rx={420} ry={34} fill={p.accent} opacity={0.22} />,
        at(ridge(rng, 850, 110, 60), p.near, 'near'),
      ];
    case 'crypt':
      return [
        at(arcade(7, 30, 380, true), p.far, 'back'),
        at(arcade(4, 74, 300, true), p.mid, 'front'),
        <g key="tombs" fill={p.near}>
          <path d="M150 760h300l24 40v100H126v-100Z M1130 760h300l24 40v100h-348v-100Z" />
          <path d="M210 760q90-46 190 0Z M1190 760q90-46 190 0Z" />
        </g>,
        at(hills(rng, 880, 8), p.near, 'floor'),
      ];
    case 'graveyard':
      return [
        at(hills(rng, 620, 40), p.far, 'far'),
        at(tower(560, 90, 430, 170), p.far, 'chapel'),
        at(graves(rng, 700, 15), p.mid, 'graves'),
        at(bareTree(330, 860, 1.5), p.near, 'tree'),
        at(graves(rng, 830, 8), p.near, 'graves-near'),
        at(hills(rng, 865, 14), p.near, 'floor'),
      ];
    case 'ruins':
      return [
        at(ridge(rng, 620, 130, 140), p.far, 'far'),
        <path
          key="columns"
          fill={p.mid}
          d={`M240 ${H}V330l70-26v596Z M430 ${H}V420l66 30v450Z M690 ${H}V250h-22v-34h116v34h-22v650Z M690 216h420v44H690Z M1040 ${H}V260h72v640Z M1290 ${H}V500l76-60v460Z`}
        />,
        at(hills(rng, 790, 36), p.near, 'near'),
      ];
    case 'castle':
      return [
        at(ridge(rng, 660, 160, 150), p.far, 'far'),
        <g key="keep" fill={p.mid}>
          {[
            tower(560, 420, 470, 0),
            tower(500, 100, 370, 150),
            tower(720, 120, 280, 190),
            tower(940, 100, 390, 130),
            tower(1060, 230, 560, 0),
          ].map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>,
        <g key="lit" fill={p.accent} className="animate-flicker">
          <path d="M770 350h18v34h-18Z M542 440h14v28h-14Z M984 460h14v28h-14Z M650 560h14v28h-14Z M860 580h14v28h-14Z" />
        </g>,
        at(hills(rng, 770, 54), p.near, 'hill'),
      ];
    case 'swamp':
      return [
        at(pines(rng, 620, 18, 170), p.far, 'far'),
        <path key="water" d={`M0 690H${W}V${H}H0Z`} fill={p.mid} />,
        <ellipse key="glow" cx={1000} cy={730} rx={380} ry={18} fill={p.accent} opacity={0.2} />,
        at(bareTree(480, 830, 1.35), p.near, 'tree'),
        at(bareTree(1340, 800, 1.05), p.near, 'tree-2'),
        at(hills(rng, 860, 22), p.near, 'bank'),
      ];
    case 'coast':
      return [
        <path key="sea" d={`M0 590H${W}V${H}H0Z`} fill={p.far} />,
        <path
          key="shine"
          d="M980 596h200l60 90h-320Z M940 700h300l50 60h-400Z"
          fill={p.accent}
          opacity={0.28}
        />,
        <path
          key="ship"
          d="M620 620h250l-34 48H660Z M730 620V400h7v220Z M742 420q90 80 0 170Z M724 430q-70 80 0 150Z"
          fill={p.mid}
        />,
        <path
          key="cliff"
          d={`M0 ${H}V430l130-40 60 90 110 20 40 130 130 50 60 90 170 130Z M${W} ${H}V640l-90-10-70 80-110 20-90 90-120 80Z`}
          fill={p.near}
        />,
      ];
    case 'temple':
      return [
        at(arcade(5, 56, 340, true), p.far, 'back'),
        <path
          key="beams"
          d="M900 0h120l260 900H820Z M620 0h60l40 900H480Z"
          fill={p.accent}
          opacity={0.12}
        />,
        at(arcade(3, 110, 250, true), p.mid, 'front'),
        <path
          key="altar"
          d="M880 720h240v30h-20v120H900V750h-20Z M994 600h12v36h30v12h-30v72h-12v-72h-30v-12h30Z"
          fill={p.near}
        />,
        at(hills(rng, 868, 6), p.near, 'floor'),
      ];
    case 'camp':
      return [
        at(ridge(rng, 620, 170, 160), p.far, 'far'),
        at(pines(rng, 720, 20, 230), p.mid, 'mid'),
        <path key="tents" d="M560 800l130-170 130 170Z M1130 810l150-190 150 190Z" fill={p.near} />,
        <path
          key="flame"
          d="M980 640q46 60 34 100q-6 34-34 40q-30-6-36-40q-4-30 16-50q4 22 14 26q-10-40 6-76Z"
          fill={p.accent}
          className="animate-flicker"
        />,
        at(hills(rng, 830, 18), p.near, 'floor'),
      ];
    case 'fire': {
      const town = houses(rng, 740, 8, 170, 1.2);
      return [
        at(ridge(rng, 640, 220, 70), p.far, 'far'),
        <path
          key="flames"
          d={ridge(new Rng(9), 760, 330, 44)}
          fill={p.accent}
          opacity={0.35}
          className="animate-flicker"
        />,
        at(town.shape, p.near, 'town'),
        lit(town, p.accent, 'lit'),
        at(hills(rng, 830, 14), p.near, 'ground'),
      ];
    }
  }
}

export const SceneArt = memo(function SceneArt({
  scene,
  className = '',
}: {
  scene: SceneId;
  className?: string;
}) {
  const p = PALETTES[scene];
  const seed = [...scene].reduce((n, c) => n * 31 + c.charCodeAt(0), 7);
  const rng = new Rng(seed);
  const [x, y, r] = p.light;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className={className}
    >
      <defs>
        <linearGradient id={`${scene}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="0.45" stopColor={p.sky[1]} />
          <stop offset="0.78" stopColor={p.sky[2]} />
        </linearGradient>
        <radialGradient id={`${scene}-light`}>
          <stop offset="0" stopColor={p.accent} stopOpacity="0.75" />
          <stop offset="0.25" stopColor={p.accent} stopOpacity="0.32" />
          <stop offset="1" stopColor={p.accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${scene}-mist`}>
          <stop offset="0" stopColor={p.sky[2]} stopOpacity="0.34" />
          <stop offset="0.6" stopColor={p.sky[2]} stopOpacity="0.14" />
          <stop offset="1" stopColor={p.sky[2]} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${scene}-sky)`} />
      <circle cx={x} cy={y} r={r} fill={`url(#${scene}-light)`} />
      {layers(scene, p, rng)}
      <g className="animate-drift">
        <ellipse cx={600} cy={650} rx={900} ry={130} fill={`url(#${scene}-mist)`} />
        <ellipse cx={1400} cy={740} rx={900} ry={110} fill={`url(#${scene}-mist)`} />
      </g>
      <circle cx={x} cy={y} r={r * 0.7} fill={`url(#${scene}-light)`} opacity={0.35} />
    </svg>
  );
});
