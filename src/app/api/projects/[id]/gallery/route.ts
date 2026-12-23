import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";
import { readFilm } from "@/lib/shot-lab";

export const runtime = "nodejs";

const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");

function resolveWorkerToken(): string {
  const envTok = (process.env.WORKER_API_TOKEN || "").trim();
  if (envTok) return envTok;
  try {
    const envPath = path.join(WORKSPACE_ROOT, ".env");
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
        const t = line.trim();
        if (t.startsWith("WORKER_API_TOKEN=")) {
          const v = t.slice("WORKER_API_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
          if (v) return v;
        }
      }
    }
  } catch {}
  try {
    const secPath = path.join(WORKSPACE_ROOT, "companion-gpu-worker", "companion_secrets.json");
    if (fs.existsSync(secPath)) {
      const parsed = JSON.parse(fs.readFileSync(secPath, "utf-8")) as { worker_token?: string };
      if (parsed.worker_token) return String(parsed.worker_token).trim();
    }
  } catch {}
  return "";
}

const MIME_MAP: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export interface UnifiedGalleryItem {
  id: string;
  title: string;
  category: "book_animation" | "explainers" | "shorts" | "labs" | "assets";
  sub: string;
  launchReady: boolean;
  aspectHint: "16:9" | "9:16";
  source: "local" | "cloud" | "hybrid";
  streamUrl: string;
  r2Key?: string;
  suggestedThumbR2Key?: string;
  localRelPath?: string;
  sizeMb: number;
  updatedAt: string;
}

function isAllowedLocalFile(absPath: string): boolean {
  const allowedRoots = [
    path.resolve(WORKSPACE_ROOT, "exports"),
    path.resolve(WORKSPACE_ROOT, "data", "projects"),
    path.resolve(WORKSPACE_ROOT, "companion-gpu-worker", "outputs"),
  ];
  return allowedRoots.some((root) => absPath.startsWith(root + path.sep));
}

function walkMp4AndJpg(dir: string, exts: string[], maxFiles = 120): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length > 0 && out.length < maxFiles) {
    const cur = stack.pop()!;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (ent.name.startsWith("_")) continue;
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && exts.includes(path.extname(ent.name).toLowerCase())) {
        try {
          if (fs.statSync(full).size > 15_000) out.push(full);
        } catch {}
      }
      if (out.length >= maxFiles) break;
    }
  }
  return out;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(req.url);

  // 1. Range-enabled local file streaming for Local Studio preview
  const streamRel = url.searchParams.get("stream");
  if (streamRel) {
    const cleanRel = streamRel.replace(/^\/+/, "").replace(/\.\./g, "");
    const absPath = path.resolve(WORKSPACE_ROOT, cleanRel);
    if (!isAllowedLocalFile(absPath) || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
      return NextResponse.json({ error: "File not found or not permitted" }, { status: 404 });
    }
    const stat = fs.statSync(absPath);
    const contentType = MIME_MAP[path.extname(absPath).toLowerCase()] || "application/octet-stream";
    const range = req.headers.get("range");
    if (range) {
      const m = range.match(/bytes=(\d+)-(\d*)/);
      if (m) {
        const start = Number(m[1]);
        const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
        const chunkSize = Math.max(0, end - start + 1);
        const fd = fs.openSync(absPath, "r");
        const buf = Buffer.alloc(chunkSize);
        fs.readSync(fd, buf, 0, chunkSize, start);
        fs.closeSync(fd);
        return new NextResponse(buf, {
          status: 206,
          headers: {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": String(chunkSize),
            "Content-Type": contentType,
            "Cache-Control": "no-store",
          },
        });
      }
    }
    return new NextResponse(fs.readFileSync(absPath), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      },
    });
  }

  // 2. Proxy Cloud Studio R2 object when previewing remote-only items inside Local Studio
  const r2ProxyKey = url.searchParams.get("r2Key");
  if (r2ProxyKey) {
    const token = resolveWorkerToken();
    if (!token) return NextResponse.json({ error: "Missing WORKER_API_TOKEN" }, { status: 401 });
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "User-Agent": "MovieTime-LocalStudio/2.10.33",
    };
    const range = req.headers.get("range");
    if (range) headers.Range = range;
    const up = await fetch(`${CLOUD_URL}/api/r2/object/${encodeURI(r2ProxyKey)}`, { headers, cache: "no-store" });
    return new NextResponse(up.body, {
      status: up.status,
      headers: {
        "Content-Type": up.headers.get("content-type") || "application/octet-stream",
        ...(up.headers.get("content-length") ? { "Content-Length": up.headers.get("content-length")! } : {}),
        ...(up.headers.get("content-range") ? { "Content-Range": up.headers.get("content-range")! } : {}),
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      },
    });
  }

  // 3. Build unified categorized catalog (Local Disk + Cloud Studio /api/gallery)
  const items: UnifiedGalleryItem[] = [];
  const seenR2 = new Set<string>();
  const apiBase = `/api/projects/${encodeURIComponent(id)}/gallery`;

  const pushLocal = (
    absPath: string,
    category: UnifiedGalleryItem["category"],
    sub: string,
    launchReady: boolean,
    aspectHint: "16:9" | "9:16",
    r2Key?: string,
    titleOverride?: string
  ) => {
    try {
      const st = fs.statSync(absPath);
      const rel = path.relative(WORKSPACE_ROOT, absPath).split(path.sep).join("/");
      const fn = path.basename(absPath);
      if (r2Key) seenR2.add(r2Key);
      items.push({
        id: `local:${rel}`,
        title: titleOverride || path.parse(fn).name.replace(/_/g, " "),
        category,
        sub,
        launchReady,
        aspectHint,
        source: r2Key ? "hybrid" : "local",
        streamUrl: `${apiBase}?stream=${encodeURIComponent(rel)}`,
        r2Key,
        localRelPath: rel,
        sizeMb: Number((st.size / (1024 * 1024)).toFixed(2)),
        updatedAt: new Date(st.mtimeMs).toISOString(),
      });
    } catch {}
  };

  // A. Book Animation Masters (Part VI + any exported release parts)
  const p6Master = path.join(WORKSPACE_ROOT, "exports", "part6_turin_turambar", "part6_turin_turambar_1080p_master.mp4");
  if (fs.existsSync(p6Master)) {
    pushLocal(
      p6Master,
      "book_animation",
      "masters",
      true,
      "16:9",
      `projects/${id}/youtube_release/part6/part6_turin_turambar_1080p_master.mp4`,
      "The Children of Húrin: The Tragedy of Túrin Turambar (Part VI)"
    );
  }
  const relRoot = path.join(WORKSPACE_ROOT, "data", "projects", id, "youtube_release");
  for (const p of walkMp4AndJpg(relRoot, [".mp4"], 40)) {
    const relFromRel = path.relative(relRoot, p).split(path.sep).join("/");
    if (relFromRel.includes("explainers/")) continue;
    if (relFromRel.includes("shorts/") || relFromRel.startsWith("global_shorts_kit/")) continue;
    const isP6Link = path.basename(p).includes("part6_turin_turambar");
    if (isP6Link && fs.existsSync(p6Master)) continue;
    pushLocal(p, "book_animation", "masters", true, "16:9", `projects/${id}/youtube_release/${relFromRel}`);
  }

  // B. Explainers (3 x 22-Min Masters)
  const expH3Root = path.join(WORKSPACE_ROOT, "exports", "explainers_h3");
  for (const p of walkMp4AndJpg(expH3Root, [".mp4"], 30)) {
    if (p.includes(`${path.sep}beats${path.sep}`)) continue;
    const fn = path.basename(p);
    if (fn.includes("short")) {
      pushLocal(p, "shorts", "hooks", true, "9:16", `projects/${id}/youtube_release/explainers/shorts/${fn}`);
    } else if (fn.includes("master")) {
      pushLocal(p, "explainers", "masters", true, "16:9", `projects/${id}/youtube_release/explainers/${fn}`);
    }
  }

  // C. Shorts (Part VI 9:16 + Global Multi-Language EN/ES/PT)
  const p6Shorts = path.join(WORKSPACE_ROOT, "exports", "part6_turin_turambar", "shorts");
  for (const p of walkMp4AndJpg(p6Shorts, [".mp4"], 20)) {
    const fn = path.basename(p);
    pushLocal(p, "shorts", "hooks", true, "9:16", `projects/${id}/youtube_release/part6/shorts/${fn}`);
  }
  const gsRoot = path.join(relRoot, "global_shorts_kit");
  for (const p of walkMp4AndJpg(gsRoot, [".mp4"], 80)) {
    const lang = path.basename(path.dirname(p));
    const fn = path.basename(p);
    pushLocal(p, "shorts", lang === "es" || lang === "pt" ? lang : "en", true, "9:16", `projects/${id}/shorts/${lang}/${fn}`);
  }

  // D. Workflow Labs (local outputs)
  const labOut = path.join(WORKSPACE_ROOT, "companion-gpu-worker", "outputs");
  for (const p of walkMp4AndJpg(labOut, [".mp4", ".png", ".jpg"], 30)) {
    pushLocal(p, "labs", "experiments", false, "16:9");
  }

  // Shot Lab films and takes. The depth guides are left out, because they are only an input for a render.
  const labFilms = path.join(WORKSPACE_ROOT, "data", "projects", id, "motion_guides");
  const labFiles = walkMp4AndJpg(labFilms, [".mp4"], 400)
    .filter((p) => !/depth/i.test(path.basename(p)))
    .map((p) => ({ p, mtime: fs.statSync(p).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, 60);
  for (const { p } of labFiles) {
    const folder = path.relative(labFilms, p).split(path.sep)[0];
    const film = readFilm(id, folder);
    const vertical = film ? film.height > film.width : false;
    const name = path.parse(p).name.replace(/_/g, " ");
    const key = `projects/${id}/motion_guides/${path.relative(labFilms, p).split(path.sep).join("/")}`;
    pushLocal(p, "labs", "experiments", false, vertical ? "9:16" : "16:9", undefined, `${film?.title || folder}: ${name}`);
    seenR2.add(key);
  }

  // E. Recent 1080p Muxed Shots (limited to top 36 so Launch remains instant)
  const vidDir = path.join(WORKSPACE_ROOT, "data", "projects", id, "videos");
  if (fs.existsSync(vidDir)) {
    const shots = fs
      .readdirSync(vidDir)
      .filter((f) => f.startsWith("shot_") && f.endsWith(".mp4"))
      .map((f) => {
        const full = path.join(vidDir, f);
        return { full, mtime: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 36);
    for (const s of shots) {
      pushLocal(s.full, "book_animation", "shots", false, "16:9", `projects/${id}/videos/${path.basename(s.full)}`);
    }
  }

  // 4. Merge Cloud Studio Categorized Gallery items
  const token = resolveWorkerToken();
  if (token) {
    try {
      const cRes = await fetch(`${CLOUD_URL}/api/gallery?brand=${encodeURIComponent(id)}&category=all&limit=260`, {
        headers: { Authorization: `Bearer ${token}`, "User-Agent": "MovieTime-LocalStudio/2.10.33" },
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      });
      if (cRes.ok) {
        const cData = (await cRes.json()) as { items?: Array<Record<string, unknown>> };
        for (const cm of cData.items || []) {
          const r2Key = String(cm.r2_key || "");
          if (!r2Key) continue;
          const gCat = String(cm.gallery_category || "assets") as UnifiedGalleryItem["category"];
          const gSub = String(cm.gallery_sub || "other");
          const existing = items.find((x) => x.r2Key === r2Key);
          if (existing) {
            existing.category = gCat;
            existing.sub = gSub;
            existing.launchReady = Boolean(cm.launch_ready);
            if (cm.suggested_thumb_r2_key) existing.suggestedThumbR2Key = String(cm.suggested_thumb_r2_key);
            continue;
          }
          if (seenR2.has(r2Key)) continue;
          seenR2.add(r2Key);
          items.push({
            id: `cloud:${r2Key}`,
            title: String(cm.title || path.basename(r2Key)),
            category: gCat,
            sub: gSub,
            launchReady: Boolean(cm.launch_ready),
            aspectHint: cm.aspect_hint === "9:16" ? "9:16" : "16:9",
            source: "cloud",
            streamUrl: `${apiBase}?r2Key=${encodeURIComponent(r2Key)}`,
            r2Key,
            suggestedThumbR2Key: cm.suggested_thumb_r2_key ? String(cm.suggested_thumb_r2_key) : undefined,
            sizeMb: Number((Number(cm.size_bytes || 0) / (1024 * 1024)).toFixed(2)),
            updatedAt: String(cm.created_at || new Date().toISOString()),
          });
        }
      }
    } catch {}
  }

  items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return NextResponse.json({ ok: true, projectId: id, count: items.length, items });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await context.params;
  const token = resolveWorkerToken();
  if (!token) {
    return NextResponse.json({ ok: false, error: "WORKER_API_TOKEN not configured." }, { status: 400 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    action?: "push_youtube" | "move_category";
    r2Key?: string;
    title?: string;
    thumbnailR2Key?: string;
    category?: string;
    privacy?: string;
  };
  if (body.action === "move_category" && body.r2Key) {
    const r = await fetch(`${CLOUD_URL}/api/media/category`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "MovieTime-LocalStudio/2.10.33" },
      body: JSON.stringify({ r2Key: body.r2Key, category: body.category || "auto" }),
    });
    const d = await r.json();
    return NextResponse.json(d, { status: r.status });
  }
  if (body.action === "push_youtube" && body.r2Key) {
    const r = await fetch(`${CLOUD_URL}/api/youtube/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "MovieTime-LocalStudio/2.10.33" },
      body: JSON.stringify({
        brandId: "chronicles_of_arda",
        r2Key: body.r2Key,
        title: (body.title || "Chronicles of Arda").slice(0, 100),
        privacy: body.privacy || "public",
        thumbnailR2Key: body.thumbnailR2Key || "",
      }),
    });
    const d = await r.json();
    return NextResponse.json(d, { status: r.status });
  }
  return NextResponse.json({ ok: false, error: "Unsupported gallery action" }, { status: 400 });
}
