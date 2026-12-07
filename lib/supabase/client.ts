import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client (anon key).
 * Safe to use in Client Components. Row-Level Security
 * still applies — this client can only do what the
 * database policies allow.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
