'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Settings } from '@/game/campaign/state';
import { api } from '@/lib/api';
import type { Snapshot } from '@/server/campaigns';
import { SceneArt } from '../scene-art';
import { sceneAccent } from '../scene-page';
import { SettingsForm } from '../settings-form';
import { Dialog, ErrorNote, useAction } from '../ui';
import { Battle, mapName } from './battle';
import { HeroCreator } from './hero-creator';
import { Invite, Lobby } from './lobby';
import { HeroPanel, JournalPanel, TablePanel } from './panels';
import { Story } from './story';
import { useCampaign, type Send } from './use-campaign';

const TABS = [
  { id: 'story', name: 'Story' },
  { id: 'hero', name: 'Hero' },
  { id: 'journal', name: 'Journal' },
  { id: 'table', name: 'Table' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function Game({
  initial,
  keyHint: savedHint,
}: {
  initial: Snapshot;
  keyHint: string | null;
}) {
  const { snapshot, send, busy, error, setError, offline } = useCampaign(initial);
  const { view, you } = snapshot;
  const [keyHint, setKeyHint] = useState(savedHint);
  const [tab, setTab] = useState<Tab>('story');
  const [dialog, setDialog] = useState<'hero' | 'settings' | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);

  const isHost = view.hostId === you;
  const mine = view.heroes[you];
  const inLobby = view.phase === 'lobby';
  const needsHero = !inLobby && (!mine || mine.status === 'dead');
  const art = view.scene?.art ?? 'village';
  const rail: Tab = tab === 'story' ? 'journal' : tab;
  const shown = sheet ? view.heroes[sheet] : undefined;
  const title =
    view.phase === 'combat' && view.combat ? mapName(view.combat.mapId) : view.scene?.title;

  return (
    <div
      style={sceneAccent(art)}
      className={`relative isolate flex flex-col ${inLobby ? 'min-h-dvh' : 'h-dvh overflow-hidden'}`}
    >
      <div className="fixed inset-0 -z-10">
        <SceneArt key={art} scene={art} className="size-full animate-arrive" />
        <div
          className={`absolute inset-0 ${view.phase === 'combat' ? 'bg-ink/80' : 'bg-linear-to-b from-ink/20 via-ink/60 to-ink/90 lg:bg-linear-to-r lg:from-ink/85 lg:via-ink/60 lg:to-ink/10'}`}
        />
      </div>

      <header className="flex items-center gap-4 px-4 py-2.5 lg:px-6">
        <Link href="/" className="font-title text-xl" aria-label="Lanternfall, back to campaigns">
          Lanternfall
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg text-accent lg:text-xl">
          {inLobby ? '' : title}
        </h1>
        {offline && (
          <p role="status" className="text-bad">
            Reconnecting...
          </p>
        )}
        <button className="btn btn-quiet btn-small text-bone" onClick={() => setDialog('settings')}>
          {isHost ? 'Settings' : 'Invite'}
        </button>
      </header>

      {error && dialog === null && (
        <div className="fixed inset-x-4 top-16 z-20 mx-auto flex max-w-lg animate-arrive items-center gap-3 rounded-md border border-bad/60 bg-[#33191a] p-3 shadow-xl">
          <p role="alert" className="flex-1">
            {error}
          </p>
          <button className="btn btn-small" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {inLobby && (
        <Lobby
          snapshot={snapshot}
          send={send}
          busy={busy}
          keyMissing={isHost && view.settings.dm === 'claude' && !keyHint}
          onCreateHero={() => setDialog('hero')}
          onSettings={() => setDialog('settings')}
        />
      )}

      {!inLobby && needsHero && (
        <div className="mx-4 mb-2 flex flex-wrap items-center gap-3 rounded-md border border-line bg-panel/90 p-3 lg:mx-6">
          <p className="flex-1">
            {mine
              ? `${mine.name} has fallen. The story goes on, and a new hero can join it.`
              : 'The story is under way. Create a hero to join in.'}
          </p>
          <button
            className="btn btn-primary btn-small"
            disabled={view.phase !== 'exploration'}
            onClick={() => setDialog('hero')}
          >
            {view.phase === 'exploration' ? 'Create a hero' : 'Join after this scene'}
          </button>
        </div>
      )}

      {view.phase === 'combat' && view.combat && (
        <Battle key={view.combat.mapId} snapshot={snapshot} send={send} busy={busy} />
      )}

      {!inLobby && view.phase !== 'combat' && (
        <main className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_380px]">
          <section
            aria-label="Story"
            className={`min-h-0 flex-1 flex-col ${tab === 'story' ? 'flex' : 'hidden lg:flex'}`}
          >
            <Story snapshot={snapshot} send={send} busy={busy} onHero={setSheet} />
          </section>
          <aside
            className={`min-h-0 flex-1 flex-col bg-ink/70 backdrop-blur-md lg:border-l lg:border-line ${tab === 'story' ? 'hidden lg:flex' : 'flex'}`}
          >
            <nav aria-label="Side panel" className="hidden border-b border-line lg:flex">
              {TABS.filter((t) => t.id !== 'story').map((t) => (
                <TabButton key={t.id} on={rail === t.id} onClick={() => setTab(t.id)}>
                  {t.name}
                </TabButton>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {rail === 'hero' &&
                (mine ? (
                  <HeroPanel hero={mine} snapshot={snapshot} send={send} busy={busy} />
                ) : (
                  <p className="text-dim">You have no hero yet.</p>
                ))}
              {rail === 'journal' && <JournalPanel view={view} />}
              {rail === 'table' && <TablePanel view={view} send={send} busy={busy} />}
            </div>
          </aside>
          <nav
            aria-label="Sections"
            className="flex border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] lg:hidden"
          >
            {TABS.map((t) => (
              <TabButton key={t.id} on={tab === t.id} onClick={() => setTab(t.id)}>
                {t.name}
              </TabButton>
            ))}
          </nav>
        </main>
      )}

      {shown && (
        <Dialog title={shown.name} onClose={() => setSheet(null)}>
          <HeroPanel hero={shown} snapshot={snapshot} send={send} busy={busy} />
        </Dialog>
      )}
      {dialog === 'hero' && (
        <HeroCreator
          busy={busy}
          error={error}
          onClose={() => {
            setDialog(null);
            setError(null);
          }}
          onCreate={(draft) =>
            void send({ type: 'createHero', draft }).then((ok) => ok && setDialog(null))
          }
        />
      )}
      {dialog === 'settings' && (
        <Manage
          snapshot={snapshot}
          send={send}
          busy={busy}
          error={error}
          keyHint={keyHint}
          onKeyChange={setKeyHint}
          onClose={() => {
            setDialog(null);
            setError(null);
          }}
        />
      )}
    </div>
  );
}

function TabButton({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-current={on || undefined}
      onClick={onClick}
      className={`min-h-12 flex-1 border-t-2 font-bold lg:border-t-0 lg:border-b-2 ${on ? 'border-accent text-accent' : 'border-transparent text-dim hover:text-bone'}`}
    >
      {children}
    </button>
  );
}

/** Invite details for everyone; settings, session controls and deletion for the host. */
function Manage({
  snapshot: { id, code, view, you, spentMicros },
  send,
  busy,
  error,
  keyHint,
  onKeyChange,
  onClose,
}: {
  snapshot: Snapshot;
  send: Send;
  busy: boolean;
  error: string | null;
  keyHint: string | null;
  onKeyChange: (hint: string | null) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState<Settings>(view.settings);
  const [deleting, setDeleting] = useState(false);
  const removal = useAction();
  const isHost = view.hostId === you;
  const exploring = view.phase === 'exploration';
  const finish = (ok: boolean) => ok && onClose();

  return (
    <Dialog title={isHost ? 'Campaign settings' : 'Invite'} onClose={onClose}>
      <div className="space-y-8">
        <div className="-mt-4">
          <Invite code={code} />
        </div>
        {exploring && (
          <section>
            <h3 className="mb-2 text-xl">Who is playing</h3>
            <ul>
              {view.members
                .filter((m) => view.heroes[m.id]?.status === 'alive' && (isHost || m.id === you))
                .map((m) => {
                  const here = view.present.includes(m.id);
                  return (
                    <li key={m.id} className="flex items-center gap-3 py-1">
                      <span className="flex-1">{view.heroes[m.id]!.name}</span>
                      <button
                        className="btn btn-small"
                        disabled={busy}
                        onClick={() =>
                          void send({ type: 'setPresence', userId: m.id, present: !here })
                        }
                      >
                        {here ? 'Step away' : 'Rejoin'}
                      </button>
                    </li>
                  );
                })}
            </ul>
            {isHost && (
              <button
                className="btn mt-3"
                disabled={busy}
                onClick={() => void send({ type: 'endSession' }).then(finish)}
              >
                End this session
              </button>
            )}
          </section>
        )}
        {isHost && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void send({ type: 'updateSettings', settings }).then(finish);
            }}
          >
            {spentMicros !== null && (
              <p>
                This campaign has used about{' '}
                <strong>${(spentMicros / 1_000_000).toFixed(2)}</strong> of Claude this month.
              </p>
            )}
            <SettingsForm
              value={settings}
              onChange={setSettings}
              keyHint={keyHint}
              onKeyChange={onKeyChange}
              started={view.session.number > 0}
            />
            <button className="btn btn-primary" disabled={busy || !settings.name.trim()}>
              Save settings
            </button>
          </form>
        )}
        <ErrorNote>{error ?? removal.error}</ErrorNote>
        {isHost && (
          <section className="border-t border-line pt-5">
            {deleting ? (
              <div className="space-y-3">
                <p>
                  This deletes <strong>{view.settings.name}</strong> for everyone, for good.
                </p>
                <div className="flex gap-2">
                  <button className="btn" onClick={() => setDeleting(false)}>
                    Keep it
                  </button>
                  <button
                    className="btn border-bad text-bad"
                    disabled={removal.busy}
                    onClick={() =>
                      void removal.run(async () => {
                        await api(`campaigns/${id}`, 'DELETE');
                        router.push('/');
                      })
                    }
                  >
                    Delete campaign
                  </button>
                </div>
              </div>
            ) : (
              <button className="btn btn-quiet" onClick={() => setDeleting(true)}>
                Delete campaign...
              </button>
            )}
          </section>
        )}
      </div>
    </Dialog>
  );
}
