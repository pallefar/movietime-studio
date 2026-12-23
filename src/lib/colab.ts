import fs from "node:fs";
import path from "node:path";
import { findTool, runTool, type ToolResult } from "./local-tools";

/** Runtimes started by the studio's own job runner carry this prefix; anything else may be a notebook someone has open. */
const STUDIO_PREFIX = "studio-";

export interface ColabRuntime {
  /** Local session name, or "?" when this computer did not start it. */
  name: string;
  endpoint: string;
  hardware: string;
  startedByStudio: boolean;
}

export interface ColabStatus {
  state: "connected" | "signed_out" | "not_installed" | "unreachable";
  balance?: number;
  ratePerHour?: number;
  activeCount?: number;
  /** null when runtimes are on but could not be listed. */
  runtimes: ColabRuntime[] | null;
  checkedAt: string;
}

function colabCommand(): { bin: string; prefix: string[] } | null {
  const exe = findTool("colab", process.env.COLAB_BIN ? [process.env.COLAB_BIN] : []);
  if (!exe) return null;
  const python = path.join(path.dirname(fs.realpathSync(exe)), "python");
  if (!fs.existsSync(python)) return { bin: exe, prefix: [] };
  // Behind a company proxy the CLI's bundled certificates fail; the computer's own trust store works.
  return {
    bin: python,
    prefix: [
      "-c",
      "import sys\n" +
        "try:\n    import truststore; truststore.inject_into_ssl()\nexcept ImportError: pass\n" +
        "sys.argv[0] = 'colab'\nfrom colab_cli.cli import main\nmain()",
    ],
  };
}

async function colab(args: string[], timeoutMs = 45_000): Promise<ToolResult | null> {
  const cmd = colabCommand();
  return cmd ? runTool(cmd.bin, [...cmd.prefix, ...args], timeoutMs) : null;
}

export function parseUsage(out: string) {
  const num = (re: RegExp) => {
    const m = out.match(re);
    return m ? Number(m[1]) : undefined;
  };
  return {
    balance: num(/Current balance:\s*(-?[\d.]+)/),
    ratePerHour: num(/Usage rate:\s*(-?[\d.]+)/),
    activeCount: num(/Active assignments:\s*(\d+)/),
  };
}

export function parseSessions(out: string): ColabRuntime[] | null {
  const found = [...out.matchAll(/^\[(.+?)\] (\S+) \| Hardware: ([^|\n]+)/gm)].map((m) => ({
    name: m[1],
    endpoint: m[2],
    hardware: m[3].trim(),
    startedByStudio: m[1].startsWith(STUDIO_PREFIX),
  }));
  return found.length > 0 || out.includes("No active sessions") ? found : null;
}

async function listRuntimes(): Promise<ColabRuntime[] | null> {
  const r = await colab(["sessions"]);
  return r && r.code === 0 ? parseSessions(r.stdout) : null;
}

async function readStatus(): Promise<ColabStatus> {
  const checkedAt = new Date().toISOString();
  const r = await colab(["usage"]);
  if (!r) return { state: "not_installed", runtimes: null, checkedAt };
  const usage = parseUsage(r.stdout);
  if (r.code !== 0 || usage.balance === undefined) {
    // The CLI's raw output can hold a sign-in address, so only the outcome leaves this function.
    const signedOut = /To authorize|authorization code|invalid_grant/i.test(r.stdout + r.stderr);
    return { state: signedOut ? "signed_out" : "unreachable", runtimes: null, checkedAt };
  }
  const runtimes = usage.activeCount === 0 ? [] : await listRuntimes();
  return { state: "connected", ...usage, runtimes, checkedAt };
}

let cache: { at: number; value: Promise<ColabStatus> } | null = null;

export function getColabStatus(fresh = false): Promise<ColabStatus> {
  if (!cache || fresh || Date.now() - cache.at > 60_000) {
    cache = { at: Date.now(), value: readStatus() };
  }
  return cache.value;
}

/** Stops one runtime and asks Google again, because a stop that failed quietly keeps using units. */
export async function stopColabRuntime(endpoint: string): Promise<{ ok: boolean; error?: string }> {
  const before = await listRuntimes();
  if (!before) return { ok: false, error: "Could not read the running GPUs from Colab. Nothing was stopped." };
  const target = before.find((r) => r.endpoint === endpoint);
  if (!target) return { ok: true };
  await colab(["stop", "-s", target.name === "?" ? endpoint : target.name], 90_000);
  const after = await listRuntimes();
  cache = null;
  if (after && !after.some((r) => r.endpoint === endpoint)) return { ok: true };
  return {
    ok: false,
    error: after
      ? "Colab still lists this GPU as running. Try again, or stop it at colab.research.google.com."
      : "The stop was sent, but Colab could not confirm it. Check again in a minute.",
  };
}
