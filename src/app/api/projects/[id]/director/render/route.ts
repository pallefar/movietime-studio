import { after } from "next/server";
import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { directorShot, identifier, type Job, type Take } from "@/lib/director";
import { directorDB, recordTake, toScene } from "@/lib/director-server";
import { getProject, listShots } from "@/lib/db";
import {
  getProjectSubdir,
  resolveMediaPath,
  toRelativeMediaPath,
} from "@/lib/paths";
import { probeMedia, getFfmpegBin } from "@/lib/ffmpeg";
type Context = { params: Promise<{ id: string }> };
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const looks = {
  Neutral: "null",
  Copper: "colorbalance=rm=.12:bm=-.095",
  Moonrise: "colorbalance=bs=.14:rs=-.08:bm=.08",
  Silver: "hue=s=0,eq=contrast=1.15",
};
const input = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("finish"),
    episode: identifier,
    shotId: z.union([identifier, z.literal("")]),
    takeId: z.string().uuid().optional(),
    grade: z.enum(["Neutral", "Copper", "Moonrise", "Silver"]),
    brightness: z.number().min(-0.3).max(0.3),
    speed: z.number().min(0.5).max(2),
    start: z.number().min(0),
    end: z.number().positive(),
  }),
  z.object({
    kind: z.literal("scene"),
    episode: identifier,
    shots: z.array(directorShot).min(1).max(100),
    video: z.boolean(),
    cinema: z.boolean().optional(),
  }),
]);

export async function GET(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const job = new URL(req.url).searchParams.get("job");
  if (!z.string().uuid().safeParse(job).success) return fail("Invalid job.");
  const db = await directorDB();
  const result = await db.query(
    "SELECT status FROM director_jobs WHERE project_id=$1 AND id=$2",
    [id, job],
  );
  return result.rows[0]
    ? Response.json(result.rows[0].status)
    : fail("Unknown job.", 404);
}
const run = promisify(execFile);
const cinemaBin = path.resolve("node_modules/.bin/studio-cinema");
function blender(script: string, ...args: string[]) {
  return run(
    "blender",
    [
      "-b",
      "--factory-startup",
      "-t",
      "3",
      "--python-exit-code",
      "1",
      "-P",
      path.resolve(script),
      "--",
      ...args,
    ],
    { timeout: 6000000, maxBuffer: 32 * 1024 * 1024 },
  );
}

export async function POST(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!identifier.safeParse(id).success || !parsed.success)
    return fail("Check the shot selection and render settings.");
  const data = parsed.data;
  const project = await getProject(id);
  if (!project) return fail("Project missing.", 404);
  const shots = await listShots(id, data.episode);
  const lookup = new Map(shots.map((s) => [s.id, s]));
  const db = await directorDB();
  let source = "";
  if (data.kind === "scene") {
    if (data.shots.some((s) => !lookup.has(s.id)))
      return fail("Shot not in this episode.");
    const duration = data.shots.reduce((t, s) => t + s.duration, 0);
    if (data.cinema) {
      if (!data.video) return fail("Cinema requires MP4 output.");
      if (duration > 120) return fail("Select up to 120 seconds for Cinema.");
      try {
        await fs.access(cinemaBin, fs.constants.X_OK);
        if (!(await fs.stat(cinemaBin)).isFile()) throw Error();
      } catch {
        return fail(
          "Build the Studio Cinema executable on this host before exporting.",
          503,
        );
      }
    }
    if (duration > 86400) return fail("Limit the exported scene to 24 hours.");
    if (data.video && duration > 1200)
      return fail("Select up to 20 minutes for a single preview.");
  } else {
    const shot = lookup.get(data.shotId);
    if (!shot && (data.shotId || !data.takeId)) return fail("Unknown shot.");
    const take: Take | undefined = data.takeId
      ? (
          await db.query(
            "SELECT take FROM director_takes WHERE project_id=$1 AND episode_id=$2 AND id=$3",
            [id, data.episode, data.takeId],
          )
        ).rows[0]?.take
      : undefined;
    const file = data.takeId
      ? take?.shotId === data.shotId
        ? take.video
        : undefined
      : shot?.videoPath;
    if (!file || !file.startsWith("projects/" + id + "/"))
      return fail("Choose a video from this project.");
    const base = await fs.realpath(resolveMediaPath("projects/" + id));
    source = await fs.realpath(resolveMediaPath(file)).catch(() => "");
    if (
      !source.startsWith(base + path.sep) ||
      !/\.(mp4|mov|webm|m4v)$/i.test(source)
    )
      return fail("Video missing or unsupported.");
    const media = await probeMedia(source);
    if (
      !media.hasVideo ||
      data.end > media.durationSec + 0.05 ||
      data.end - data.start < 0.1
    )
      return fail("Trim must stay inside the source and span at least 0.1s.");
  }
  const job = randomUUID();
  const dir = path.join(getProjectSubdir(id, "exports"), "director", job);
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "render:" + id,
    ]);
    const check = await client.query(
      "SELECT id FROM director_jobs WHERE project_id=$1 AND status->>'state'='Building' AND created>now()-interval '2 hours'",
      [id],
    );
    if (check.rowCount) {
      await client.query("ROLLBACK");
      return fail("A render is already running for this project.", 409);
    }
    await client.query(
      "INSERT INTO director_jobs(id,project_id,episode_id,status) VALUES($1,$2,$3,$4)",
      [job, id, data.episode, { id: job, state: "Building" }],
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  const update = (status: Job) =>
    db.query("UPDATE director_jobs SET status=$2 WHERE id=$1", [job, status]);
  after(async () => {
    const take: Take = {
      id: job,
      created: new Date().toISOString(),
      duration: 0,
      shotId: "",
      label: "",
    };
    try {
      await fs.mkdir(dir, { recursive: true });
      const output = path.join(dir, "preview.mp4");
      if (data.kind === "scene") {
        const scenes = [];
        for (const s of data.shots)
          scenes.push(await toScene(s, lookup.get(s.id)!.shotNumber));
        const width = data.cinema ? 960 : 800;
        const height = data.cinema ? 540 : 450;
        const size =
          project.aspectRatio === "9:16"
            ? [height, width]
            : project.aspectRatio === "2.39:1"
              ? [width, data.cinema ? 402 : 334]
              : [width, height];
        await fs.writeFile(
          path.join(dir, "scene.json"),
          JSON.stringify({ size, shots: scenes }),
        );
        await blender(
          "scripts/previz/director.py",
          dir,
          ...(data.video && !data.cinema ? ["--video"] : []),
        );
        const blend = path.join(dir, "scene.blend");
        await fs.access(blend);
        take.blend = toRelativeMediaPath(blend);
        take.shotId = data.shots.length === 1 ? data.shots[0].id : "";
        take.duration = data.shots.reduce((t, s) => t + s.duration, 0);
        if (data.cinema) {
          await blender(
            "scripts/previz/cinema.py",
            dir,
            cinemaBin,
            getFfmpegBin(),
          );
          take.label =
            data.shots.length === 1
              ? "Cinema · shot"
              : "Cinema · " + data.shots.length + " shots";
        } else {
          take.label =
            data.shots.length === 1
              ? "3D shot"
              : "3D sequence · " + data.shots.length + " shots";
        }
      } else {
        await run(
          getFfmpegBin(),
          [
            "-nostdin",
            "-loglevel",
            "error",
            "-ss",
            String(data.start),
            "-t",
            String(data.end - data.start),
            "-i",
            source,
            "-vf",
            looks[data.grade] +
              ",eq=brightness=" +
              data.brightness +
              ",setpts=(PTS-STARTPTS)/" +
              data.speed,
            "-af",
            "atempo=" + data.speed,
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            output,
          ],
          { timeout: 3600000 },
        );
        take.shotId = data.shotId;
        take.label = data.grade + " · " + data.speed + "×";
      }
      if (data.kind === "finish" || data.video) {
        const media = await probeMedia(output);
        if (
          !media.hasVideo ||
          !media.durationSec ||
          (data.kind === "scene" &&
            Math.abs(take.duration - media.durationSec) > 0.12)
        )
          throw Error("Incomplete render");
        take.duration = media.durationSec;
        take.video = toRelativeMediaPath(output);
      }
      await recordTake(id, data.episode, take);
      await update({ id: job, state: "Ready", take });
    } catch (e) {
      console.error(
        "Director render failed",
        e instanceof Error ? e.message.slice(-1200) : "Unknown error",
      );
      await update({
        id: job,
        state: "Failed",
        error:
          "Render failed. Check the host logs, C++ build, Blender and FFmpeg.",
      });
    }
  });
  return Response.json({ id: job, state: "Building" }, { status: 202 });
}
