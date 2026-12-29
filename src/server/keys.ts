import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { eq } from 'drizzle-orm';
import { decrypt, encrypt } from './crypto';
import { db } from './db/client';
import { apiKeys } from './db/schema';
import { AppError } from './errors';

export async function keyHint(userId: string): Promise<string | null> {
  const [row] = await (
    await db()
  )
    .select({ hint: apiKeys.hint })
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId));
  return row?.hint ?? null;
}

/** Check a key with Anthropic, using a free request, before keeping it. */
export async function verifyKey(key: string): Promise<void> {
  try {
    await new Anthropic({ apiKey: key, timeout: 10_000, maxRetries: 1 }).models.list({ limit: 1 });
  } catch (error) {
    if (
      error instanceof Anthropic.AuthenticationError ||
      error instanceof Anthropic.PermissionDeniedError
    ) {
      throw new AppError(
        422,
        'Anthropic did not accept that key. Check that you copied all of it.',
      );
    }
    throw new AppError(503, 'Could not reach Anthropic to check the key. Please try again.');
  }
}

export async function saveKey(userId: string, key: string): Promise<string> {
  const value = { ciphertext: encrypt(key, userId), hint: key.slice(-4) };
  await (
    await db()
  )
    .insert(apiKeys)
    .values({ userId, ...value })
    .onConflictDoUpdate({ target: apiKeys.userId, set: value });
  return value.hint;
}

export async function removeKey(userId: string): Promise<void> {
  await (await db()).delete(apiKeys).where(eq(apiKeys.userId, userId));
}

/** For server use only. The plain key must never be logged or sent to a browser. */
export async function readKey(userId: string): Promise<string | null> {
  const [row] = await (await db()).select().from(apiKeys).where(eq(apiKeys.userId, userId));
  return row ? decrypt(row.ciphertext, userId) : null;
}
