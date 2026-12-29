'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ErrorNote, Field, useAction } from './ui';

export function EnterForm({ action, next }: { action: string; next?: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const { busy, error, run } = useAction();
  return (
    <form
      className="max-w-md space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api('session', 'POST', { name });
          if (next) router.push(next);
          router.refresh();
        });
      }}
    >
      <Field label="What should the others call you?">
        <input
          className="field"
          name="name"
          autoComplete="nickname"
          maxLength={24}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <button className="btn btn-primary w-full sm:w-auto" disabled={busy}>
        {action}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function JoinForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { id } = await api<{ id: string }>('campaigns/join', 'POST', { code });
          router.push(`/campaign/${id}`);
        });
      }}
    >
      <Field label="Have an invite code?">
        <span className="flex gap-2">
          <input
            className="field max-w-40 tracking-[0.2em] uppercase"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={12}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="btn" disabled={busy || !code.trim()}>
            Join
          </button>
        </span>
      </Field>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
