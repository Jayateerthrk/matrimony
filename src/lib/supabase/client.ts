import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from './browser';

export function createClient(): SupabaseClient {
  return createSupabaseBrowserClient();
}