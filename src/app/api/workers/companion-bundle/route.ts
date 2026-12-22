import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const BUNDLE_FILES = [
  "worker_rtx3090.py",
  "mlx_warm_worker.py",
  "mflux_warm_worker.py",
  "companion_ui.py",
  "companion_launcher.py",
  "fleet_coordinator.py",
  "install_windows_always_on.bat",
  "cloud_video_api_bridge.py",
  "cloud_youtube_publish.py",
  "sync_youtube_keys_and_upload.py",
  "social_auto_poster.py",
  "social_profile_sync.py",
  "update_companion.py",
  "start_companion.bat",
  "start_mac.command",
  "update_windows.bat",
  "update_mac.command",
  "RELEASE_NOTES.md",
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
