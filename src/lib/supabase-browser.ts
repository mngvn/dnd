import { createBrowserClient } from '@supabase/ssr';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null when playing locally. Used only for sign-in and "something changed" messages. */
export const browserSupabase = () => (url && key ? createBrowserClient(url, key) : null);
