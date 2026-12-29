/** The curated scene library. The DM picks one of these; the interface draws it. */
export const SCENE_IDS = [
  'village',
  'tavern',
  'forest',
  'road',
  'mountain',
  'cavern',
  'crypt',
  'graveyard',
  'ruins',
  'castle',
  'swamp',
  'coast',
  'temple',
  'city',
  'camp',
  'fire',
] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export const SETTINGS = {
  heartlands: {
    name: 'The Lantern March',
    blurb:
      'Misty borderlands where every village keeps a light burning, and an older one watches back.',
  },
  frostreach: {
    name: 'Frostreach',
    blurb: 'A frozen frontier of drowned kingdoms, whale-bone halls and long nights.',
  },
  sunkenCity: {
    name: 'The Sunken City',
    blurb: 'Canals, masks and guild wars in a port slowly losing to the tide.',
  },
  emberwaste: {
    name: 'The Emberwaste',
    blurb: 'Ash deserts and buried engines from an empire that burned itself down.',
  },
} as const;
export type SettingId = keyof typeof SETTINGS;
export const SETTING_IDS = Object.keys(SETTINGS) as [SettingId, ...SettingId[]];

export const TONES = {
  heroic: { name: 'Heroic', blurb: 'Bold deeds, clear stakes, hope at the end.' },
  gothic: { name: 'Gothic horror', blurb: 'Dread, bad bargains, and things in the walls.' },
  comedic: { name: 'Light-hearted', blurb: 'Capers, absurd villains and warm endings.' },
  gritty: { name: 'Gritty', blurb: 'Scarce coin, hard choices, no clean hands.' },
} as const;
export type ToneId = keyof typeof TONES;
export const TONE_IDS = Object.keys(TONES) as [ToneId, ...ToneId[]];
