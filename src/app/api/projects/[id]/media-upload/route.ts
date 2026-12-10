import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getProject } from "@/lib/db";
import { generateProxyClip, probeMedia } from "@/lib/ffmpeg";
import { getProjectSubdir, toRelativeMediaPath } from "@/lib/paths";

/**
 * Allows the editor to import custom local video (B-roll), music score (MP3/WAV),
 * SFX, or still images directly into the Project Media Bin.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing media file" }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase() || ".mp4";
    const isAudio = /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(ext);
    const isVideo = /\.(mp4|mov|webm|mkv)$/i.test(ext);
    const subdir = isAudio ? "audio" : isVideo ? "videos" : "storyboards";

    const dir = getProjectSubdir(id, subdir);
    const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const absPath = path.join(dir, safeName);
    fs.writeFileSync(absPath, Buffer.from(await file.arrayBuffer()));

    let proxyPath: string | undefined;
    let durationSec = 5;

    if (isVideo) {
      const proxyAbs = path.join(getProjectSubdir(id, "proxies"), `proxy_${safeName}.mp4`);
      await generateProxyClip(absPath, proxyAbs).catch(() => {});
      if (fs.existsSync(proxyAbs)) proxyPath = toRelativeMediaPath(proxyAbs);
      const probed = await probeMedia(absPath).catch(() => ({ durationSec: 5 }));
      durationSec = Math.max(1, Number((probed.durationSec || 5).toFixed(2)));
    } else if (isAudio) {
      const probed = await probeMedia(absPath).catch(() => ({ durationSec: 10 }));
      durationSec = Math.max(1, Number((probed.durationSec || 10).toFixed(2)));
    }

    return NextResponse.json({
      ok: true,
      asset: {
        name: file.name.replace(/\.[^.]+$/, ""),
        type: isAudio ? "audio" : "video",
        mediaPath: toRelativeMediaPath(absPath),
        proxyPath,
        durationSec,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Media import failed" },
      { status: 500 }
    );
  }
}
