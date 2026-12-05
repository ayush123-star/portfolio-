const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Restricts dev-only editor & git sync routes strictly to local development on localhost.
 * Returns a 404 Response when blocked, or null when allowed.
 */
export function requireLocalDev(request) {
  const host = (request.headers.get("host") || "").replace(/:\d+$/, "");
  const isLocal =
    process.env.NODE_ENV === "development" && LOCAL_HOSTS.has(host);
  return isLocal ? null : Response.json({ error: "Not found" }, { status: 404 });
}
