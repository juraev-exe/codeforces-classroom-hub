import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';

// Server only. This key bypasses Row Level Security, so never import this file from a client
// component and never give the variable a NEXT_PUBLIC_ name.
export function getServerKey(env: Record<string, string | undefined> = process.env): string | undefined {
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return key && !key.startsWith('sb_publishable_') ? key : undefined;
}

export function createServerClient(key: string | undefined) {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://dplomuzilxqhhjeyjxix.supabase.co';
  return createClient<Database>(url, key || 'not-set', {
    auth: { persistSession: false, autoRefreshToken: false },
    // Without a key every call returns an error instead of reaching the network. It must be an answer:
    // a rejected fetch counts as a lost connection, which the library retries for 7 seconds.
    global: key ? {} : { fetch: async () => Response.json({ message: 'SUPABASE_SECRET_KEY is not set' }, { status: 401 }) },
  });
}

const serverKey = getServerKey();

export const supabaseReady = Boolean(serverKey);
// A local run without a key works from the JSON file alone. Vercel's disk is temporary, so there a
// write that misses the database is lost and must be reported.
export const databaseRequired = supabaseReady || Boolean(process.env.VERCEL);

if (!supabaseReady) {
  console.warn('[Supabase] SUPABASE_SECRET_KEY is not set: data is kept in the local JSON file only.');
}

export const supabase = createServerClient(serverKey);
