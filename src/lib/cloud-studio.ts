import fs from "node:fs";
import path from "node:path";

export const CLOUD_STUDIO_URL = (
  process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com"
).replace(/\/+$/, "");

export function resolveWorkerToken(): string {
  const envTok = (process.env.WORKER_API_TOKEN || "").trim();
  if (envTok) return envTok;
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
        const t = line.trim();
        if (t.startsWith("WORKER_API_TOKEN=")) {
          const v = t.slice("WORKER_API_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
          if (v) return v;
        }
      }
    }
  } catch {}
  try {
    const secPath = path.join(process.cwd(), "companion-gpu-worker", "companion_secrets.json");
    if (fs.existsSync(secPath)) {
      const parsed = JSON.parse(fs.readFileSync(secPath, "utf-8")) as { worker_token?: string };
      if (parsed.worker_token) return String(parsed.worker_token).trim();
    }
  } catch {}
  return "";
}
