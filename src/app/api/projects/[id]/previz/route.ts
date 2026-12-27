import { after, NextResponse } from "next/server";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import fs from "node:fs/promises";
import { getProject, listShots } from "@/lib/db";
import { getProjectSubdir, toRelativeMediaPath } from "@/lib/paths";
import { runFfmpeg, probeMedia } from "@/lib/ffmpeg";
import { astraStatus, suggestDirection } from "@/lib/astra";
import { direction, matchesShots } from "@/lib/previz";

type Context = { params: Promise<{ id: string }> };
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const input = z.object({
  episode: identifier,
  settings: direction,
  note: z.string().trim().min(1).max(1000).optional(),
});
const looks = {
  Natural: "null",
  Amber: "colorbalance=rs=.12:bs=-.10:rm=.08",
  Noir: "hue=s=0,eq=contrast=1.2",
  Twilight: "colorbalance=bs=.17:rm=-.09:bm=.12",
};
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
const root = (id: string) =>
  path.join(getProjectSubdir(id, "exports"), "previz");

export async function GET(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  if (new URL(req.url).searchParams.has("astra"))
    return NextResponse.json({ status: await astraStatus() });
  const job = new URL(req.url).searchParams.get("job");
  if (
    !identifier.safeParse(id).success ||
    !job ||
    !z.string().uuid().safeParse(job).success
  )
    return fail("Invalid job");
  try {
    const file = path.join(root(id), job + ".json");
    return NextResponse.json(JSON.parse(await fs.readFile(file, "utf8")));
  } catch {
    return fail("Render not found", 404);
  }
}

export async function POST(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!identifier.safeParse(id).success || !parsed.success)
    return fail("Invalid render settings");
  const { episode, settings, note } = parsed.data;
  const project = await getProject(id);
  if (!project) return fail("Unknown project", 404);
  const shots = await listShots(id, episode);
  if (!shots.length) return fail("Create storyboard shots first.");
  if (!matchesShots(settings, shots))
    return fail("Unknown or duplicate shot. Export a fresh brief.");
  const edits = new Map(settings.edits?.map((e) => [e.id, e]));
  if (note) {
    try {
      const status = await astraStatus();
      if (status !== "Available") return fail("Astra 6.3 · " + status, 409);
      return NextResponse.json({
        settings: await suggestDirection(settings, note, shots),
        provider: "Astra 6.3 · medium",
      });
    } catch {
      return fail(
        "No valid suggestion received. Check Astra access or adjust settings manually.",
        502,
      );
    }
  }
  if (
    shots.some(
      (s) => !Number.isFinite(s.durationSec) || s.durationSec < 1 / 12,
    ) ||
    shots.reduce((t, s) => t + s.durationSec, 0) > 7200 ||
    shots.length > 2000
  )
    return fail(
      "Use at least one frame per shot, up to 2,000 shots and two hours per pass.",
    );
  const plan = {
    size:
      project.aspectRatio === "9:16"
        ? [360, 640]
        : project.aspectRatio === "2.39:1"
          ? [640, 268]
          : [640, 360],
    set: settings.set,
    shots: shots.map((s) => ({
      label: "Shot " + s.shotNumber,
      duration: s.durationSec,
      framing:
        edits.get(s.id)?.framing ||
        s.shotType.replace(/[^A-Za-z -]/g, "") ||
        "Medium",
      move:
        settings.camera === "Storyboard"
          ? edits.get(s.id)?.move ||
            s.cameraMove.replace(/[^A-Za-z -]/g, "") ||
            "Static"
          : settings.camera,
      cast: s.characterIds.length
        ? [...new Set(s.characterIds)].slice(0, 6)
        : ["Stand-in"],
    })),
  };
  const dir = root(id);
  await fs.mkdir(dir, { recursive: true });
  const hash = createHash("sha256")
    .update(JSON.stringify([1, episode, plan]))
    .digest("hex");
  const folder = path.join(dir, hash);
  const job = randomUUID();
  const status = async (value: object) => {
    const file = path.join(dir, job + ".json");
    await fs.writeFile(file + ".tmp", JSON.stringify(value));
    await fs.rename(file + ".tmp", file);
  };
  const lock = path.join(dir, "render.lock");
  const started = await fs.stat(lock).catch(() => null);
  if (started && Date.now() - started.mtimeMs > 5 * 3600000)
    await fs.rmdir(lock).catch(() => {});

  try {
    await fs.mkdir(lock);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST")
      return fail("This project already has a render in progress.", 409);
    throw e;
  }
  const exists = await fs.stat(folder).then(
    () => true,
    () => false,
  );
  try {
    await status({ state: exists ? "Grading" : "Rendering" });
  } catch (e) {
    await fs.rmdir(lock);
    throw e;
  }
  after(async () => {
    const work = path.join(dir, job);
    try {
      if (!exists) {
        await fs.mkdir(work);
        await fs.writeFile(path.join(work, "plan.json"), JSON.stringify(plan));
        await promisify(execFile)(
          "blender",
          [
            "-b",
            "--factory-startup",
            "-t",
            "3",
            "--python-exit-code",
            "1",
            "-P",
            path.resolve("scripts/previz/stage.py"),
            "--",
            work,
          ],
          { timeout: 4 * 3600000, maxBuffer: 32 * 1024 * 1024 },
        );
        const media = await probeMedia(path.join(work, "blocking.mp4"));
        if (
          !media.hasVideo ||
          Math.abs(
            media.durationSec - shots.reduce((t, s) => t + s.durationSec, 0),
          ) > 0.1
        )
          throw Error("Incomplete render");
        await fs.rename(work, folder);
        await status({ state: "Grading" });
      }
      const output = path.join(folder, job + ".mp4");
      await runFfmpeg([
        "-i",
        path.join(folder, "blocking.mp4"),
        "-vf",
        looks[settings.grade] + ",eq=brightness=" + settings.exposure,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        output,
      ]);
      await status({
        state: "Ready",
        durationSec: (await probeMedia(output)).durationSec,
        video: toRelativeMediaPath(output),
        scene: toRelativeMediaPath(path.join(folder, "episode.blend")),
        reused: exists,
      });
    } catch (e) {
      console.error("Previsualization failed", e);
      await status({
        state: "Failed",
        error:
          "Render failed. Check Blender 4, FFmpeg and npm run build:previz on the Studio host.",
      });
    } finally {
      await fs.rm(work, { recursive: true, force: true });
      await fs.rmdir(lock);
    }
  });
  return NextResponse.json({ job }, { status: 202 });
}
