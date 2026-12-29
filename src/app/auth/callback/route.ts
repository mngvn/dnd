import { NextResponse, type NextRequest } from 'next/server';
import { supabase } from '@/server/auth';

/** Where Google, Discord and email links return to. */
export async function GET(request: NextRequest): Promise<Response> {
  const code = request.nextUrl.searchParams.get('code');
  const failed = NextResponse.redirect(new URL('/account?error=link', request.url));
  if (!code) return failed;
  const { error } = await (await supabase()).auth.exchangeCodeForSession(code);
  return error ? failed : NextResponse.redirect(new URL('/', request.url));
}
