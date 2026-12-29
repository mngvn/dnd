'use client';

import { useState } from 'react';
import type { CampaignView, JournalEntry } from '@/game/campaign/state';
import { CLASSES } from '@/game/content/classes';
import { getItem, type ItemId } from '@/game/content/items';
import { BACKGROUNDS, SPECIES } from '@/game/content/origins';
import {
  armorClass,
  canEquip,
  heroSpells,
  maxHp,
  maxSlots,
  skillBonus,
  weaponStats,
  type Hero,
} from '@/game/hero';
import {
  ABILITIES,
  ABILITY_NAMES,
  abilityModifier,
  MAX_LEVEL,
  SKILLS,
  XP_FOR_LEVEL,
} from '@/game/rules';
import type { Snapshot } from '@/server/campaigns';
import { Portrait } from './emblem';
import type { Send } from './use-campaign';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);

// ------------------------------------------------------------------ hero sheet

export function HeroPanel({
  hero,
  snapshot: { view, you },
  send,
  busy,
}: {
  hero: Hero;
  snapshot: Snapshot;
  send: Send;
  busy: boolean;
}) {
  const cls = CLASSES[hero.classId];
  const mine = hero.userId === you;
  const next = hero.level < MAX_LEVEL ? XP_FOR_LEVEL[hero.level]! : null;
  const spells = heroSpells(hero);
  const slots = maxSlots(hero);
  const weapon = weaponStats(hero);
  const max = maxHp(hero);
  const resting = view.phase === 'exploration' && mine && hero.status === 'alive';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Portrait classId={hero.classId} hp={hero.hp} max={max} size={64} />
        <div className="leading-snug">
          <h3 className="text-2xl">{hero.name}</h3>
          <p>
            Level {hero.level} {SPECIES[hero.species].name} {cls.name}
          </p>
          <p className="text-dim">
            {next ? `${hero.xp} of ${next} XP to level ${hero.level + 1}` : `${hero.xp} XP`}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ['Hit points', `${hero.hp}/${max}`],
          ['Armor class', armorClass(hero)],
          ['Speed', `${SPECIES[hero.species].speed} tiles`],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse rounded-md bg-black/30 py-2">
            <dt className="text-dim">{label}</dt>
            <dd className="text-xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      {resting && (
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-small"
            disabled={busy || view.shortRests >= 2}
            onClick={() => void send({ type: 'shortRest' })}
          >
            Short rest ({2 - view.shortRests} left)
          </button>
          <button
            className="btn btn-small"
            disabled={busy || !view.scene?.safeToRest}
            onClick={() => void send({ type: 'longRest' })}
          >
            Sleep for the night
          </button>
          {!view.scene?.safeToRest && (
            <p className="w-full text-dim">It is not safe to sleep here.</p>
          )}
        </div>
      )}

      <section>
        <h4 className="mb-2 font-bold text-accent">Gear</h4>
        <p className="mb-2">
          {weapon.weapon.name}: {signed(weapon.toHit)} to hit, {weapon.weapon.damage}
          {weapon.damageBonus !== 0 && ` ${signed(weapon.damageBonus)}`} {weapon.weapon.type}
        </p>
        <Pack hero={hero} view={view} editable={mine} send={send} busy={busy} />
      </section>

      {spells.length > 0 && (
        <section>
          <h4 className="mb-2 font-bold text-accent">Spells</h4>
          <p className="mb-2 text-dim">
            {slots
              .map((m, i) => (m > 0 ? `Level ${i + 1}: ${hero.slots[i] ?? 0} of ${m} left` : null))
              .filter(Boolean)
              .join('. ')}
          </p>
          <ul className="space-y-1.5">
            {spells.map((s) => (
              <li key={s.id} className="leading-snug">
                <strong>{s.name}</strong>{' '}
                <span className="text-dim">
                  {s.level === 0 ? 'Cantrip' : `Level ${s.level}`}. {s.description}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h4 className="mb-2 font-bold text-accent">Abilities</h4>
        <dl className="grid grid-cols-3 gap-2">
          {ABILITIES.map((a) => (
            <div key={a} className="rounded-md bg-black/30 px-2.5 py-1.5">
              <dt className="text-dim">{ABILITY_NAMES[a]}</dt>
              <dd>
                <strong>{signed(abilityModifier(hero.scores[a]))}</strong>{' '}
                <span className="text-dim">({hero.scores[a]})</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 leading-relaxed">
          <span className="text-dim">Good at </span>
          {hero.skills.map((s) => `${SKILLS[s].name} ${signed(skillBonus(hero, s))}`).join(', ')}
        </p>
      </section>

      <section>
        <h4 className="mb-2 font-bold text-accent">Features</h4>
        <ul className="space-y-1.5">
          {[SPECIES[hero.species].trait, ...cls.features.filter((f) => f.level <= hero.level)].map(
            (f) => (
              <li key={f.name} className="leading-snug">
                <strong>{f.name}.</strong> <span className="text-dim">{f.description}</span>
              </li>
            ),
          )}
        </ul>
      </section>

      {hero.story && (
        <section>
          <h4 className="mb-1 font-bold text-accent">
            {BACKGROUNDS[hero.background].name} background
          </h4>
          <p className="font-story text-lg leading-relaxed">{hero.story}</p>
        </section>
      )}
    </div>
  );
}

function Pack({
  hero,
  view,
  editable,
  send,
  busy,
}: {
  hero: Hero;
  view: CampaignView;
  editable: boolean;
  send: Send;
  busy: boolean;
}) {
  const [giving, setGiving] = useState<ItemId | null>(null);
  const calm = editable && (view.phase === 'exploration' || view.phase === 'lobby');
  const others = Object.values(view.heroes).filter(
    (h) => h.userId !== hero.userId && h.status === 'alive',
  );
  const unique = [...new Set(hero.items)];
  return (
    <ul className="divide-y divide-line border-y border-line">
      {unique.map((id) => {
        const item = getItem(id)!;
        const count = hero.items.filter((i) => i === id).length;
        const worn =
          hero.weapon === id || hero.armor === id || (item.kind === 'shield' && hero.shield);
        const drink = item.kind === 'consumable' && item.heal;
        return (
          <li key={id} className="py-2">
            <div className="flex min-h-9 flex-wrap items-center gap-2">
              <span className="flex-1">
                {item.name}
                {count > 1 && ` (${count})`}
                {worn && <span className="text-accent"> in use</span>}
                {item.kind === 'armor' || item.kind === 'shield' ? (
                  <span className="text-dim">
                    {' '}
                    AC {item.kind === 'shield' ? '+' : ''}
                    {item.ac}
                  </span>
                ) : item.kind === 'weapon' ? (
                  <span className="text-dim"> {item.damage}</span>
                ) : null}
              </span>
              {calm && drink && view.phase === 'exploration' && (
                <button
                  className="btn btn-small"
                  disabled={busy || hero.hp >= maxHp(hero)}
                  onClick={() => void send({ type: 'drinkPotion', item: id, target: hero.userId })}
                >
                  Drink
                </button>
              )}
              {calm && canEquip(hero, id) && !(item.kind === 'weapon' && worn) && (
                <button
                  className="btn btn-small"
                  disabled={busy}
                  onClick={() => void send({ type: 'equip', item: id })}
                >
                  {worn ? 'Take off' : 'Use'}
                </button>
              )}
              {calm && others.length > 0 && !(worn && count === 1) && (
                <button
                  className="btn btn-quiet btn-small"
                  aria-expanded={giving === id}
                  onClick={() => setGiving(giving === id ? null : id)}
                >
                  Give
                </button>
              )}
            </div>
            {giving === id && (
              <div className="mt-2 flex flex-wrap gap-2">
                {others.map((h) => (
                  <button
                    key={h.userId}
                    className="btn btn-small"
                    disabled={busy}
                    onClick={() =>
                      void send({ type: 'giveItem', item: id, to: h.userId }).then(() =>
                        setGiving(null),
                      )
                    }
                  >
                    To {h.name}
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ------------------------------------------------------------------ journal

const SECTIONS: { kind: JournalEntry['kind']; title: string }[] = [
  { kind: 'quest', title: 'Quests' },
  { kind: 'clue', title: 'Clues' },
  { kind: 'person', title: 'People' },
  { kind: 'place', title: 'Places' },
];

export function JournalPanel({ view }: { view: CampaignView }) {
  const done = view.journal.filter((e) => e.kind === 'quest' && e.status !== 'active');
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-1 text-2xl">Party purse</h3>
        <p>
          {view.party.gold} gold
          {view.party.trinkets.length > 0 && `, ${view.party.trinkets.join(', ')}`}
        </p>
      </section>
      {view.journal.length === 0 && (
        <p className="text-dim">
          Quests, people, places and clues are written down here as you discover them.
        </p>
      )}
      {SECTIONS.map(({ kind, title }) => {
        const entries = view.journal
          .filter((e) => e.kind === kind && !done.includes(e))
          .sort((a, b) => b.round - a.round);
        if (entries.length === 0) return null;
        return (
          <section key={kind}>
            <h3 className="mb-2 text-2xl">{title}</h3>
            <ul className="space-y-3">
              {entries.map((e) => (
                <li key={e.id}>
                  <strong>{e.title}</strong>
                  <p className="font-story text-lg leading-snug">{e.body}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {done.length > 0 && (
        <details>
          <summary className="min-h-11 py-2 font-bold">Finished quests ({done.length})</summary>
          <ul className="space-y-3">
            {done.map((e) => (
              <li key={e.id}>
                <strong>{e.title}</strong>{' '}
                <span className={e.status === 'done' ? 'text-good' : 'text-bad'}>
                  {e.status === 'done' ? 'completed' : 'failed'}
                </span>
                <p className="leading-snug text-dim">{e.body}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ table talk and dice

const DICE = ['d20', 'd12', 'd10', 'd8', 'd6', 'd4'];

export function TablePanel({
  view,
  send,
  busy,
}: {
  view: CampaignView;
  send: Send;
  busy: boolean;
}) {
  const [text, setText] = useState('');
  const lines = view.log.filter((e) => e.kind === 'chat' || e.kind === 'roll');
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex min-h-24 flex-1 flex-col-reverse overflow-y-auto">
        <ul className="space-y-2" aria-live="polite">
          {lines.length === 0 && (
            <li className="text-dim">
              Talk among yourselves. The Dungeon Master does not read this.
            </li>
          )}
          {lines.map((e) => (
            <li key={e.id} className="leading-snug wrap-anywhere">
              <strong className={e.kind === 'roll' ? 'text-accent' : ''}>{e.author}</strong>{' '}
              {e.kind === 'roll' ? `rolled ${e.text}` : e.text}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Roll dice">
        {DICE.map((d) => (
          <button
            key={d}
            className="btn btn-small min-h-11 flex-1 px-0"
            disabled={busy}
            onClick={() => void send({ type: 'roll', notation: `1${d}` })}
          >
            {d}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          void send({ type: 'chat', text }).then((ok) => ok && setText(''));
        }}
      >
        <input
          className="field"
          aria-label="Message to the table"
          placeholder="Say something..."
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn" disabled={busy || !text.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
