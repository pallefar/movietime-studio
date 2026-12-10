import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getProjectBundle, getShot, upsertShot } from "@/lib/db";
import { generateProxyClip, probeMedia, runFfmpeg } from "@/lib/ffmpeg";
import { getProjectSubdir, toRelativeMediaPath } from "@/lib/paths";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const form = await req.formData();
    const file = form.get("file");
    const shotId = String(form.get("shotId") || "");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing recorded video file" }, { status: 400 });
    }

    const videosDir = getProjectSubdir(id, "videos");
    const proxiesDir = getProjectSubdir(id, "proxies");
    const stamp = Date.now();
    const rawPath = path.join(videosDir, `genie_raw_${stamp}.webm`);
    const mp4Path = path.join(videosDir, `genie_take_${stamp}.mp4`);
    const proxyPath = path.join(proxiesDir, `proxy_genie_${stamp}.mp4`);

    fs.writeFileSync(rawPath, Buffer.from(await file.arrayBuffer()));

    // Normalize recorded Genie 4 WebRTC capture to H.264/AAC MP4 + 720p proxy
    await runFfmpeg([
      "-i",
      rawPath,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      mp4Path,
    ]);
    fs.rmSync(rawPath, { force: true });
    await generateProxyClip(mp4Path, proxyPath);
    const probed = await probeMedia(mp4Path).catch(() => ({ durationSec: 5 }));

    if (shotId) {
      const shot = await getShot(shotId);
      if (shot) {
        await upsertShot({
          ...shot,
          durationSec: Number((probed.durationSec || shot.durationSec).toFixed(2)),
          videoPath: toRelativeMediaPath(mp4Path),
          proxyPath: toRelativeMediaPath(proxyPath),
          status: "ready",
          error: undefined,
        });
      }
    }

    return NextResponse.json({
      ok: true,
      videoPath: toRelativeMediaPath(mp4Path),
      bundle: await getProjectBundle(id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save Genie take" },
      { status: 500 }
    );
  }
}
