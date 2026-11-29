import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("A ligação ao Supabase não está configurada.");
}

// Singleton browser client. Unlike a plain createClient(), this client persists
// the authenticated session through the secure cookie flow configured by @supabase/ssr.
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
