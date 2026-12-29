import { after } from 'next/server';
import { commandSchema } from '@/game/campaign/reducer';
import { requireUser } from '@/server/auth';
import { command, runJob } from '@/server/campaigns';
import { body, id, route } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

/** Leaves room for the DM's work, which continues after the response has been sent. */
export const maxDuration = 180;

export const POST = route<{ id: string }>(async (request, params) => {
  const user = await requireUser();
  await rateLimit(`command:${user.id}`, 90);
  const campaignId = id(params.id);
  const { snapshot, jobId } = await command(campaignId, user, await body(request, commandSchema));
  if (jobId !== null) after(() => runJob(campaignId, jobId));
  return snapshot;
});
