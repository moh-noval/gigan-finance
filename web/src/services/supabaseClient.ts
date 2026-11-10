/**
 * @file supabaseClient.ts
 * @description Creates and exports the singleton Supabase client for the Next.js Web Admin
 * application. Used when `NEXT_PUBLIC_BACKEND_DRIVER=supabase`.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://ylvgrdxtxhzrropyonlk.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  'sb_publishable_qMJr4NpP-lJ8brkkv12vfA_OIPOJivc';

/**
 * Singleton Supabase client instance for browser/server usage in the Admin Dashboard.
 */
export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * Returns which backend database driver is currently active (`supabase` or `express`).
 */
export function getActiveBackendDriver(): 'supabase' | 'express' {
  return process.env.NEXT_PUBLIC_BACKEND_DRIVER === 'express' ? 'express' : 'supabase';
}

