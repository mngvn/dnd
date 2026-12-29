import 'server-only';
import { lt, sql } from 'drizzle-orm';
import { db } from './db/client';
import { rateLimits } from './db/schema';
import { AppError } from './errors';

const WINDOW_MS = 60_000;

/** Fixed-window limit kept in Postgres, because serverless instances share no memory. */
export async function rateLimit(key: string, perMinute: number, now = Date.now()): Promise<void> {
  const window = Math.floor(now / WINDOW_MS);
  const database = await db();
  const [row] = await database
    .insert(rateLimits)
    .values({ key, window, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.window],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  if (row?.count === 1) await database.delete(rateLimits).where(lt(rateLimits.window, window - 5));
  if ((row?.count ?? 0) > perMinute) throw new AppError(429, 'Slow down a moment, then try again.');
}
