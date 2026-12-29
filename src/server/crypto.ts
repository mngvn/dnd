import 'server-only';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { env } from './env';

let cached: Buffer | undefined;

function masterKey(): Buffer {
  if (cached) return cached;
  const { ENCRYPTION_KEY, mode, LOCAL_DATA_DIR } = env();
  if (ENCRYPTION_KEY) {
    const key = Buffer.from(ENCRYPTION_KEY, 'base64');
    if (key.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes, base64 encoded');
    return (cached = key);
  }
  if (mode !== 'local') throw new Error('ENCRYPTION_KEY is required');
  if (LOCAL_DATA_DIR === 'memory') return (cached = randomBytes(32));
  const file = path.join(LOCAL_DATA_DIR, 'encryption.key');
  if (!existsSync(file)) {
    mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600 });
  }
  return (cached = Buffer.from(readFileSync(file, 'utf8'), 'base64'));
}

/** Separate keys for separate jobs, all derived from the one secret. */
const derive = (purpose: string): Buffer =>
  createHmac('sha256', masterKey()).update(purpose).digest();

/**
 * AES-256-GCM. `context` (the owner's id) is authenticated along with the text, so a
 * ciphertext copied to another user's row will not decrypt.
 */
export function encrypt(plain: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derive('secrets-v1'), iv).setAAD(
    Buffer.from(context),
  );
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), body]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function decrypt(sealed: string, context: string): string {
  const [version, iv, tag, body] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || body === undefined) throw new Error('Unreadable secret');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    derive('secrets-v1'),
    Buffer.from(iv, 'base64url'),
  )
    .setAAD(Buffer.from(context))
    .setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(body, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function sign(value: string): string {
  return `${value}.${createHmac('sha256', derive('session-v1')).update(value).digest('base64url')}`;
}

export function unsign(signed: string): string | null {
  const dot = signed.lastIndexOf('.');
  if (dot < 0) return null;
  const expected = Buffer.from(sign(signed.slice(0, dot)));
  const given = Buffer.from(signed);
  return expected.length === given.length && timingSafeEqual(expected, given)
    ? signed.slice(0, dot)
    : null;
}
