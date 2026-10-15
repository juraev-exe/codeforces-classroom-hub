import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://dplomuzilxqhhjeyjxix.supabase.co';

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_L_J8NwZBnLqp5xr7RcJumw_tJQIhDnm';

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NODE_ENV === 'development') {
  console.info('[Supabase] Using default configured project dplomuzilxqhhjeyjxix');
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
