import { createClient } from "@supabase/supabase-js";

/**
 * Admin Supabase client (SERVICE ROLE KEY).
 * ⚠️ SERVER ONLY — bypasses Row-Level Security.
 * Never import this in a Client Component. Use only in
 * Route Handlers / Server Actions after explicit
 * server-side role checks.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient must only be used on the server.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing Supabase admin environment variables.");
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
