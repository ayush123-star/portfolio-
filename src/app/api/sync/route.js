import { requireLocalDev } from "@/lib/devGuard";
import { getGitSyncState, syncRepoToLive } from "@/lib/devGitSync";

export async function GET(request) {
  const blocked = requireLocalDev(request);
  if (blocked) return blocked;

  try {
    const state = await getGitSyncState();
    return Response.json(state);
  } catch (err) {
    return Response.json(
      { error: err?.message || "Git status check failed" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const blocked = requireLocalDev(request);
  if (blocked) return blocked;

  try {
    const body = await request.json().catch(() => ({}));
    const scope = body?.scope === "all" ? "all" : "content";
    const message =
      typeof body?.message === "string" ? body.message.trim().slice(0, 140) : "";

    const result = await syncRepoToLive({ scope, message });
    return Response.json(result);
  } catch (err) {
    return Response.json(
      { error: err?.message || "Git push failed" },
      { status: 500 },
    );
  }
}
