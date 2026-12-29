import { z } from 'zod';
import { requireUser } from '@/server/auth';
import { join } from '@/server/campaigns';
import { body, route } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

const schema = z.object({ code: z.string().trim().min(1).max(12) });

export const POST = route(async (request) => {
  const user = await requireUser();
  // Strict, so that codes cannot be guessed.
  await rateLimit(`join:${user.id}`, 10);
  const { code } = await body(request, schema);
  return { id: await join(user, code) };
});
