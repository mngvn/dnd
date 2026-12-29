import { z } from 'zod';
import { requireUser } from '@/server/auth';
import { body, route } from '@/server/http';
import { removeKey, saveKey, verifyKey } from '@/server/keys';
import { rateLimit } from '@/server/rate-limit';

const schema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^sk-ant-[\w-]{20,300}$/),
});

export const PUT = route(async (request) => {
  const user = await requireUser();
  await rateLimit(`key:${user.id}`, 5);
  const { key } = await body(request, schema);
  await verifyKey(key);
  return { hint: await saveKey(user.id, key) };
});

export const DELETE = route(async () => removeKey((await requireUser()).id));
