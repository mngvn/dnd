'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { ErrorNote, Field, useAction } from './ui';

/** Save or remove the player's own Claude API key. The full key is never shown again. */
export function KeyForm({
  hint,
  onChange,
}: {
  hint: string | null;
  onChange: (hint: string | null) => void;
}) {
  const [key, setKey] = useState('');
  const { busy, error, run } = useAction();

  if (hint) {
    return (
      <div className="space-y-2">
        <p>
          Your Claude API key ending in <strong className="font-mono">{hint}</strong> is saved.
        </p>
        <button
          type="button"
          className="btn btn-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('key', 'DELETE');
              onChange(null);
            })
          }
        >
          Remove key
        </button>
        <ErrorNote>{error}</ErrorNote>
      </div>
    );
  }

  const save = () =>
    run(async () => {
      const saved = await api<{ hint: string }>('key', 'PUT', { key });
      setKey('');
      onChange(saved.hint);
    });

  return (
    <div className="space-y-3">
      <Field
        label="Claude API key"
        hint={
          <>
            Create one at{' '}
            <a
              className="link text-bone"
              href="https://platform.claude.com/settings/keys"
              target="_blank"
              rel="noreferrer"
            >
              platform.claude.com
            </a>{' '}
            and set a spending limit there. It is encrypted before it is stored, is used only for
            campaigns you host, and Anthropic bills you directly. A Claude Pro or Max subscription
            does not include API use.
          </>
        }
      >
        <input
          className="field font-mono"
          type="password"
          autoComplete="off"
          placeholder="sk-ant-..."
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            void save();
          }}
        />
      </Field>
      <button
        type="button"
        className="btn"
        disabled={busy || !key.trim()}
        onClick={() => void save()}
      >
        {busy ? 'Checking the key...' : 'Save key'}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
