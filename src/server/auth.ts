import 'server-only';
import { randomUUID } from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { sign, unsign } from './crypto';
import { db } from './db/client';
import { users } from './db/schema';
import { env } from './env';
import { AppError } from './errors';

export interface User {
  id: string;
  name: string;
  /** Guests live only in this browser until they link an email or social account. */
  guest: boolean;
}

const LOCAL_COOKIE = 'guest';

export async function supabase() {
  const e = env();
  const jar = await cookies();
  return createServerClient(e.NEXT_PUBLIC_SUPABASE_URL!, e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}

async function identity(): Promise<{ id: string; guest: boolean; name?: string } | null> {
  // Read first: it tells Next.js to render on request, never at build time without settings.
  const jar = await cookies();
  if (env().mode === 'local') {
    const cookie = jar.get(LOCAL_COOKIE)?.value;
    const id = cookie ? unsign(cookie) : null;
    return id ? { id, guest: true } : null;
  }
  const { data } = await (await supabase()).auth.getClaims();
  if (!data) return null;
  const { claims } = data;
  const full: unknown = claims.user_metadata?.full_name;
  return {
    id: claims.sub,
    guest: claims.is_anonymous ?? false,
    name: typeof full === 'string' ? full : undefined,
  };
}

export async function getUser(): Promise<User | null> {
  const who = await identity();
  if (!who) return null;
  const database = await db();
  const [row] = await database.select().from(users).where(eq(users.id, who.id));
  if (row) return { id: row.id, name: row.name, guest: who.guest };
  // Signed in with a social account for the first time.
  if (who.guest) return null;
  const name = who.name?.trim().slice(0, 24) || 'Adventurer';
  await database.insert(users).values({ id: who.id, name }).onConflictDoNothing();
  return { id: who.id, name, guest: false };
}

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) throw new AppError(401, 'Choose a name first.');
  return user;
}

/** Start playing as a guest, or rename yourself if you already are someone. */
export async function enter(name: string): Promise<User> {
  const database = await db();
  let who = await identity();
  if (!who) {
    if (env().mode === 'local') {
      const id = randomUUID();
      (await cookies()).set(LOCAL_COOKIE, sign(id), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      });
      who = { id, guest: true };
    } else {
      const { data, error } = await (await supabase()).auth.signInAnonymously();
      if (error || !data.user)
        throw new AppError(503, 'Could not start a guest session. Please try again.');
      who = { id: data.user.id, guest: true };
    }
  }
  await database
    .insert(users)
    .values({ id: who.id, name })
    .onConflictDoUpdate({ target: users.id, set: { name } });
  return { id: who.id, name, guest: who.guest };
}

export async function leave(): Promise<void> {
  if (env().mode === 'local') (await cookies()).delete(LOCAL_COOKIE);
  else await (await supabase()).auth.signOut();
}
