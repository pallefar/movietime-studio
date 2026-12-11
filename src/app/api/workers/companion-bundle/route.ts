import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const BUNDLE_FILES = [
  "worker_rtx3090.py",
  "companion_ui.py",
  "companion_launcher.py",
  "update_companion.py",
  "start_companion.bat",
  "start_mac.command",
  "update_windows.bat",
  "update_mac.command",
  "README.md",
];

/**
 * Serves the latest MovieTime GPU Companion source bundle over LAN or HTTPS
 * so both Windows RTX 3090 and macOS Apple Silicon companions can 1-click
 * self-update directly from your running Studio with ZERO GitHub token needed!
 */
export async function GET() {
  const dir = path.join(process.cwd(), "companion-gpu-worker");
  if (!fs.existsSync(dir)) {
    return NextResponse.json(
      { ok: false, error: "companion-gpu-worker directory not found" },
      { status: 404 }
    );
  }

  const files: Record<string, string> = {};
  let version = "1.4.0";

  for (const name of BUNDLE_FILES) {
    const abs = path.join(dir, name);
    if (!fs.existsSync(abs)) continue;
    const txt = fs.readFileSync(abs, "utf8");
    files[name] = txt;
    if (name === "worker_rtx3090.py") {
      const m = txt.match(/^APP_VERSION\s*=\s*["']([^"']+)["']/m);
      if (m?.[1]) version = m[1];
    }
  }

  return NextResponse.json({
    ok: true,
    version,
    fileCount: Object.keys(files).length,
    files,
  });
}
