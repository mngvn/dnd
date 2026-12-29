'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { browserSupabase } from '@/lib/supabase-browser';
import { KeyForm } from './key-form';
import { ErrorNote, Field, useAction } from './ui';

const PROVIDERS = [
  { id: 'google', name: 'Google' },
  { id: 'discord', name: 'Discord' },
] as const;

/** Sign in, or attach a permanent login to a guest so that nothing is lost. */
export function SignIn({ guest, linkFailed }: { guest: boolean; linkFailed: boolean }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const client = browserSupabase();
  if (!client) return null;
  const redirectTo = () => `${window.location.origin}/auth/callback`;
  const check = (result: { error: { message: string } | null }) => {
    if (result.error) throw new Error(result.error.message);
  };

  return (
    <section className="space-y-4">
      <h2 className="text-2xl">{guest ? 'Keep your campaigns' : 'Sign in'}</h2>
      {guest && (
        <p className="max-w-prose text-dim">
          You are a guest, so your campaigns are tied to this browser. Add a login to reach them
          from anywhere.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {PROVIDERS.map((p) => (
          <button
            key={p.id}
            className="btn"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const options = { provider: p.id, options: { redirectTo: redirectTo() } };
                check(
                  guest
                    ? await client.auth.linkIdentity(options)
                    : await client.auth.signInWithOAuth(options),
                );
              })
            }
          >
            Continue with {p.name}
          </button>
        ))}
      </div>
      <form
        className="max-w-md space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            check(
              guest
                ? await client.auth.updateUser({ email }, { emailRedirectTo: redirectTo() })
                : await client.auth.signInWithOtp({
                    email,
                    options: { emailRedirectTo: redirectTo() },
                  }),
            );
            setSent(true);
          });
        }}
      >
        <Field label="Or use a link sent to your email">
          <input
            className="field"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <button className="btn" disabled={busy || !email}>
          Send link
        </button>
        {sent && <p role="status">Check your email, then open the link in this browser.</p>}
      </form>
      <ErrorNote>
        {error ??
          (linkFailed
            ? 'That login could not be used. If it already belongs to another account, sign out here first and then sign in with it.'
            : null)}
      </ErrorNote>
    </section>
  );
}

export function Profile({
  name: savedName,
  hint: savedHint,
}: {
  name: string;
  hint: string | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(savedName);
  const [hint, setHint] = useState(savedHint);
  const { busy, error, run } = useAction();
  return (
    <>
      <form
        className="max-w-md space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api('session', 'POST', { name });
            router.refresh();
          });
        }}
      >
        <Field label="Your name at the table">
          <input
            className="field"
            maxLength={24}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <button className="btn" disabled={busy || !name.trim() || name === savedName}>
          Save name
        </button>
        <ErrorNote>{error}</ErrorNote>
      </form>
      <section className="space-y-3">
        <h2 className="text-2xl">AI Dungeon Master</h2>
        <KeyForm hint={hint} onChange={setHint} />
      </section>
    </>
  );
}

export function SignOut({ guest }: { guest: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const { busy, run } = useAction();
  const leave = () =>
    void run(async () => {
      await api('session', 'DELETE');
      router.push('/');
      router.refresh();
    });
  if (!guest)
    return (
      <button className="btn" disabled={busy} onClick={leave}>
        Sign out
      </button>
    );
  if (!asking)
    return (
      <button className="btn" onClick={() => setAsking(true)}>
        Leave as guest
      </button>
    );
  return (
    <div className="space-y-3">
      <p className="max-w-prose">
        A guest cannot sign back in. You will lose access to every campaign you are part of.
      </p>
      <div className="flex gap-2">
        <button className="btn" onClick={() => setAsking(false)}>
          Stay
        </button>
        <button className="btn border-bad text-bad" disabled={busy} onClick={leave}>
          Leave and lose access
        </button>
      </div>
    </div>
  );
}
