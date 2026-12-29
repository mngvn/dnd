/**
 * Battle maps as text. One character is one 5-foot tile.
 *   .  open floor        ,  rough ground (costs double)
 *   #  wall              o  low cover (blocks movement, not sight; gives half cover)
 *   P  hero start        M  monster start
 */
export interface BattleMap {
  id: string;
  name: string;
  theme: 'stone' | 'forest' | 'wood' | 'cavern' | 'snow' | 'grave';
  rows: string[];
}

const list: BattleMap[] = [
  {
    id: 'road',
    name: 'Forest Road',
    theme: 'forest',
    rows: [
      '##,,..M..,,,###',
      '#,,o...M...o,,#',
      ',,,.......M.,,,',
      ',..o......o...,',
      '...............',
      '....o.....o....',
      ',..............',
      ',,o....P....o,,',
      '#,,..P.P.P..,,#',
      '##,,..P.P..,,##',
    ],
  },
  {
    id: 'tavern',
    name: 'Tavern Floor',
    theme: 'wood',
    rows: [
      '###############',
      '#ooooo...#..M.#',
      '#....o...#....#',
      '#....o......M.#',
      '#.........o...#',
      '#..o...o....M.#',
      '#.............#',
      '#.P.o....o....#',
      '#.PP......o...#',
      '#.PP..........#',
      '######..#######',
    ],
  },
  {
    id: 'graveyard',
    name: 'Graveyard',
    theme: 'grave',
    rows: [
      '#######..######',
      '#..o...M....o.#',
      '#.o..o...o.M..#',
      '#......M......#',
      '#.o..o...o..o.#',
      '#,,...........#',
      '#,,o.o...o..o.#',
      '#,............#',
      '#..o.P.P.P..o.#',
      '#.....P.P.....#',
      '######...######',
    ],
  },
  {
    id: 'crypt',
    name: 'Crypt',
    theme: 'stone',
    rows: [
      '###############',
      '#...M.....M...#',
      '#.o.........o.#',
      '#....#...#....#',
      '#.o....M....o.#',
      '#....#...#....#',
      '#.o.........o.#',
      '#....#...#....#',
      '#.....P.P.....#',
      '#....P.P.P....#',
      '######...######',
    ],
  },
  {
    id: 'cavern',
    name: 'Cavern',
    theme: 'cavern',
    rows: [
      '#####..M..#####',
      '###....M....###',
      '##...o....M..##',
      '#..,,......o..#',
      '#.,,,,..##....#',
      '...,,...##.....',
      '#....o.....,,.#',
      '#..........,,,#',
      '##...P.P.P.,,##',
      '###...P.P...###',
      '#####.....#####',
    ],
  },
  {
    id: 'ruins',
    name: 'Broken Hall',
    theme: 'stone',
    rows: [
      '##.####.####.##',
      '#...M.....M...#',
      '#..#.......#..#',
      '......oMo......',
      '#..#.......#..#',
      '#,,...........#',
      '#,,#.......#..#',
      '....o.....o....',
      '#..#..P.P..#..#',
      '#....P.P.P....#',
      '##.####.####.##',
    ],
  },
  {
    id: 'pass',
    name: 'Mountain Pass',
    theme: 'snow',
    rows: [
      '####..M...#####',
      '###.....M..####',
      '##..o......,###',
      '#.....M..o.,,##',
      '#...........,,#',
      '#,,...o.......#',
      '##,,.......o..#',
      '###,..........#',
      '####...P.P.o.##',
      '#####.P.P.P.###',
      '######.....####',
    ],
  },
];

export const MAPS: Record<string, BattleMap> = Object.fromEntries(list.map((m) => [m.id, m]));
export const MAP_IDS = list.map((m) => m.id) as [string, ...string[]];
