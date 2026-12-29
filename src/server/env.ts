import 'server-only';
import { z } from 'zod';

const schema = z
  .object({
    /** "local" uses an embedded database and guest cookies. Never expose it to the internet. */
    APP_MODE: z.enum(['local', 'cloud']).optional(),
    DATABASE_URL: z.string().optional(),
    ENCRYPTION_KEY: z.string().optional(),
    NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
    SUPABASE_SECRET_KEY: z.string().optional(),
    LOCAL_DATA_DIR: z.string().default('.data'),
  })
  .transform((env, ctx) => {
    const mode = env.APP_MODE ?? (process.env.NODE_ENV === 'production' ? 'cloud' : 'local');
    if (mode === 'local') return { ...env, mode };
    const required = [
      'DATABASE_URL',
      'ENCRYPTION_KEY',
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_SECRET_KEY',
    ] as const;
    for (const name of required) {
      if (!env[name])
        ctx.addIssue({ code: 'custom', message: `${name} is required`, path: [name] });
    }
    return { ...env, mode };
  });

type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Read on first use, not at import, so `next build` works without production secrets. */
export function env(): Env {
  if (cached) return cached;
  // An empty line in a .env file means "not set".
  const values = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    throw new Error(
      `Invalid configuration:\n${parsed.error.issues.map((i) => `  - ${i.message}`).join('\n')}`,
    );
  }
  return (cached = parsed.data);
}
