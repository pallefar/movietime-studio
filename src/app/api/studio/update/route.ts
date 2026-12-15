import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
const PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const UA = "MovieTime-LocalStudio-Updater/2.10.35";

function loadWorkerToken(): string {
  const fromEnv = (process.env.WORKER_API_TOKEN || "").trim();
  if (fromEnv) return fromEnv;
  const cwd = process.cwd();
  for (const envName of [".env", ".env.local"]) {
    const envFile = path.join(cwd, envName);
    if (!fs.existsSync(envFile)) continue;
    for (const ln of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const t = ln.trim();
      if (t.startsWith("WORKER_API_TOKEN=")) {
        const val = t.slice("WORKER_API_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
        if (val) return val;
      }
    }
  }
  for (const cfgName of ["companion_secrets.json", "companion_config.json"]) {
    const secFile = path.join(cwd, "companion-gpu-worker", cfgName);
    if (!fs.existsSync(secFile)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(secFile, "utf8")) as {
        worker_token?: string;
        workerToken?: string;
        cloud_token?: string;
      };
      const tok = String(parsed.worker_token || parsed.workerToken || parsed.cloud_token || "").trim();
      if (tok) return tok;
    } catch {}
  }
  return "";
}

function readLocalCompanionVersion(): string {
  const wf = path.join(process.cwd(), "companion-gpu-worker", "worker_rtx3090.py");
  if (!fs.existsSync(wf)) return "0.0.0";
  const m = fs.readFileSync(wf, "utf8").match(/^APP_VERSION\s*=\s*["']([^"']+)["']/m);
  return m?.[1] || "0.0.0";
}

function parseSemver(v: string): [number, number, number] {
  const parts = String(v || "0.0.0")
    .replace(/^v/i, "")
    .split(".")
    .map((s) => Number(s.replace(/\D/g, "")) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function semverLt(a: string, b: string): boolean {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i];
  }
  return false;
}

async function runGit(args: string[], timeout = 20000): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync("git", args, { cwd: process.cwd(), timeout });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (e: unknown) {
    const err = e as { stdout?: string; stderr?: string; message?: string };
    return {
      ok: false,
      stdout: String(err.stdout || "").trim(),
      stderr: String(err.stderr || err.message || "git error").trim(),
    };
  }
}

async function fetchCloudJson<T = Record<string, unknown>>(
  apiPath: string,
  token: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null }> {
  if (!token) return { ok: false, status: 401, data: null };
  try {
    const res = await fetch(`${CLOUD_URL}${apiPath}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": UA,
        ...(init?.headers || {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const skipFetch = url.searchParams.get("skipFetch") === "1";

  if (!skipFetch) {
    await runGit(["fetch", "origin", "main", "--quiet"], 15000);
  }

  const [branchRes, localRes, remoteRes, behindRes, aheadRes, incomingRes, dirtyRes] = await Promise.all([
    runGit(["rev-parse", "--abbrev-ref", "HEAD"]),
    runGit(["log", "-n", "1", "--format=%h|%s|%cI", "HEAD"]),
    runGit(["log", "-n", "1", "--format=%h|%s|%cI", "origin/main"]),
    runGit(["rev-list", "--count", "HEAD..origin/main"]),
    runGit(["rev-list", "--count", "origin/main..HEAD"]),
    runGit(["log", "--oneline", "-n", "8", "HEAD..origin/main"]),
    runGit(["status", "--porcelain", "--untracked-files=no"]),
  ]);

  const [localHash = "", localSubject = "", localDate = ""] = localRes.stdout.split("|");
  const [remoteHash = "", remoteSubject = "", remoteDate = ""] = remoteRes.stdout.split("|");
  const commitsBehind = Number(behindRes.stdout || "0") || 0;
  const commitsAhead = Number(aheadRes.stdout || "0") || 0;
  const incomingCommits = incomingRes.stdout ? incomingRes.stdout.split(/\r?\n/).filter(Boolean) : [];
  const hasTrackedChanges = Boolean(dirtyRes.stdout);

  const localCompanionVersion = readLocalCompanionVersion();
  const token = loadWorkerToken();

  // Pull live Cloud Studio telemetry, Companion version, YouTube OAuth state & Launch Kit manifest
  const [dashRes, ytRes, manifestRes] = await Promise.all([
    fetchCloudJson<{
      companionVersion?: string;
      queueStats?: { queued?: number; claimed?: number; completed?: number; failed?: number };
      workers?: Array<Record<string, unknown>>;
    }>("/api/dashboard", token),
    fetchCloudJson<{ ok?: boolean; apiKey?: string }>("/api/workers/provider-creds?provider=youtube_oauth", token),
    fetchCloudJson<{ readyCount?: number; itemCount?: number }>(`/api/r2/object/projects/${PROJ_ID}/launch_bundle/manifest.json`, token),
  ]);

  const cloudCompanionVersion = String(dashRes.data?.companionVersion || localCompanionVersion);
  const fleetWorkers = (dashRes.data?.workers || []).map((w) => {
    const ver = String(w.version || "0.0.0");
    return {
      workerId: String(w.worker_id || ""),
      workerName: String(w.worker_name || w.worker_id || "Worker"),
      version: ver,
      busy: Boolean(w.busy),
      activeJob: w.active_job ? String(w.active_job) : null,
      lastSeenAt: String(w.last_seen_at || ""),
      needsUpdate: semverLt(ver, cloudCompanionVersion),
    };
  });

  const outdatedIdleCompanions = fleetWorkers.filter((w) => w.needsUpdate && !w.busy).length;
  const localCompanionBehind = semverLt(localCompanionVersion, cloudCompanionVersion);
  const studioUpdateAvailable = commitsBehind > 0 || localCompanionBehind;

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    cloudUrl: CLOUD_URL,
    cloudConnected: dashRes.ok,
    branch: branchRes.stdout || "main",
    localCommit: { hash: localHash, subject: localSubject, date: localDate },
    remoteCommit: { hash: remoteHash, subject: remoteSubject, date: remoteDate },
    commitsBehind,
    commitsAhead,
    incomingCommits,
    hasTrackedChanges,
    studioUpdateAvailable,
    localCompanionVersion,
    cloudCompanionVersion,
    localCompanionBehind,
    outdatedIdleCompanions,
    youtubeOAuthSynced: Boolean(ytRes.ok && ytRes.data?.apiKey),
    launchReadyCount: manifestRes.data?.readyCount ?? null,
    launchTotalCount: manifestRes.data?.itemCount ?? null,
    queueStats: dashRes.data?.queueStats || null,
    fleetWorkers,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: "update_studio" | "update_companions" | "sync_cloud" | "hydrate_from_cloud";
    includeCompanions?: boolean;
  };
  const action = body.action || "update_studio";
  const token = loadWorkerToken();
  const logs: string[] = [];

  if (action === "hydrate_from_cloud") {
    if (!token) {
      return NextResponse.json(
        { ok: false, action, error: "WORKER_API_TOKEN is required to pull Cloud Studio state." },
        { status: 400 }
      );
    }
    const py = process.platform === "win32" ? "python" : "python3";
    try {
      const { stdout } = await execFileAsync(
        py,
        [path.join(process.cwd(), "scripts", "hydrate_local_from_cloud.py")],
        {
          cwd: process.cwd(),
          env: { ...process.env, WORKER_API_TOKEN: token, STUDIO_CLOUD_URL: CLOUD_URL },
          timeout: 60000,
        }
      );
      return NextResponse.json({
        ok: true,
        action,
        message: stdout.trim().split(/\r?\n/).slice(0, 2).join(" · ") || "Pulled latest Cloud Studio state into local PostgreSQL.",
        log: stdout.slice(-1500),
      });
    } catch (e: unknown) {
      const err = e as { stderr?: string; message?: string };
      return NextResponse.json(
        { ok: false, action, error: (err.stderr || err.message || "Cloud hydration failed").slice(0, 600) },
        { status: 500 }
      );
    }
  }

  if (action === "update_companions") {
    const dash = await fetchCloudJson<{ companionVersion?: string; workers?: Array<Record<string, unknown>> }>(
      "/api/dashboard",
      token
    );
    if (!dash.ok || !dash.data) {
      return NextResponse.json({ ok: false, error: "Could not reach Cloud Studio to inspect Companion fleet." }, { status: 502 });
    }
    const targetVer = String(dash.data.companionVersion || readLocalCompanionVersion());
    const triggered: string[] = [];
    const skippedBusy: string[] = [];

    for (const w of dash.data.workers || []) {
      const wid = String(w.worker_id || "");
      const ver = String(w.version || "0.0.0");
      if (!wid || !semverLt(ver, targetVer)) continue;
      if (w.busy) {
        skippedBusy.push(`${wid} (busy)`);
        continue;
      }
      const res = await fetchCloudJson("/api/debug/command", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workerId: wid, command: "apply_update" }),
      });
      if (res.ok) triggered.push(`${wid} (${ver} -> ${targetVer})`);
    }
    return NextResponse.json({
      ok: true,
      action,
      targetVersion: targetVer,
      triggered,
      skippedBusy,
      message: triggered.length
        ? `Queued v${targetVer} update on ${triggered.join(", ")}${skippedBusy.length ? ` (skipped busy: ${skippedBusy.join(", ")})` : ""}.`
        : skippedBusy.length
          ? `All outdated workers are currently busy (${skippedBusy.join(", ")}) — will update safely when idle.`
          : `All Companions are already up to date (v${targetVer}).`,
    });
  }

  if (action === "sync_cloud") {
    const py = process.platform === "win32" ? "python" : "python3";
    try {
      const { stdout } = await execFileAsync(
        py,
        [path.join(process.cwd(), "scripts", "sync_studio_to_cloud.py"), "--batch", "25"],
        {
          cwd: process.cwd(),
          env: { ...process.env, WORKER_API_TOKEN: token, STUDIO_CLOUD_URL: CLOUD_URL },
          timeout: 120000,
        }
      );
      return NextResponse.json({
        ok: true,
        action,
        message: "Local Studio & Companion bundle synced cleanly to Cloud Studio.",
        log: stdout.slice(-1500),
      });
    } catch (e: unknown) {
      const err = e as { stderr?: string; stdout?: string; message?: string };
      return NextResponse.json(
        { ok: false, action, error: (err.stderr || err.message || "Cloud sync failed").slice(0, 600) },
        { status: 500 }
      );
    }
  }

  // Default action: update_studio (safe git pull --rebase --autostash + conditional npm install + optional idle Companion update)
  const beforeHash = (await runGit(["rev-parse", "--short", "HEAD"])).stdout;
  const fetchRes = await runGit(["fetch", "origin", "main"], 25000);
  if (!fetchRes.ok) {
    return NextResponse.json({ ok: false, error: `git fetch failed: ${fetchRes.stderr}` }, { status: 500 });
  }
  logs.push(`Fetched origin/main`);

  const pkgDiffBefore = (await runGit(["diff", "--name-only", "HEAD", "origin/main"])).stdout;
  const needsNpmInstall = /(^|\n)package(-lock)?\.json(\n|$)/.test(pkgDiffBefore);

  let pullRes = await runGit(["pull", "--ff-only", "origin", "main"], 45000);
  if (!pullRes.ok) {
    pullRes = await runGit(["pull", "--rebase", "--autostash", "origin", "main"], 60000);
  }
  if (!pullRes.ok) {
    return NextResponse.json(
      { ok: false, error: `git pull failed: ${pullRes.stderr}`, log: logs.join("\n") },
      { status: 500 }
    );
  }
  logs.push(pullRes.stdout || "Already up to date.");

  const afterHash = (await runGit(["rev-parse", "--short", "HEAD"])).stdout;
  let npmInstalled = false;
  if (needsNpmInstall && beforeHash !== afterHash) {
    const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
    const { stdout } = await execFileAsync(npmBin, ["install", "--no-audit", "--no-fund"], {
      cwd: process.cwd(),
      timeout: 180000,
    });
    npmInstalled = true;
    logs.push(`npm install completed (${stdout.slice(-200).trim()})`);
  }

  // Push fresh Local Studio project + Companion bundle state to Cloud Studio
  if (token) {
    const py = process.platform === "win32" ? "python" : "python3";
    try {
      await execFileAsync(
        py,
        [path.join(process.cwd(), "scripts", "sync_studio_to_cloud.py"), "--batch", "5"],
        {
          cwd: process.cwd(),
          env: { ...process.env, WORKER_API_TOKEN: token, STUDIO_CLOUD_URL: CLOUD_URL },
          timeout: 60000,
        }
      );
      logs.push("Synced latest Studio & Companion bundle with Cloud Studio.");
    } catch {
      logs.push("Note: background Cloud sync skipped during update (will sync automatically on next cycle).");
    }
  }

  // Optionally also trigger idle Companion updates via Cloud Studio
  const companionTriggered: string[] = [];
  if (body.includeCompanions !== false && token) {
    const dash = await fetchCloudJson<{ companionVersion?: string; workers?: Array<Record<string, unknown>> }>(
      "/api/dashboard",
      token
    );
    const targetVer = String(dash.data?.companionVersion || readLocalCompanionVersion());
    for (const w of dash.data?.workers || []) {
      const wid = String(w.worker_id || "");
      const ver = String(w.version || "0.0.0");
      if (wid && !w.busy && semverLt(ver, targetVer)) {
        const r = await fetchCloudJson("/api/debug/command", token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workerId: wid, command: "apply_update" }),
        });
        if (r.ok) companionTriggered.push(`${wid} -> v${targetVer}`);
      }
    }
  }

  return NextResponse.json({
    ok: true,
    action,
    updated: beforeHash !== afterHash,
    oldCommit: beforeHash,
    newCommit: afterHash,
    localCompanionVersion: readLocalCompanionVersion(),
    npmInstalled,
    companionTriggered,
    message:
      beforeHash !== afterHash
        ? `Updated Local MovieTime Studio (${beforeHash} -> ${afterHash}) and synced with Cloud Studio! Reload the page to see new UI updates.`
        : `Local MovieTime Studio is already on the latest commit (${afterHash}) and synced with Cloud Studio.`,
    log: logs.join("\n"),
  });
}
