import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { getProjectBundle } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";
import {
  EXPLAINER_LANGUAGES,
  VIRAL_EXPLAINER_BLUEPRINTS,
  type ExplainerBlueprintSegment,
} from "@/lib/explainer-blueprints";

export const runtime = "nodejs";
export const maxDuration = 300;

const execFileAsync = promisify(execFile);

interface ExplainerRecipe {
  id: string;
  mode: "book_summary" | "character" | "location" | "prop" | "blueprint";
  category?: "documentary" | "lotr_bridge" | "global_short";
  title: string;
  subtitle: string;
  targetId?: string;
  matchedShotCount: number;
  estimatedSourceMin: number;
  suggestedDurationMin: number;
  format?: "16x9" | "9x16";
  debateQuestion?: string;
  tags?: string[];
  segments?: ExplainerBlueprintSegment[];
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

  // 1. Pre-built Viral Documentaries & Mainstream LOTR Bridges (Sprint 1 Growth Engine)
  const recipes: ExplainerRecipe[] = VIRAL_EXPLAINER_BLUEPRINTS.map((bp) => ({
    id: bp.id,
    mode: "blueprint",
    category: bp.category,
    title: bp.title,
    subtitle: bp.subtitle,
    matchedShotCount: readyShots.length,
    estimatedSourceMin: totalReadyMin,
    suggestedDurationMin: bp.suggestedDurationMin,
    format: bp.format,
    debateQuestion: bp.debateQuestion,
    tags: bp.tags,
    segments: bp.segments,
  }));

  // 2. Dynamic Book Summary + Cast / Realm / Relic Recipes from PostgreSQL
  recipes.push({
    id: "book_summary",
    mode: "book_summary",
    title: `${projectTitle} — Complete Book Explained`,
    subtitle:
      "Full narrative arc, themes, eras & key turning points reusing your best Hero Motion B-roll",
    matchedShotCount: readyShots.length,
    estimatedSourceMin: totalReadyMin,
    suggestedDurationMin: 25,
    format: "16x9",
  });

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
      format: "16x9",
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
      format: "16x9",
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
      format: "16x9",
    });
  }

  // Scan built explainers + metadata JSONs
  const expDir = path.join(DATA_ROOT, "projects", id, "youtube_release", "explainers");
  const built: Array<{
    slug: string;
    title: string;
    lang?: string;
    format?: string;
    durationSec?: number;
    mp4Path: string;
    srtPath?: string;
    metadataPath?: string;
    description?: string;
    pinnedComment?: string;
    sizeMb: number;
    createdAt: string;
  }> = [];

  if (fs.existsSync(expDir)) {
    for (const f of fs
      .readdirSync(expDir)
      .filter((x) => x.endsWith(".mp4") && !x.startsWith("_"))
      .sort()
      .reverse()) {
      const abs = path.join(expDir, f);
      const st = fs.statSync(abs);
      const slug = f.replace(/\.mp4$/, "");
      const srtName = `${slug}.srt`;
      const metaName = `${slug}_youtube_metadata.json`;
      let meta: Record<string, unknown> = {};
      const metaAbs = path.join(expDir, metaName);
      if (fs.existsSync(metaAbs)) {
        try {
          meta = JSON.parse(fs.readFileSync(metaAbs, "utf8")) as Record<string, unknown>;
        } catch {
          meta = {};
        }
      }
      built.push({
        slug,
        title: (typeof meta.title === "string" && meta.title) || slug.replace(/_/g, " "),
        lang: typeof meta.lang === "string" ? meta.lang : "en-gb",
        format: typeof meta.format === "string" ? meta.format : "16x9",
        durationSec: typeof meta.durationSec === "number" ? meta.durationSec : undefined,
        mp4Path: `projects/${id}/youtube_release/explainers/${f}`,
        srtPath: fs.existsSync(path.join(expDir, srtName))
          ? `projects/${id}/youtube_release/explainers/${srtName}`
          : undefined,
        metadataPath: fs.existsSync(metaAbs)
          ? `projects/${id}/youtube_release/explainers/${metaName}`
          : undefined,
        description: typeof meta.description === "string" ? meta.description : undefined,
        pinnedComment: typeof meta.pinnedComment === "string" ? meta.pinnedComment : undefined,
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
    languages: EXPLAINER_LANGUAGES,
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
    mode?: "book_summary" | "character" | "location" | "prop" | "blueprint" | "custom";
    targetId?: string;
    script?: string;
    segments?: ExplainerBlueprintSegment[];
    voiceId?: string;
    voiceProvider?: "auto" | "elevenlabs";
    elevenlabsApiKey?: string;
    avatarProvider?: "none" | "heygen" | "local_portrait";
    avatarId?: string;
    avatarLayout?: "pip_circle" | "split_host";
    heygenApiKey?: string;
    lang?: string;
    format?: "16x9" | "9x16";
    enableMusic?: boolean;
    foleyPreset?: "valinor_harp" | "rain_hearth" | "battle_wind" | "none";
    debateQuestion?: string;
    tags?: string[];
  };

  if (!body.title?.trim() || (!body.script?.trim() && (!body.segments || body.segments.length === 0))) {
    return NextResponse.json(
      { error: "title and either script or segments are required" },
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
      fs.existsSync(path.join(DATA_ROOT, s.videoPath!))
  );

  let matched = allShots;
  if (body.mode === "character" && body.targetId) {
    const m = allShots.filter((s) => (s.characterIds || []).includes(body.targetId!));
    if (m.length >= 2) matched = [...m, ...allShots.filter((s) => !m.includes(s))];
  } else if (body.mode === "location" && body.targetId) {
    const m = allShots.filter((s) => s.locationId === body.targetId);
    if (m.length >= 2) matched = [...m, ...allShots.filter((s) => !m.includes(s))];
  } else if (body.mode === "prop" && body.targetId) {
    const m = allShots.filter((s) => (s.propIds || []).includes(body.targetId!));
    if (m.length >= 2) matched = [...m, ...allShots.filter((s) => !m.includes(s))];
  }

  const lang = (body.lang || "en-gb").toLowerCase();
  const fmt = body.format === "9x16" ? "9x16" : "16x9";
  const langSuffix = lang === "en-gb" ? "" : `_${lang.replace(/[^a-z0-9]/g, "")}`;
  const fmtSuffix = fmt === "9x16" ? "_short" : "";
  const slug =
    body.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 48) +
    langSuffix +
    fmtSuffix;

  const expDir = path.join(DATA_ROOT, "projects", id, "youtube_release", "explainers");
  fs.mkdirSync(expDir, { recursive: true });

  const specPath = path.join(expDir, `_${slug}_spec.json`);
  const spec = {
    title: body.title.trim(),
    slug,
    outDir: expDir,
    lang,
    voice: body.voiceId || undefined,
    voiceProvider: body.voiceProvider || "auto",
    elevenlabsApiKey: body.elevenlabsApiKey || undefined,
    avatarProvider: body.avatarProvider || "none",
    avatarId: body.avatarId || undefined,
    avatarLayout: body.avatarLayout || "pip_circle",
    heygenApiKey: body.heygenApiKey || undefined,
    format: fmt,
    enableMusic: body.enableMusic !== false,
    foleyPreset: body.foleyPreset || "valinor_harp",
    debateQuestion: body.debateQuestion,
    tags: body.tags,
    sourceClips:
      body.mode === "blueprint"
        ? []
        : matched.slice(0, 40).map((s) => path.join(DATA_ROOT, s.videoPath!)),
    segments: body.segments,
    script: body.script,
  };
  fs.writeFileSync(specPath, JSON.stringify(spec, null, 2), "utf8");

  const workspaceRoot = process.cwd();
  const pyBin = path.join(workspaceRoot, "local_engines", "kokoro-venv", "bin", "python3");
  const engineScript = path.join(workspaceRoot, "scripts", "explainer_studio_engine.py");

  try {
    const { stdout } = await execFileAsync(pyBin, [engineScript, "--spec", specPath], {
      maxBuffer: 10 * 1024 * 1024,
      timeout: 290_000,
    });
    fs.rmSync(specPath, { force: true });
    const parsed = JSON.parse(stdout.trim().split("\n").pop() || "{}") as {
      durationSec?: number;
      slug?: string;
    };
    return NextResponse.json({
      ok: true,
      slug: parsed.slug || slug,
      mp4Path: `projects/${id}/youtube_release/explainers/${slug}.mp4`,
      srtPath: `projects/${id}/youtube_release/explainers/${slug}.srt`,
      metadataPath: `projects/${id}/youtube_release/explainers/${slug}_youtube_metadata.json`,
      durationSec: parsed.durationSec || 0,
    });
  } catch (err) {
    fs.rmSync(specPath, { force: true });
    const msg = err instanceof Error ? err.message : "Explainer render failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
