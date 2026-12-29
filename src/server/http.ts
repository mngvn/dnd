import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { RuleError } from '@/game/hero';
import { AppError } from './errors';

type Params = Record<string, string>;
type Handler<P extends Params> = (request: NextRequest, params: P) => Promise<unknown>;

const MAX_BODY = 20_000;

/** Block cross-site form posts. Session cookies are also SameSite=Lax. */
function assertSameOrigin(request: NextRequest): void {
  if (request.method === 'GET') return;
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host)
    throw new AppError(403, 'Request blocked.');
}

/** Wraps a route with the origin check, one error format, and no leaked internals. */
export function route<P extends Params = Params>(handler: Handler<P>) {
  return async (request: NextRequest, context: { params: Promise<P> }): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const result = await handler(request, await context.params);
      return result === undefined
        ? new NextResponse(null, { status: 204 })
        : NextResponse.json(result);
    } catch (error) {
      if (error instanceof AppError)
        return NextResponse.json({ error: error.message }, { status: error.status });
      if (error instanceof RuleError)
        return NextResponse.json({ error: error.message }, { status: 422 });
      console.error(`${request.method} ${request.nextUrl.pathname} failed`, error);
      return NextResponse.json(
        { error: 'Something went wrong. Please try again.' },
        { status: 500 },
      );
    }
  };
}

export async function body<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new AppError(413, 'That is too long.');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AppError(400, 'That request could not be read.');
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new AppError(400, 'Some of those details are not valid.');
  return parsed.data;
}

export function id(value: string): string {
  if (!z.uuid().safeParse(value).success)
    throw new AppError(404, 'That campaign no longer exists.');
  return value;
}
