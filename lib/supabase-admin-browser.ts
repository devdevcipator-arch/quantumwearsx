import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "./supabase";

// Supabase client for admin-panel writes. Same API as the public client, but
// every request is sent to /api/admin/supabase, which checks the admin session
// and swaps in the service-role key on the server. The public anon key alone
// can then be limited to read-only access with RLS.

let client: SupabaseClient | null = null;

const PROXY_PREFIX = "/api/admin/supabase/";

const proxyFetch: typeof fetch = (input, init) => {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  const base = supabaseUrl.replace(/\/$/, "") + "/";
  const target = url.startsWith(base) ? PROXY_PREFIX + url.slice(base.length) : url;
  return fetch(target, { ...init, credentials: "same-origin" });
};

export function getAdminDb(): SupabaseClient {
  if (client) return client;
  client = createClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: proxyFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
