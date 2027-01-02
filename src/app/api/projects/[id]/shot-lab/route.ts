import { NextResponse } from "next/server";
import path from "node:path";
import { isCrossSite } from "@/lib/local-tools";
import { resolveMediaPath } from "@/lib/paths";
import {
  MAX_SHOTS,
  createFilm,
  filmDir,
  getFilmView,
  layoutKey,
  listFilms,
  newShot,
  nextSheetFile,
  updateFilm,
  type LabFilm,
  type LabLine,
  type LabShot,
} from "@/lib/shot-lab";
import {
  LabRequestError,
  SPEAKERS,
  addJob,
  cancelJob,
  getEngines,
  jobsAhead,
  listJobs,
  skipMemoryCheck,
  type LabJobRequest,
} from "@/lib/shot-lab-runner";
import { cropPicture } from "@/lib/shot-lab-stills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const text = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const within = (v: unknown, min: number, max: number, fallback: number) =>
  Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : fallback;

export async function GET(req: Request, context: Context) {
  const { id } = await context.params;
  const slug = new URL(req.url).searchParams.get("film");
  if (!slug) return NextResponse.json({ films: listFilms(id), engines: await getEngines() });
  const film = getFilmView(id, slug);
  if (!film) return NextResponse.json({ error: "Film not found" }, { status: 404 });
  return NextResponse.json({
    film,
    jobs: listJobs(id, slug),
    jobsAhead: jobsAhead(id, slug),
    speakers: Object.entries(SPEAKERS).map(([key, s]) => ({ id: key, label: s.label })),
  });
}

interface Body {
  action?: "create" | "film" | "shot" | "sheet" | "reference" | "lines" | "shots" | "render" | "cancel" | "start";
  film?: string;
  title?: string;
  shots?: number;
  vertical?: boolean;
  sceneId?: string;
  shot?: number;
  patch?: Record<string, unknown>;
  file?: string;
  lines?: Array<Partial<LabLine>>;
  request?: LabJobRequest;
  /** How many versions to paint, each with its own seed. */
  tries?: number;
  name?: string;
  apply?: string;
  box?: Partial<Record<"x" | "y" | "w" | "h", number>>;
  jobId?: string;
}

export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as Body;
  const slug = String(body.film || "");
  const patch = body.patch || {};

  try {
    if (body.action === "create") {
      const created = await createFilm(id, {
        title: text(body.title, 120),
        shots: within(body.shots, 1, MAX_SHOTS, 6),
        vertical: body.vertical,
        sceneId: body.sceneId || undefined,
      });
      return NextResponse.json({ slug: created });
    }
    if (body.action === "cancel") {
      return cancelJob(id, String(body.jobId || ""))
        ? NextResponse.json({ ok: true })
        : NextResponse.json({ error: "That render has already ended" }, { status: 409 });
    }
    if (body.action === "start") {
      return skipMemoryCheck(id, String(body.jobId || ""))
        ? NextResponse.json({ ok: true })
        : NextResponse.json({ error: "That render isn't waiting for memory" }, { status: 409 });
    }
    const view = getFilmView(id, slug);
    if (!view) return NextResponse.json({ error: "Film not found" }, { status: 404 });

    if (body.action === "render" && body.request) {
      const many = body.request.kind === "paint" || body.request.kind === "sheet";
      const tries = many ? Math.round(within(body.tries, 1, 4, 1)) : 1;
      const job = await addJob(id, slug, body.request);
      for (let i = 1; i < tries; i++) await addJob(id, slug, body.request);
      return NextResponse.json({ job });
    }
    if (body.action === "film") {
      updateFilm(id, slug, (f: LabFilm) => {
        if ("title" in patch && text(patch.title, 120).trim()) f.title = text(patch.title, 120).trim();
        if ("look" in patch) f.look = text(patch.look, 1200);
        if (Array.isArray(patch.mustHave)) {
          f.mustHave = [...new Set(patch.mustHave.map((m) => text(m, 80).trim()).filter(Boolean))].slice(0, 12);
        }
        if (f.ad && patch.ad && typeof patch.ad === "object") {
          const given = patch.ad as Record<string, unknown>;
          if ("label" in given) f.ad.label = text(given.label, 60);
          if ("endText" in given) f.ad.endText = text(given.endText, 160);
        }
        if ("clipSound" in patch) f.clipSound = Boolean(patch.clipSound);
        if ("music" in patch) f.music = view.musicFiles.find((m) => m === patch.music) ?? null;
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "shots") {
      const wanted = Math.round(within(body.shots, 1, MAX_SHOTS, view.shots.length));
      const last = view.shots[view.shots.length - 1];
      if (wanted < view.shots.length && (last.takes.length > 0 || last.scene || last.action)) {
        return NextResponse.json({ error: `Shot ${last.n} already has work in it` }, { status: 409 });
      }
      updateFilm(id, slug, (f) => {
        if (wanted < f.shots.length) f.shots.pop();
        else if (wanted > f.shots.length) f.shots.push(newShot(f.shots[f.shots.length - 1].n + 1));
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "shot") {
      const shotView = view.shots.find((s) => s.n === body.shot);
      if (!shotView) return NextResponse.json({ error: "Shot not found" }, { status: 404 });
      if (patch.pick && !shotView.takes.some((t) => t.kind === "clip" && t.file === patch.pick)) {
        return NextResponse.json({ error: "Clip not found" }, { status: 404 });
      }
      updateFilm(id, slug, (f) => {
        const s = f.shots.find((x) => x.n === body.shot) as LabShot;
        if ("title" in patch) s.title = text(patch.title, 120);
        if ("scene" in patch) s.scene = text(patch.scene, 2000);
        if ("action" in patch) s.action = text(patch.action, 2000);
        if ("note" in patch) s.note = text(patch.note, 1000);
        if ("seconds" in patch) s.seconds = Math.round(within(patch.seconds, 0.25, 8, s.seconds) * 100) / 100;
        if ("control" in patch) s.control = within(patch.control, 0, 1, s.control);
        if ("layoutOk" in patch) s.layoutSeen = patch.layoutOk && shotView.layout ? layoutKey(shotView.layout, shotView.layoutStamp) : null;
        if ("pick" in patch) {
          s.pick = patch.pick ? String(patch.pick) : null;
          s.checks = {};
        }
        if (patch.checks && typeof patch.checks === "object") {
          const given = patch.checks as Record<string, unknown>;
          s.checks = Object.fromEntries(
            f.mustHave.flatMap((m) => (given[m] === "ok" || given[m] === "wrong" ? [[m, given[m] as "ok" | "wrong"]] : []))
          );
        }
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "sheet") {
      const sheet = view.sheets.find((s) => s.file === body.file);
      if (!sheet) return NextResponse.json({ error: "Sheet not found" }, { status: 404 });
      updateFilm(id, slug, (f) => {
        f.sheets = [
          ...f.sheets.filter((s) => s.file !== sheet.file),
          { file: sheet.file, name: sheet.name, apply: text(patch.apply, 600) },
        ];
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "reference") {
      const frame = view.shots.flatMap((s) => s.takes).find((t) => t.kind === "frame" && t.file === body.file);
      const dir = filmDir(id, slug);
      if (!frame || !dir) return NextResponse.json({ error: "Frame not found" }, { status: 404 });
      const name = text(body.name, 60).trim();
      if (!name) return NextResponse.json({ error: "Give the reference a name" }, { status: 400 });
      const x = within(body.box?.x, 0, 0.95, 0);
      const y = within(body.box?.y, 0, 0.95, 0);
      const box = { x, y, w: within(body.box?.w, 0.05, 1 - x, 1 - x), h: within(body.box?.h, 0.05, 1 - y, 1 - y) };
      const file = nextSheetFile(dir, name);
      await cropPicture(resolveMediaPath(frame.path), path.join(dir, file), box);
      updateFilm(id, slug, (f) => {
        const copy = file.match(/-(\d+)\.png$/)?.[1];
        const taken = view.sheets.some((s) => s.name === name);
        f.sheets.push({ file, name: taken && copy ? `${name} ${copy}` : name, apply: text(body.apply, 600) });
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "lines" && Array.isArray(body.lines)) {
      const numbers = new Set(view.shots.map((s) => s.n));
      const lines = body.lines
        .slice(0, 100)
        .filter((l) => numbers.has(Number(l.shot)))
        .map((l, i): LabLine => ({
          id: text(l.id, 40) || `l${i + 1}`,
          shot: Number(l.shot),
          at: within(l.at, 0, 8, 0.3),
          speaker: l.speaker && l.speaker in SPEAKERS ? l.speaker : "narrator",
          text: text(l.text, 400),
        }));
      updateFilm(id, slug, (f) => {
        f.lines = lines;
      });
      return NextResponse.json({ ok: true });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong";
    return NextResponse.json({ error: message }, { status: err instanceof LabRequestError ? 409 : 400 });
  }
  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
