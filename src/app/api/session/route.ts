import { z } from 'zod';
import { enter, leave } from '@/server/auth';
import { body, route } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

const schema = z.object({ name: z.string().trim().min(1).max(24) });

export const POST = route(async (request) => {
  const { name } = await body(request, schema);
  await rateLimit(
    `session:${request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local'}`,
    20,
  );
  return enter(name);
});

export const DELETE = route(async () => leave());
