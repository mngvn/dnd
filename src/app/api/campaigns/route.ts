import { settingsSchema } from '@/game/campaign/state';
import { requireUser } from '@/server/auth';
import { createCampaign } from '@/server/campaigns';
import { body, route } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

export const POST = route(async (request) => {
  const user = await requireUser();
  await rateLimit(`create:${user.id}`, 5);
  return { id: await createCampaign(user, await body(request, settingsSchema)) };
});
