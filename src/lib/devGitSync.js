import { execFile } from "child_process";
import { existsSync } from "fs";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

let activeSyncPromise = null;

async function runGit(args, timeout = 25000) {
  const { stdout, stderr } = await execFileAsync("git", args, {
    cwd: process.cwd(),
    timeout,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
    },
  });
  return {
    stdout: (stdout || "").trim(),
    stderr: (stderr || "").trim(),
  };
}

async function getCurrentBranch() {
  const { stdout } = await runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  return stdout && stdout !== "HEAD" ? stdout : "master";
}

async function getAheadCount(branch) {
  try {
    const { stdout } = await runGit([
      "rev-list",
      "--count",
      `origin/${branch}..HEAD`,
    ]);
    return Number.parseInt(stdout, 10) || 0;
  } catch {
    return 0;
  }
}

/**
 * Returns current local git working tree & unpushed commit status.
 */
export async function getGitSyncState() {
  const [{ stdout: statusOut }, branch] = await Promise.all([
    runGit(["status", "--porcelain", "--untracked-files=normal"]),
    getCurrentBranch(),
  ]);

  const files = statusOut
    ? statusOut
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];
  const ahead = await getAheadCount(branch);

  return {
    branch,
    dirty: files.length > 0,
    ahead,
    files,
  };
}

function existingContentPaths() {
  const cwd = process.cwd();
  const paths = [];
  if (existsSync(path.join(/*turbopackIgnore: true*/ cwd, "src", "data", "portfolio.json"))) {
    paths.push("src/data/portfolio.json");
  }
  if (existsSync(path.join(/*turbopackIgnore: true*/ cwd, "public", "uploads"))) {
    paths.push("public/uploads");
  }
  return paths;
}

/**
 * Stages, commits, and pushes local portfolio changes to GitHub so Vercel auto-deploys.
 */
export function syncRepoToLive({ scope = "content", message } = {}) {
  if (activeSyncPromise) {
    return activeSyncPromise.then(() =>
      executeSyncToLive({ scope, message }),
    );
  }
  const run = executeSyncToLive({ scope, message }).finally(() => {
    if (activeSyncPromise === run) {
      activeSyncPromise = null;
    }
  });
  activeSyncPromise = run;
  return run;
}

async function executeSyncToLive({ scope, message }) {
  const branch = await getCurrentBranch();
  let committed = false;

  if (scope === "content") {
    const paths = existingContentPaths();
    if (paths.length > 0) {
      const { stdout: contentStatus } = await runGit([
        "status",
        "--porcelain",
        "--",
        ...paths,
      ]);
      if (contentStatus) {
        const { stdout: preStaged } = await runGit([
          "diff",
          "--cached",
          "--name-only",
        ]);
        const preStagedOther = preStaged
          .split(/\r?\n/)
          .filter((p) => p && !paths.some((cp) => p === cp || p.startsWith(`${cp}/`)));

        if (preStagedOther.length > 0) {
          throw new Error(
            "Git mein pehle se kuch aur staged files hain. Pehle VS Code Source Control se stage clear karein ya 'Publish All' use karein.",
          );
        }

        await runGit(["add", "--", ...paths]);
        await runGit([
          "commit",
          "-m",
          message || "chore(content): update portfolio via local editor",
        ]);
        committed = true;
      }
    }
  } else {
    const { stdout: statusOut } = await runGit([
      "status",
      "--porcelain",
      "--untracked-files=normal",
    ]);
    if (statusOut) {
      await runGit(["add", "-A"]);
      const { stdout: staged } = await runGit([
        "diff",
        "--cached",
        "--name-only",
      ]);
      if (staged) {
        await runGit([
          "commit",
          "-m",
          message || "chore(site): sync local VS Code changes to live site",
        ]);
        committed = true;
      }
    }
  }

  const ahead = await getAheadCount(branch);
  let pushed = false;
  if (committed || ahead > 0) {
    await runGit(["push", "origin", branch], 45000);
    pushed = true;
  }

  const { stdout: commitSha } = await runGit(["rev-parse", "--short", "HEAD"]);
  return {
    ok: true,
    branch,
    committed,
    pushed,
    commitSha,
  };
}
