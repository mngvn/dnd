'use client';

import { useEffect, useRef, useState } from 'react';
import { JOB_TIMEOUT_MS } from '@/game/campaign/reducer';
import type { CampaignView, LogEntry } from '@/game/campaign/state';
import { maxHp } from '@/game/hero';
import type { Snapshot } from '@/server/campaigns';
import { D20, Portrait } from './emblem';
import type { Send } from './use-campaign';

const STORY_KINDS: LogEntry['kind'][] = ['narration', 'action', 'check', 'system'];

/** The shared tale: what everyone tried, how the dice fell, and what the world did about it. */
export function Story({
  snapshot,
  send,
  busy,
  onHero,
}: {
  snapshot: Snapshot;
  send: Send;
  busy: boolean;
  onHero: (id: string) => void;
}) {
  const { view } = snapshot;
  const entries = view.log.filter((e) => STORY_KINDS.includes(e.kind));
  const latest = entries.findLast((e) => e.kind === 'narration')?.id ?? 0;
  const waiting = view.phase === 'resolving';

  // Bring the start of each new passage into view, rather than its end.
  const latestRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    latestRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [latest]);
  useEffect(() => {
    if (waiting) endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [waiting]);

  const passages = groupByNarration(entries);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto mask-t-from-97% px-5 lg:px-10">
        <div className="mx-auto max-w-[62ch] space-y-8 py-6">
          {passages.map((group) => {
            const isLatest = group.some((e) => e.id === latest);
            return (
              <section
                key={group[0]!.id}
                ref={isLatest ? latestRef : undefined}
                aria-live={isLatest ? 'polite' : undefined}
                className={`scroll-mt-4 space-y-4 ${isLatest ? 'animate-arrive' : 'opacity-75'}`}
              >
                {group.map((entry) => (
                  <Entry
                    key={entry.id}
                    entry={entry}
                    check={
                      isLatest && entry.kind === 'check'
                        ? view.scene?.checks.find((c) => c.hero === entry.author)
                        : undefined
                    }
                  />
                ))}
              </section>
            );
          })}
          {waiting && <Waiting key={view.job?.id} view={view} send={send} busy={busy} />}
          <div ref={endRef} />
        </div>
      </div>
      {view.phase === 'exploration' && (
        <Composer snapshot={snapshot} send={send} busy={busy} onHero={onHero} />
      )}
      {view.phase === 'finished' && (
        <p className="border-t border-line bg-ink/70 p-5 text-center font-title text-2xl">
          The end. Your heroes’ story is told.
        </p>
      )}
    </div>
  );
}

/** One passage is what the party tried, then the narration, then its consequences. */
function groupByNarration(entries: LogEntry[]): LogEntry[][] {
  const groups: LogEntry[][] = [];
  let told = true;
  for (const entry of entries) {
    const opens = entry.kind === 'action' || entry.kind === 'check' || entry.kind === 'narration';
    if (told && opens) {
      groups.push([]);
      told = false;
    }
    if (groups.length === 0) groups.push([]);
    groups.at(-1)!.push(entry);
    if (entry.kind === 'narration') told = true;
  }
  return groups;
}

/** Proper quotation marks, whichever kind the storyteller typed. */
const curly = (text: string): string =>
  text
    .replace(/(^|[\s(\u2014])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(“])'/g, '$1‘')
    .replace(/'/g, '’');

function Entry({
  entry,
  check,
}: {
  entry: LogEntry;
  check?: NonNullable<CampaignView['scene']>['checks'][number];
}) {
  switch (entry.kind) {
    case 'narration':
      return (
        <div className="space-y-4 font-story text-[1.22rem] leading-[1.62]">
          {curly(entry.text)
            .split(/\n+/)
            .map((p, i) => (
              <p key={i}>{p}</p>
            ))}
        </div>
      );
    case 'action':
      return (
        <p className="leading-snug">
          <strong className="text-accent">{entry.author}</strong> {entry.text}
        </p>
      );
    case 'check':
      return check ? (
        <div className="flex items-center gap-4">
          <D20 value={check.d20} success={check.success} />
          <p className="leading-snug">
            <strong>
              {check.hero}: {check.label}, {check.success ? 'success' : 'failure'}
            </strong>
            <span className="block text-dim">
              Rolled {check.d20} {check.bonus < 0 ? '−' : '+'} {Math.abs(check.bonus)} ={' '}
              {check.total}, needed {check.dc}
              {check.rolls.length > 1 && ` (dice: ${check.rolls.join(' and ')})`}
            </span>
          </p>
        </div>
      ) : (
        <p className={`leading-snug ${entry.success ? 'text-good' : 'text-bad'}`}>
          {entry.author}, {entry.text}
        </p>
      );
    default:
      return <p className="text-dim">{entry.text}</p>;
  }
}

const WAITING_TEXT: Record<string, string> = {
  opening: 'The Dungeon Master is setting the scene',
  round: 'The Dungeon Master weighs what you did',
  aftermath: 'The dust settles',
  recap: 'The Dungeon Master is writing up tonight’s session',
};

function Waiting({ view, send, busy }: { view: CampaignView; send: Send; busy: boolean }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), JOB_TIMEOUT_MS + 2_000);
    return () => clearTimeout(timer);
  }, []);

  const actions = Object.entries(view.actions);
  return (
    <div className="space-y-4">
      {actions.map(([id, text]) => (
        <p key={id} className="leading-snug">
          <strong className="text-accent">{view.heroes[id]?.name}</strong> {text}
        </p>
      ))}
      {view.dmError || late ? (
        <div role="alert" className="space-y-3 rounded-lg border border-bad/50 bg-ink/70 p-4">
          <p>
            {view.dmError ??
              'The Dungeon Master is taking far too long. Nothing has been lost, so you can ask again.'}
          </p>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              setLate(false);
              void send({ type: 'retryDm' });
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <p role="status" className="animate-flicker font-title text-xl text-accent italic">
          {WAITING_TEXT[view.job?.kind ?? 'round']}...
        </p>
      )}
    </div>
  );
}

function Composer({
  snapshot: { view, you },
  send,
  busy,
  onHero,
}: {
  snapshot: Snapshot;
  send: Send;
  busy: boolean;
  onHero: (id: string) => void;
}) {
  const [text, setText] = useState('');
  const party = view.present.filter((id) => view.heroes[id]?.status === 'alive');
  const chosen = view.actions[you];
  const playing = party.includes(you);
  const waitingFor = party.filter((id) => !view.actions[id]);
  const isHost = view.hostId === you;

  const submit = async () => {
    if (await send({ type: 'act', text })) setText('');
  };

  return (
    <div className="border-t border-line bg-ink/75 px-5 py-3 backdrop-blur-md lg:px-10">
      <div className="mx-auto max-w-[62ch] space-y-3">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {party.map((id) => {
            const hero = view.heroes[id]!;
            const acted = Boolean(view.actions[id]);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onHero(id)}
                  className="flex min-h-11 items-center gap-2 text-left leading-tight"
                >
                  <Portrait classId={hero.classId} hp={hero.hp} max={maxHp(hero)} size={36} />
                  <span>
                    <span className="block font-bold">{hero.name.split(' ')[0]}</span>
                    <span className={acted ? 'text-good' : 'text-dim'}>
                      {acted ? 'Ready' : 'Deciding'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {!playing ? (
          <div className="flex flex-wrap items-center gap-3 pb-1">
            <p>Your hero has stepped away from the party.</p>
            <button
              className="btn"
              disabled={busy}
              onClick={() => void send({ type: 'setPresence', userId: you, present: true })}
            >
              Rejoin the party
            </button>
          </div>
        ) : chosen ? (
          <div className="flex flex-wrap items-center gap-3 pb-1">
            <p className="min-w-0 flex-1 basis-60">
              <span className="text-dim">You will:</span> {chosen}
            </p>
            <button
              className="btn btn-small"
              disabled={busy}
              onClick={() => {
                setText(chosen);
                void send({ type: 'withdrawAction' });
              }}
            >
              Change
            </button>
            {isHost && waitingFor.length > 0 && (
              <button
                className="btn btn-small"
                disabled={busy}
                onClick={() => void send({ type: 'resolveNow' })}
              >
                Go without the others
              </button>
            )}
          </div>
        ) : (
          <>
            {view.scene && view.scene.suggestions.length > 0 && (
              <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
                {view.scene.suggestions.map((s) => (
                  <li key={s} className="shrink-0 lg:shrink">
                    <button
                      type="button"
                      className="choice max-w-72 px-3 py-2 leading-snug lg:max-w-none"
                      disabled={busy}
                      onClick={() => setText(s)}
                      aria-pressed={text === s}
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim() && !busy) void submit();
              }}
            >
              <textarea
                className="field field-sizing-content max-h-40 min-h-12 resize-none font-story text-lg"
                rows={1}
                maxLength={500}
                aria-label="What do you do?"
                placeholder={
                  view.settings.dm === 'claude'
                    ? 'What do you do? Try anything...'
                    : 'What do you do?'
                }
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (text.trim() && !busy) void submit();
                  }
                }}
              />
              <button className="btn btn-primary min-h-12" disabled={busy || !text.trim()}>
                Act
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
