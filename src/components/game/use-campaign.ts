'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command } from '@/game/campaign/reducer';
import { api, messageOf } from '@/lib/api';
import { browserSupabase } from '@/lib/supabase-browser';
import type { Snapshot } from '@/server/campaigns';

const LOCAL_POLL_MS = 1_500;
const CLOUD_POLL_MS = 12_000;
/** While the DM is working, look more often in case the "changed" message is lost. */
const WAITING_POLL_MS = 3_000;

/**
 * The browser's copy of a campaign. The server owns the truth: this fetches a newer version
 * when told about one, polls slowly as a safety net, and never goes back to an older version.
 */
export function useCampaign(initial: Snapshot) {
  const [snapshot, setSnapshot] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = useRef(initial.version);
  const { id } = initial;

  const accept = useCallback((next: Snapshot) => {
    if (next.version < version.current) return;
    version.current = next.version;
    setSnapshot(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await api<Snapshot | { unchanged: true }>(
        `campaigns/${id}?since=${version.current}`,
      );
      if (!('unchanged' in next)) accept(next);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [id, accept]);

  const waiting = snapshot.view.phase === 'resolving';
  useEffect(() => {
    const live = browserSupabase();
    const channel = live
      ?.channel(`campaign:${id}`)
      .on('broadcast', { event: 'changed' }, () => void refresh())
      .subscribe();
    const every = live ? (waiting ? WAITING_POLL_MS : CLOUD_POLL_MS) : LOCAL_POLL_MS;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, every);
    const wake = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      if (channel) void live!.removeChannel(channel);
    };
  }, [id, refresh, waiting]);

  /** Send one command. Resolves to whether it worked; a failure is shown to the player. */
  const send = useCallback(
    async (command: Command): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        accept(await api<Snapshot>(`campaigns/${id}/commands`, 'POST', command));
        return true;
      } catch (e) {
        setError(messageOf(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [id, accept],
  );

  return { snapshot, send, busy, error, setError, offline };
}

export type Send = ReturnType<typeof useCampaign>['send'];
