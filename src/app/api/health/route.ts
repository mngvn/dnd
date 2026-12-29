import { databaseReady } from '@/server/campaigns';
import { route } from '@/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await databaseReady();
  return { ok: true };
});
