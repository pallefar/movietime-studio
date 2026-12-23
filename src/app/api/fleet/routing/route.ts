import { NextResponse } from "next/server";
import { CLOUD_STUDIO_URL as CLOUD_URL, resolveWorkerToken } from "@/lib/cloud-studio";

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
