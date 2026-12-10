import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { getProjectBundle } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";
import { generateMockVoiceWav, getFfmpegBin, probeMedia } from "@/lib/ffmpeg";

export const runtime = "nodejs";

const execFileAsync = promisify(execFile);

interface ExplainerRecipe {
  id: string;
  mode: "book_summary" | "character" | "location" | "prop";
  title: string;
  subtitle: string;
  targetId?: string;
  matchedShotCount: number;
  estimatedSourceMin: number;
  suggestedDurationMin: number;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getProjectBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const projectTitle = bundle.project.title;
  const readyShots = bundle.shots.filter(
    (s) =>
      s.status === "ready" &&
      Boolean(s.videoPath) &&
      Boolean(s.storyboardImagePath)
  );
  const totalReadyMin = Number(
    (readyShots.reduce((acc, s) => acc + Number(s.durationSec || 0), 0) / 60).toFixed(1)
  );

  const recipes: ExplainerRecipe[] = [
    {
      id: "book_summary",
      mode: "book_summary",
      title: `${projectTitle} — Complete Book Explained`,
      subtitle:
        "Full narrative arc, themes, eras & key turning points reusing your best Hero Motion B-roll",
      matchedShotCount: readyShots.length,
      estimatedSourceMin: totalReadyMin,
      suggestedDurationMin: 25,
    },
  ];

  const charCounts = new Map<string, { count: number; sec: number }>();
  for (const sh of readyShots) {
    for (const cid of sh.characterIds || []) {
      const cur = charCounts.get(cid) || { count: 0, sec: 0 };
      cur.count += 1;
      cur.sec += Number(sh.durationSec || 0);
      charCounts.set(cid, cur);
    }
  }

  const topChars = [...bundle.characters]
    .map((c) => ({ ...c, stats: charCounts.get(c.id) || { count: 0, sec: 0 } }))
    .sort((a, b) => b.stats.count - a.stats.count)
    .slice(0, 8);

  for (const ch of topChars) {
    recipes.push({
      id: `char_${ch.id}`,
      mode: "character",
      targetId: ch.id,
      title: `${ch.name} — Complete Character Deep-Dive`,
      subtitle: ch.bio
        ? ch.bio.slice(0, 110)
        : `Origin, arc, key moments & legacy of ${ch.name}`,
      matchedShotCount: ch.stats.count || readyShots.length,
      estimatedSourceMin: Number(((ch.stats.sec || totalReadyMin * 60) / 60).toFixed(1)),
      suggestedDurationMin: 20,
    });
  }

  for (const loc of bundle.locations.slice(0, 4)) {
    const matched = readyShots.filter((s) => s.locationId === loc.id);
    recipes.push({
      id: `loc_${loc.id}`,
      mode: "location",
      targetId: loc.id,
      title: `Realm & Lore Guide: ${loc.name}`,
      subtitle: loc.description
        ? loc.description.slice(0, 110)
        : `History and significance of ${loc.name}`,
      matchedShotCount: matched.length || readyShots.length,
      estimatedSourceMin: Number(
        (matched.reduce((a, s) => a + Number(s.durationSec || 0), 0) / 60).toFixed(1)
      ),
      suggestedDurationMin: 20,
    });
  }

  for (const pr of bundle.props.slice(0, 3)) {
    const matched = readyShots.filter((s) => (s.propIds || []).includes(pr.id));
    recipes.push({
      id: `prop_${pr.id}`,
      mode: "prop",
      targetId: pr.id,
      title: `Relics & Artifacts Explained: ${pr.name}`,
      subtitle: pr.description
        ? pr.description.slice(0, 110)
        : `Forging, powers, and fate of ${pr.name}`,
      matchedShotCount: matched.length || readyShots.length,
      estimatedSourceMin: Number(
        (matched.reduce((a, s) => a + Number(s.durationSec || 0), 0) / 60).toFixed(1)
      ),
      suggestedDurationMin: 20,
    });
  }

  const expDir = path.join(DATA_ROOT, "projects", id, "youtube_release", "explainers");
  const built: Array<{
    slug: string;
    title: string;
    mp4Path: string;
    srtPath?: string;
    sizeMb: number;
    createdAt: string;
  }> = [];
  if (fs.existsSync(expDir)) {
    for (const f of fs
      .readdirSync(expDir)
      .filter((x) => x.endsWith(".mp4"))
      .sort()
      .reverse()) {
      const abs = path.join(expDir, f);
      const st = fs.statSync(abs);
      const srtName = f.replace(/\.mp4$/, ".srt");
      built.push({
        slug: f.replace(/\.mp4$/, ""),
        title: f.replace(/\.mp4$/, "").replace(/_/g, " "),
        mp4Path: `projects/${id}/youtube_release/explainers/${f}`,
        srtPath: fs.existsSync(path.join(expDir, srtName))
          ? `projects/${id}/youtube_release/explainers/${srtName}`
          : undefined,
        sizeMb: Number((st.size / (1024 * 1024)).toFixed(1)),
        createdAt: st.mtime.toISOString(),
      });
    }
  }

  return NextResponse.json({
    brollLibrary: {
      readyShotCount: readyShots.length,
      totalReadyMin,
    },
    recipes,
    explainers: built,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json()) as {
    title: string;
    mode?: "book_summary" | "character" | "location" | "prop" | "custom";
    targetId?: string;
    script: string;
    voiceId?: string;
  };

  if (!body.title?.trim() || !body.script?.trim()) {
    return NextResponse.json(
      { error: "title and script are required" },
      { status: 400 }
    );
  }

  const bundle = await getProjectBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const allShots = bundle.shots.filter(
    (s) =>
      s.status === "ready" &&
      Boolean(s.videoPath) &&
      Boolean(s.storyboardImagePath) &&
      fs.existsSync(path.join(DATA_ROOT, s.videoPath!))
  );
  if (allShots.length === 0) {
    return NextResponse.json(
      { error: "No rendered B-roll shots available yet for this project." },
      { status: 400 }
    );
  }

  let matched = allShots;
  if (body.mode === "character" && body.targetId) {
    const m = allShots.filter((s) => (s.characterIds || []).includes(body.targetId!));
    if (m.length >= 3) matched = [...m, ...allShots.filter((s) => !m.includes(s))];
  } else if (body.mode === "location" && body.targetId) {
    const m = allShots.filter((s) => s.locationId === body.targetId);
    if (m.length >= 3) matched = [...m, ...allShots.filter((s) => !m.includes(s))];
  } else if (body.mode === "prop" && body.targetId) {
    const m = allShots.filter((s) => (s.propIds || []).includes(body.targetId!));
    if (m.length >= 3) matched = [...m, ...allShots.filter((s) => !m.includes(s))];
  }

  const slug = body.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 64);
  const expDir = path.join(DATA_ROOT, "projects", id, "youtube_release", "explainers");
  fs.mkdirSync(expDir, { recursive: true });

  const voiceWav = path.join(expDir, `_${slug}_voice.wav`);
  await generateMockVoiceWav({
    outputAbsPath: voiceWav,
    durationSec: 30,
    text: body.script,
    voiceId: body.voiceId || "Orus",
  });
  const probed = await probeMedia(voiceWav);
  const targetDur = Math.max(5, probed.durationSec);

  const tmpList = path.join(expDir, `_${slug}_broll.txt`);
  const tmpSegs: string[] = [];
  const ffmpeg = getFfmpegBin();
  let covered = 0;
  let si = 0;
  while (covered < targetDur + 2 && si < matched.length * 3) {
    const sh = matched[si % matched.length];
    const clipLen = Math.min(12, Math.max(4, Number(sh.durationSec || 10)), targetDur - covered + 1);
    const segPath = path.join(expDir, `_${slug}_seg_${si}.mp4`);
    await execFileAsync(ffmpeg, [
      "-y", "-v", "error",
      "-i", path.join(DATA_ROOT, sh.videoPath!),
      "-t", clipLen.toFixed(2),
      "-an",
      "-vf", `scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=${Math.max(0, clipLen - 0.4).toFixed(2)}:d=0.4`,
      "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p",
      segPath,
    ]);
    tmpSegs.push(segPath);
    covered += clipLen;
    si++;
  }

  fs.writeFileSync(tmpList, tmpSegs.map((p) => `file '${p}'`).join("\n"), "utf8");
  const outMp4 = path.join(expDir, `${slug}.mp4`);
  await execFileAsync(ffmpeg, [
    "-y", "-v", "error",
    "-f", "concat", "-safe", "0", "-i", tmpList,
    "-i", voiceWav,
    "-map", "0:v:0", "-map", "1:a:0",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
    "-t", targetDur.toFixed(2), "-movflags", "+faststart",
    outMp4,
  ]);

  for (const p of [...tmpSegs, tmpList, voiceWav]) {
    fs.rmSync(p, { force: true });
  }

  return NextResponse.json({
    ok: true,
    slug,
    mp4Path: `projects/${id}/youtube_release/explainers/${slug}.mp4`,
    durationSec: Number(targetDur.toFixed(1)),
  });
}
