import type { Effect, JournalUpdate } from '@/game/campaign/dm-contract';
import type { SceneId } from '@/game/content/scenes';
import type { Skill } from '@/game/rules';

export interface Outcome {
  /** Prose for what just happened, told before the next scene is described. */
  text: string;
  to: string;
  effects?: Effect[];
  journal?: JournalUpdate[];
  flag?: string;
}

export interface Choice {
  label: string;
  /** Extra words that should lead a typed action here. */
  words: string[];
  /** Hidden until this flag is set, or once it is set when prefixed with "!". */
  when?: string;
  check?: { skill: Skill; dc: number; stakes: string };
  success: Outcome;
  failure?: Outcome;
}

export interface StoryNode {
  title: string;
  scene: SceneId;
  text: string;
  choices: Choice[];
  safeToRest?: boolean;
  /** A fight that starts on arrival. `victory` is where the story goes afterwards. */
  fight?: { monsters: string[]; map: string; victory: Outcome; defeat: Outcome };
  ending?: boolean;
}

const fx = (kind: Effect['kind'], amount: string | null, extra: Partial<Effect> = {}): Effect => ({
  kind,
  hero: null,
  amount,
  item: null,
  trinket: null,
  ...extra,
});
const note = (
  kind: JournalUpdate['kind'],
  title: string,
  body: string,
  status: JournalUpdate['status'] = 'active',
): JournalUpdate => ({ kind, title, body, status });

/**
 * "The Bell of Hollowmere": a complete adventure for levels 1 to 3 that needs no AI. It is
 * also the tutorial, and runs through the same checks, effects and combat as Claude does.
 */
export const START_JOURNAL: JournalUpdate[] = [
  note(
    'place',
    'Hollowmere',
    'A marsh village of forty roofs. Every window keeps a lantern lit, day and night.',
  ),
  note(
    'quest',
    'The bell that rings itself',
    'Each dusk the church bell tolls with nobody on the rope. Each dawn, someone else is gone.',
  ),
];

export const STORY: Record<string, StoryNode> = {
  arrival: {
    title: 'The Bell at Dusk',
    scene: 'village',
    text: 'Mist lies over the village of Hollowmere, so thick that the lanterns in its windows look drowned. As you reach the square the church bell begins to toll. You can see straight up into the open tower. The rope hangs still. The bell swings anyway.\n\nSix strokes, and it stops. Doors that had been open are now shut. Only the tavern, the Wading Heron, still shows a light at the door, and an old woman stands on its step, counting under her breath.',
    choices: [
      {
        label: 'Ask the old woman what she is counting',
        words: ['woman', 'talk', 'ask', 'speak', 'counting'],
        check: { skill: 'persuasion', dc: 11, stakes: 'She decides whether to trust you' },
        success: {
          text: '"Doors," she says. "I count which ones do not open again in the morning. Four, now." Her name is Maud Heron, she owns the tavern, and she presses a small iron key into your hand. "Father Aldous left me this. Said if he was ever taken, someone brave would want it. He was taken Tuesday."',
          to: 'tavern',
          flag: 'key',
          effects: [fx('trinket', null, { trinket: 'Iron crypt key' })],
          journal: [
            note(
              'person',
              'Maud Heron',
              'Keeps the Wading Heron. Gave you the missing priest’s iron key.',
            ),
          ],
        },
        failure: {
          text: '"Doors," she says, and looks you over, and does not explain. But she does not stop you following her inside.',
          to: 'tavern',
          journal: [
            note('person', 'Maud Heron', 'Keeps the Wading Heron. Knows more than she is saying.'),
          ],
        },
      },
      {
        label: 'Go straight to the church',
        words: ['church', 'bell', 'tower', 'temple'],
        success: {
          text: 'Your boots are loud on the empty street. Curtains move as you pass, and fall still.',
          to: 'church',
        },
      },
      {
        label: 'Search the square for tracks',
        words: ['track', 'search', 'look', 'investigate', 'footprints', 'ground'],
        check: { skill: 'survival', dc: 12, stakes: 'The mist is erasing the trail' },
        success: {
          text: 'There: bare feet, many of them, pressed deep and evenly as if they marched in step. They leave four different doors and all go the same way, past the church and into the graveyard. None of them come back.',
          to: 'church',
          flag: 'tracks',
          effects: [fx('xp', 'small')],
          journal: [
            note(
              'clue',
              'Marching footprints',
              'The missing walked barefoot, in step, to the graveyard. No tracks return.',
            ),
          ],
        },
        failure: {
          text: 'The mist has softened every mark into the same grey mud. The church door creaks, though there is no wind.',
          to: 'church',
        },
      },
    ],
  },

  tavern: {
    title: 'The Wading Heron',
    scene: 'tavern',
    safeToRest: true,
    text: 'The tavern is warm and full of people pretending not to listen. A fisherman turns his cup in circles. By the hearth sits a man in a good grey coat who has not touched his food, and who is smiling very slightly at the fire.\n\nMaud leans in as she pours. "The one in grey came the same week the bell started. Says he is a scholar. Never seen him open a book."',
    choices: [
      {
        label: 'Sit down across from the man in grey',
        words: ['grey', 'gray', 'man', 'scholar', 'confront', 'talk', 'sit'],
        check: { skill: 'insight', dc: 12, stakes: 'Hearing what he does not say' },
        success: {
          text: '"Orrin Vale," he says pleasantly. "A student of bells." He tells you nothing, but twice his eyes go to the cellar door, and there is grave dirt under his neat fingernails. When you stand, so does he, and he is out of the back door before the chair stops rocking.',
          to: 'cellar',
          flag: 'vale',
          journal: [
            note(
              'person',
              'Orrin Vale',
              'A “scholar” in a grey coat with grave dirt under his nails. Fled through the Heron’s cellar.',
            ),
          ],
        },
        failure: {
          text: '"Orrin Vale. A student of bells," he says, and buys you a drink. It is only when you reach the bottom of the cup that the room begins to tilt. By the time your head clears, his chair is empty and the cellar door stands open.',
          to: 'cellar',
          effects: [fx('damage', '1d4')],
          journal: [
            note(
              'person',
              'Orrin Vale',
              'A “scholar” in a grey coat. He drugged your drink and left by the cellar.',
            ),
          ],
        },
      },
      {
        label: 'Get the fisherman talking',
        words: ['fisherman', 'fisher', 'drink', 'cup', 'crowd', 'locals'],
        check: { skill: 'performance', dc: 11, stakes: 'Lifting the mood enough for truth' },
        success: {
          text: 'A song, a joke, a second round, and it comes out of him all at once. "It took my Tam. I saw him walk. Eyes open, not seeing. I held his arm and it was like holding back the tide." He wipes his face. "There is an old way in under the church. The Warden’s crypt. My grandfather said the bell was hung to keep something asleep."',
          to: 'church',
          flag: 'legend',
          effects: [fx('xp', 'small')],
          journal: [
            note(
              'clue',
              'What the bell is for',
              'It was hung to keep something asleep beneath the church, in the Warden’s crypt.',
            ),
          ],
        },
        failure: {
          text: 'He only shakes his head. But as you rise he says, to nobody, "Church. It is always the church."',
          to: 'church',
        },
      },
      {
        label: 'Slip down to look at the cellar',
        words: ['cellar', 'down', 'sneak', 'basement', 'stairs'],
        success: {
          text: 'Nobody stops you. The cellar steps are wet, and somebody has been this way in a hurry.',
          to: 'cellar',
        },
      },
    ],
  },

  cellar: {
    title: 'Under the Heron',
    scene: 'cavern',
    text: 'Behind the ale casks the wall has been opened. Beyond is a low natural tunnel, dripping, heading towards the church. Something in it chitters. Eyes catch your light, low to the ground, and then a great many more.',
    choices: [],
    fight: {
      monsters: ['giantRat', 'giantRat', 'giantRat'],
      map: 'cavern',
      victory: {
        text: 'The last of the rats goes still. They were starving, and they were running from something. In the nest you find a satchel stamped with a grey letter V: a healing draught, a few coins, and a page of sheet music with only one note on it, written over and over.',
        to: 'tunnel',
        flag: 'music',
        effects: [fx('item', null, { item: 'healingPotion' }), fx('gold', '12')],
        journal: [
          note(
            'clue',
            'A song of one note',
            'Vale carries music with a single note, repeated: the note of the Hollowmere bell.',
          ),
        ],
      },
      defeat: {
        text: 'You wake on the tavern floor with Maud tying the last bandage. "The fisherman went down after you with a boathook," she says. "First brave thing anyone here has done in a month." The rats are gone. The tunnel is still open.',
        to: 'tunnel',
        effects: [fx('heal', '2d6')],
      },
    },
  },

  tunnel: {
    title: 'The Low Road',
    scene: 'cavern',
    safeToRest: true,
    text: 'The tunnel climbs, and roots give way to worked stone. You come out through a broken wall behind the church altar. It is quiet enough here to rest a while, if you dare, before you go on.',
    choices: [
      {
        label: 'Step into the church',
        words: ['church', 'go', 'enter', 'on', 'altar', 'continue'],
        success: { text: 'You step out into candlelight that nobody lit.', to: 'church' },
      },
      {
        label: 'Study the carvings on the broken wall',
        words: ['carving', 'study', 'wall', 'read', 'examine'],
        check: { skill: 'history', dc: 12, stakes: 'Understanding a warning' },
        success: {
          text: 'It is a warning in the old tongue. "Here lies Sir Edrath, Warden of the March, who would not die. Ring true, and he sleeps. Ring false, and he calls his levy." The last line has been scraped at with a knife: "He may be released by name."',
          to: 'church',
          flag: 'name',
          effects: [fx('xp', 'small')],
          journal: [
            note(
              'clue',
              'The Warden’s name',
              'Sir Edrath would not die. A false bell wakes him to call his levy. He may be released by name.',
            ),
          ],
        },
        failure: {
          text: 'It is a warning, that much is plain, but the words are older than any you know.',
          to: 'church',
        },
      },
    ],
  },

  church: {
    title: 'The Empty Church',
    scene: 'temple',
    text: 'Someone has turned every pew to face the back wall. Far above, the bell hums, a sound you feel in your teeth more than hear. Beside the font a stair goes down to an iron-bound door carved with a sleeping knight. A side door hangs open on the graveyard, where the mist is moving against the wind.',
    choices: [
      {
        label: 'Climb the tower and look at the bell',
        words: ['climb', 'tower', 'bell', 'up', 'rope'],
        when: '!bell',
        check: { skill: 'athletics', dc: 12, stakes: 'The ladder is rotten' },
        success: {
          text: 'The old bronze has a second clapper wired inside it, a thing of yellow bone. That is what has been ringing. You cut it down, and the hum in your teeth stops. Something far below you gives one long, furious knock.',
          to: 'church',
          flag: 'bell',
          effects: [fx('trinket', null, { trinket: 'Bone clapper' }), fx('xp', 'medium')],
          journal: [
            note(
              'clue',
              'The bone clapper',
              'Someone wired a bone clapper into the bell to make it ring false. You cut it out.',
            ),
          ],
        },
        failure: {
          text: 'Halfway up, the ladder goes. You land hard among the turned pews. Up in the dark the bell sways once, as though amused.',
          to: 'church',
          effects: [fx('damage', '1d6')],
          flag: 'bell',
        },
      },
      {
        label: 'Unlock the door with the iron key',
        words: ['key', 'unlock', 'iron'],
        when: 'key',
        success: {
          text: 'The key turns as if it had been oiled yesterday. Cold air comes up to meet you.',
          to: 'crypt',
        },
      },
      {
        label: 'Force the crypt door',
        words: ['door', 'crypt', 'force', 'down', 'pick', 'lock', 'stairs', 'break'],
        when: '!key',
        check: { skill: 'sleightOfHand', dc: 13, stakes: 'Noise will carry below' },
        success: {
          text: 'The lock is old and proud and finally beaten. The door swings in without a sound.',
          to: 'crypt',
        },
        failure: {
          text: 'It opens, but with a shriek of iron that rolls away down the steps. Whatever is down there knows you are coming.',
          to: 'crypt',
          flag: 'loud',
        },
      },
      {
        label: 'Follow the mist into the graveyard',
        words: ['graveyard', 'mist', 'outside', 'follow', 'graves', 'side'],
        when: '!graveyard',
        success: {
          text: 'You go out among the stones. The mist closes behind you like a door.',
          to: 'graveyard',
          flag: 'graveyard',
        },
      },
    ],
  },

  graveyard: {
    title: 'Those Who Marched',
    scene: 'graveyard',
    text: 'They are standing in rows among the headstones. Four villagers, barefoot, asleep with their eyes open. And between them, older ranks: things in rusted mail with earth still falling from their shoulders. As one, the dead turn to face you.',
    choices: [],
    fight: {
      monsters: ['skeleton', 'zombie', 'skeleton'],
      map: 'graveyard',
      victory: {
        text: 'The last of them falls apart into what it was. The villagers sway, blink, and begin to shiver. One is a boy with a fisherman’s jaw. "It said my name," says Tam. "It said I was needed." In the turned earth beside him lies a blade the colour of the moon, still sharp.',
        to: 'rescued',
        flag: 'rescued',
        effects: [fx('item', null, { item: 'moonsilverBlade' }), fx('xp', 'medium')],
        journal: [
          note(
            'person',
            'Tam',
            'The fisherman’s son. You brought him and three others back from the ranks of the dead.',
            'done',
          ),
        ],
      },
      defeat: {
        text: 'You come to beneath the lychgate, cold to the bone. The dead have gone back to standing in their rows. They did not kill you. You have a terrible feeling that you were being recruited.',
        to: 'church',
        effects: [fx('heal', '2d6')],
      },
    },
  },

  rescued: {
    title: 'Lanterns in the Mist',
    scene: 'village',
    safeToRest: true,
    text: 'Hollowmere opens its doors. The fisherman holds his son and cannot speak. Maud brings bread, blankets, and the good brandy. For the first time in a month there is noise in the square. But the bell-tower is a black shape against the sky, and nobody looks at it for long.',
    choices: [
      {
        label: 'Ask the villagers to stand with you',
        words: ['villagers', 'help', 'rally', 'ask', 'stand', 'speech', 'fisherman'],
        check: { skill: 'persuasion', dc: 12, stakes: 'Turning fear into courage' },
        success: {
          text: 'You do not promise them they will be safe. You promise them they will be together. One by one they light their lanterns and follow you to the church door, and hold the mist back with nothing but light.',
          to: 'church',
          flag: 'lanterns',
          effects: [fx('item', null, { item: 'greaterHealingPotion' }), fx('xp', 'small')],
          journal: [
            note(
              'clue',
              'The lantern line',
              'The people of Hollowmere are holding the mist at the church door.',
            ),
          ],
        },
        failure: {
          text: 'They want to. You can see it. But not one of them will take the first step. Maud gives you what she has.',
          to: 'church',
          effects: [fx('item', null, { item: 'healingPotion' })],
        },
      },
      {
        label: 'Go back to the church before it rings again',
        words: ['church', 'back', 'crypt', 'go', 'finish'],
        success: { text: 'You leave the warmth behind you.', to: 'church' },
      },
    ],
  },

  crypt: {
    title: 'The Warden’s Crypt',
    scene: 'crypt',
    text: 'The stair ends in a long vault lined with stone knights. At the far end, before an open sarcophagus, stands Orrin Vale with his grey coat off and his sleeves rolled up. Father Aldous kneels beside him, bound, alive. "You are early," says Vale. "But he will be glad of you. He is always short of soldiers." Hooded figures step out from behind the pillars.',
    choices: [
      {
        label: 'Keep him talking while someone frees the priest',
        words: ['talk', 'distract', 'free', 'priest', 'aldous', 'stall', 'why'],
        check: { skill: 'deception', dc: 13, stakes: 'Aldous will be used as a shield' },
        success: {
          text: '"Why?" he repeats, and cannot help himself: he has waited years for someone to ask. By the time he has finished explaining what an army that never tires could do for the right master, the priest is loose and behind you, whispering a prayer that settles on your shoulders like a warm hand.',
          to: 'cult',
          flag: 'aldous',
          effects: [fx('heal', '2d8')],
          journal: [
            note('person', 'Father Aldous', 'The missing priest. Freed from the crypt.', 'done'),
          ],
        },
        failure: {
          text: 'Vale’s smile goes thin. "I have given that speech to better audiences." He gestures, and the hooded figures come on.',
          to: 'cult',
        },
      },
      {
        label: 'Attack at once',
        words: ['attack', 'fight', 'charge', 'strike', 'kill', 'shoot', 'cast'],
        success: { text: 'You give him no more words. Steel rings off the stone.', to: 'cult' },
      },
    ],
  },

  cult: {
    title: 'Vale’s Congregation',
    scene: 'crypt',
    text: 'The hooded figures draw sickles. Vale raises his hand, and the shadows on the wall raise theirs.',
    choices: [],
    fight: {
      monsters: ['cultFanatic', 'cultist', 'cultist'],
      map: 'crypt',
      victory: {
        text: 'Vale goes down against the sarcophagus, laughing wetly. "You think I was the one ringing it?" he says. "I only opened the door." Behind him, a gauntlet closes over the edge of the stone.',
        to: 'warden',
        effects: [fx('gold', '30'), fx('xp', 'medium')],
        journal: [
          note(
            'person',
            'Orrin Vale',
            'Dead by the tomb he opened. He served something older.',
            'done',
          ),
        ],
      },
      defeat: {
        text: 'You wake to Father Aldous dragging you behind a pillar by the collar. Vale has forgotten you. He is staring at the sarcophagus, no longer smiling, as a gauntlet closes over the edge of the stone. It takes him by the throat first.',
        to: 'warden',
        effects: [fx('heal', '4d6')],
        journal: [note('person', 'Orrin Vale', 'Killed by the thing he woke.', 'done')],
      },
    },
  },

  warden: {
    title: 'The Warden Wakes',
    scene: 'crypt',
    text: 'Sir Edrath, Warden of the March, climbs out of his grave in armour that was old before the village had a name. Pale fire burns where his eyes were. Overhead, the bell begins to swing. "THE LEVY IS CALLED," he says, in a voice like a door closing. "WHY DO YOU NOT KNEEL?"',
    choices: [
      {
        label: 'Call him by his name and release him',
        words: ['name', 'edrath', 'release', 'peace'],
        when: 'name',
        check: { skill: 'religion', dc: 12, stakes: 'He will either hear you or he will not' },
        success: {
          text: '"Edrath," you say. "The March is safe. You held it. You can stop." The fire gutters. For a moment there is only an old, tired man in heavy armour. "Is the light still burning?" he asks. You tell him: in every window. He nods, sets down his sword, and is dust before it reaches the floor.',
          to: 'peace',
          flag: 'mercy',
          effects: [fx('xp', 'large'), fx('xp', 'large')],
          journal: [
            note(
              'quest',
              'The bell that rings itself',
              'You released Sir Edrath by name, and he went willingly.',
              'done',
            ),
          ],
        },
        failure: {
          text: '"THAT MAN IS DEAD," says the Warden, and for an instant you think he is grieving. Then he lifts his sword.',
          to: 'battle',
        },
      },
      {
        label: 'Shatter the bone clapper in front of him',
        words: ['clapper', 'bone', 'shatter', 'smash', 'break'],
        when: 'bell',
        success: {
          text: 'You bring it down on the stone and it bursts. The bell falls silent mid-swing. The Warden staggers, and half the fire goes out of him. Half.',
          to: 'battle',
          effects: [fx('xp', 'small'), fx('heal', '2d6')],
        },
      },
      {
        label: 'Refuse to kneel, and fight',
        words: ['fight', 'attack', 'refuse', 'strike', 'stand', 'no', 'charge'],
        success: {
          text: 'You do not kneel. The Warden seems, if anything, to approve.',
          to: 'battle',
        },
      },
    ],
  },

  battle: {
    title: 'The Last Levy',
    scene: 'crypt',
    text: 'The stone knights along the walls let go of their swords, and the things buried behind them come out to answer the call.',
    choices: [],
    fight: {
      monsters: ['wight', 'skeleton', 'skeleton'],
      map: 'crypt',
      victory: {
        text: 'The Warden falls to one knee, and the fire in his helm burns low and almost gentle. "Relieved," he says. It takes you a moment to understand that he means it as a soldier does, at the end of a watch. Then the armour is empty.',
        to: 'peace',
        effects: [fx('item', null, { item: 'wardensHammer' }), fx('gold', '60'), fx('xp', 'large')],
        journal: [
          note(
            'quest',
            'The bell that rings itself',
            'You defeated Sir Edrath in his own crypt, and his watch is over.',
            'done',
          ),
        ],
      },
      defeat: {
        text: 'His sword is at your throat when the light comes down the stairs. Every lantern in Hollowmere, and Maud Heron in front with a boathook. "We are all still here," she tells him, shaking. "You did it. You kept us. Now let us go." The Warden looks at the lights for a long time. Then he lowers his sword, and the armour falls empty.',
        to: 'peace',
        effects: [fx('heal', '4d6'), fx('xp', 'medium')],
        journal: [
          note(
            'quest',
            'The bell that rings itself',
            'The people of Hollowmere came down with their lanterns and ended it themselves.',
            'done',
          ),
        ],
      },
    },
  },

  peace: {
    title: 'Morning in Hollowmere',
    scene: 'village',
    text: 'The mist lifts at dawn, and it turns out there was a view all along: water, reeds, and a long road shining away to the east. Father Aldous rings the bell himself, by hand, and it sounds like nothing but a bell.\n\nMaud fills your packs and will not hear about payment. As you leave, one by one, for the first time in living memory, the people of Hollowmere put out their lanterns.\n\nHere ends The Bell of Hollowmere. The road goes on.',
    choices: [],
    ending: true,
  },
};
