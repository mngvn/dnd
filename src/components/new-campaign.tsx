'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { DEFAULT_SETTINGS, SettingsForm } from './settings-form';
import { ErrorNote, useAction } from './ui';

export function NewCampaign({ keyHint: savedHint }: { keyHint: string | null }) {
  const router = useRouter();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [keyHint, setKeyHint] = useState(savedHint);
  const { busy, error, run } = useAction();
  const needsKey = settings.dm === 'claude' && !keyHint;
  return (
    <form
      className="panel max-w-3xl space-y-7 p-5 sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { id } = await api<{ id: string }>('campaigns', 'POST', settings);
          router.push(`/campaign/${id}`);
        });
      }}
    >
      <SettingsForm
        value={settings}
        onChange={setSettings}
        keyHint={keyHint}
        onKeyChange={setKeyHint}
      />
      <div className="space-y-3">
        <button className="btn btn-primary" disabled={busy || !settings.name.trim()}>
          Create campaign
        </button>
        {needsKey && (
          <p className="text-dim">
            You can create it now and add the API key later, before the first session.
          </p>
        )}
        <ErrorNote>{error}</ErrorNote>
      </div>
    </form>
  );
}
