import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://lqfjxkoczrrzgyugpkwb.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_t2fxpDOoJ4xUvfzOxW9_uw_0Tlkrpbd";

export const PORTFOLIO_TABLE = "portfolio_sections";
export const PORTFOLIO_BUCKET = "portfolio-media";

const noStoreFetch = (url, options = {}) =>
  fetch(url, { ...options, cache: "no-store" });

let browserClient = null;

/**
 * Returns a shared public Supabase client for read-only browser & public queries.
 */
export function getPublicSupabaseClient() {
  if (typeof window !== "undefined" && browserClient) {
    return browserClient;
  }
  const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: noStoreFetch },
  });
  if (typeof window !== "undefined") {
    browserClient = client;
  }
  return client;
}

/**
 * Returns a server-only Supabase admin client for local editor writes & uploads.
 * Returns null if SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY is not configured.
 */
export function getAdminSupabaseClient() {
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secretKey) return null;

  return createClient(SUPABASE_URL, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: noStoreFetch },
  });
}

/**
 * Fetches all portfolio sections from Supabase and merges them onto fallbackData.
 */
export async function fetchPortfolioContent(fallbackData) {
  const supabase = getPublicSupabaseClient();
  const { data, error } = await supabase
    .from(PORTFOLIO_TABLE)
    .select("section, data");

  if (error || !Array.isArray(data) || data.length === 0) {
    return { content: fallbackData, source: "fallback", error };
  }

  const merged = structuredClone(fallbackData);
  for (const row of data) {
    if (row?.section && row.data !== undefined) {
      merged[row.section] = row.data;
    }
  }
  return { content: merged, source: "supabase", error: null };
}
