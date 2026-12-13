import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");

function resolveWorkerToken(): string {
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

export async function GET() {
  const token = resolveWorkerToken();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "WORKER_API_TOKEN not configured in Local Studio environment." },
      { status: 400 }
    );
  }
  try {
    const res = await fetch(`${CLOUD_URL}/api/fleet/routing`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "MovieTime-LocalStudio/2.10.24",
      },
      cache: "no-store",
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to reach Cloud Studio" },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  const token = resolveWorkerToken();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "WORKER_API_TOKEN not configured in Local Studio environment." },
      { status: 400 }
    );
  }
  try {
    const body = await req.json();
    const res = await fetch(`${CLOUD_URL}/api/fleet/routing`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "MovieTime-LocalStudio/2.10.24",
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save Fleet Routing" },
      { status: 502 }
    );
  }
}
