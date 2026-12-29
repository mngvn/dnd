import 'server-only';
import { env } from './env';

export const campaignTopic = (id: string): string => `campaign:${id}`;

/**
 * Tell connected browsers that something changed. Only a version number is sent: each
 * browser then fetches what it is allowed to see. Clients also poll slowly, so a lost
 * message costs a few seconds and nothing else.
 */
export async function announce(campaignId: string, version: number): Promise<void> {
  const e = env();
  if (e.mode === 'local') return;
  try {
    await fetch(`${e.NEXT_PUBLIC_SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: e.SUPABASE_SECRET_KEY! },
      body: JSON.stringify({
        messages: [{ topic: campaignTopic(campaignId), event: 'changed', payload: { version } }],
      }),
      signal: AbortSignal.timeout(3_000),
    });
  } catch (error) {
    console.warn('Realtime broadcast failed; clients will catch up by polling.', error);
  }
}
