import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env } from './env'

/**
 * The single Supabase client. It is only created when the environment is valid;
 * the app shows a configuration screen otherwise (see App.tsx).
 */
export const supabase: SupabaseClient = env.ok
  ? createClient(env.url, env.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : (null as unknown as SupabaseClient)
