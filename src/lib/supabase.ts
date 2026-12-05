import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Public publishable project config (security is enforced server-side by PostgreSQL FORCE RLS + RPCs)
const DEFAULT_SUPABASE_URL = 'https://bwlrhifpfmknkpeyjypa.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ZXAfZKRYBkVpnmM6JoPbJg_lLGlU6NR';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || DEFAULT_SUPABASE_URL;
const supabaseKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabaseKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true, // Required for PKCE password recovery & magic links (uri_allow_list locked to prod domain)
      flowType: 'pkce',
      storageKey: 'junte-auth-session',
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  },
);
