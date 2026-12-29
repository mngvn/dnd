'use client';

import { useState } from 'react';
import { CLASSES } from '@/game/content/classes';
import { SPECIES } from '@/game/content/origins';
import { maxHp } from '@/game/hero';
import type { Snapshot } from '@/server/campaigns';
import { Portrait } from './emblem';
import type { Send } from './use-campaign';

export function Lobby({
  snapshot,
  send,
  busy,
  keyMissing,
  onCreateHero,
  onSettings,
}: {
  snapshot: Snapshot;
  send: Send;
  busy: boolean;
  keyMissing: boolean;
  onCreateHero: () => void;
  onSettings: () => void;
}) {
  const { view, you, code } = snapshot;
  const isHost = view.hostId === you;
  const mine = view.heroes[you];
  const begun = view.session.number > 0;
  const ready = view.present.filter((id) => view.heroes[id]?.status === 'alive');

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-14">
      <div>
        <h1 className="text-[clamp(2.3rem,5.5vw,4rem)]">{view.settings.name}</h1>
        {view.recap ? (
          <>
            <h2 className="mt-5 mb-1 text-xl text-accent">Previously</h2>
            <p className="max-w-[60ch] font-story text-lg leading-relaxed whitespace-pre-line">
              {view.recap}
            </p>
          </>
        ) : (
          <p className="mt-4 max-w-[52ch] font-story text-xl leading-relaxed">
            Everyone picks a hero, then the host begins. Once you are playing, each player says what
            their hero does and the Dungeon Master weaves it all together.
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {(!mine || mine.status === 'dead') && (
            <button className="btn btn-primary" onClick={onCreateHero}>
              {mine ? 'Create a new hero' : 'Create your hero'}
            </button>
          )}
          {isHost && mine?.status === 'alive' && !keyMissing && (
            <button
              className="btn btn-primary"
              disabled={busy || ready.length === 0}
              onClick={() => void send({ type: 'beginSession' })}
            >
              {begun ? `Begin session ${view.session.number + 1}` : 'Begin the story'}
            </button>
          )}
          {isHost && mine?.status === 'alive' && keyMissing && (
            <button className="btn btn-primary" onClick={onSettings}>
              Add your Claude API key
            </button>
          )}
          {!isHost && mine?.status === 'alive' && (
            <p className="font-story text-lg">You are ready. Waiting for the host to begin.</p>
          )}
        </div>
        {isHost && keyMissing && (
          <p className="mt-3 max-w-prose text-dim">
            The AI Dungeon Master runs on your own key. It has to be added before the story starts.
          </p>
        )}
      </div>

      <div className="panel p-5">
        <h2 className="mb-3 text-2xl">At the table</h2>
        <ul className="divide-y divide-line">
          {view.members.map((m) => {
            const hero = view.heroes[m.id];
            const present = view.present.includes(m.id);
            return (
              <li key={m.id} className="flex items-center gap-3 py-3">
                {hero ? (
                  <Portrait classId={hero.classId} hp={hero.hp} max={maxHp(hero)} />
                ) : (
                  <span className="size-12 shrink-0 rounded-full border-2 border-dashed border-white/25" />
                )}
                <p className={`flex-1 leading-snug ${present ? '' : 'opacity-60'}`}>
                  <strong>{hero ? hero.name : m.name}</strong>
                  <span className="block text-dim">
                    {hero
                      ? `${hero.status === 'dead' ? 'Fallen level' : 'Level'} ${hero.level} ${SPECIES[hero.species].name} ${CLASSES[hero.classId].name}, played by ${m.name}`
                      : 'Choosing a hero'}
                  </span>
                </p>
                {(isHost || m.id === you) && view.members.length > 1 && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5 accent-(--color-accent)"
                      checked={present}
                      disabled={busy}
                      onChange={(e) =>
                        void send({ type: 'setPresence', userId: m.id, present: e.target.checked })
                      }
                    />
                    Playing
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        <Invite code={code} />
      </div>
    </main>
  );
}

export function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
      <p>
        Invite code <strong className="ml-1 text-xl tracking-[0.18em]">{code}</strong>
      </p>
      <button
        type="button"
        className="btn btn-small"
        onClick={() =>
          void navigator.clipboard
            .writeText(`${window.location.origin}/join/${code}`)
            .then(() => setCopied(true))
        }
      >
        {copied ? 'Link copied' : 'Copy invite link'}
      </button>
    </div>
  );
}
