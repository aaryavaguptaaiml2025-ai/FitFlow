import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// Server-side admin client (never expose SUPABASE_SERVICE_ROLE_KEY to the frontend).
// All owner endpoints verify the Supabase JWT and explicitly filter by gym_id.
export const supabaseAdmin = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);
