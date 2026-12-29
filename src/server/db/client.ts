import 'server-only';
import path from 'node:path';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { env } from '../env';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const store = globalThis as unknown as { appDb?: Promise<Db> };

/** One connection per server process, kept on globalThis so hot reloads do not open more. */
export function db(): Promise<Db> {
  store.appDb ??= connect().catch((error: unknown) => {
    store.appDb = undefined;
    throw error;
  });
  return store.appDb;
}

async function connect(): Promise<Db> {
  const { mode, DATABASE_URL, LOCAL_DATA_DIR } = env();
  if (DATABASE_URL) {
    const { default: postgres } = await import('postgres');
    const { drizzle } = await import('drizzle-orm/postgres-js');
    // Supabase's transaction pooler does not support prepared statements.
    return drizzle(postgres(DATABASE_URL, { prepare: false, max: 5 }), { schema });
  }
  if (mode !== 'local') throw new Error('DATABASE_URL is required');
  const { mkdir } = await import('node:fs/promises');
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const memory = LOCAL_DATA_DIR === 'memory';
  if (!memory) await mkdir(LOCAL_DATA_DIR, { recursive: true });
  const client = new PGlite(memory ? undefined : path.join(LOCAL_DATA_DIR, 'postgres'));
  const local = drizzle(client, { schema });
  await migrate(local, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  return local;
}
