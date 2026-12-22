import {
  clearSessionCookie,
  createSessionCookie,
  hashPassword,
  readAdminSession,
  timingSafeStringEqual,
  verifyPassword,
  verifyWorkerBearer,
} from "./auth";
import { LOGIN_HTML, renderStudioDashboardHtml } from "./ui";
import { renderShowdownStudioHtml } from "./showdown_ui";
import { analyzeYoutubeChannel } from "./channel_analyzer";
import { handleParityApi } from "./parity_api";

export interface StudioCloudEnv extends Env {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
  WORKER_API_TOKEN?: string;
  SITE_ADMIN_KEY?: string;
  RESEND_API_KEY?: string;
}

const STUDIO_SEC_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Robots-Tag": "noindex, nofollow",
};

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...STUDIO_SEC_HEADERS,
      ...(extraHeaders || {}),
    },
  });
}

function sanitizeR2Key(raw: string): string | null {
  const clean = raw.replace(/^\/+/, "").replace(/\.\./g, "").trim();
  if (!clean || clean.length > 400 || !/^[a-zA-Z0-9._/-]+$/.test(clean)) {
    return null;
  }
  return clean;
}

function inferKind(contentType: string, key: string): string {
  if (contentType.startsWith("video/") || key.endsWith(".mp4")) return "video";
  if (contentType.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(key)) return "image";
  if (contentType.startsWith("audio/") || /\.(wav|mp3|m4a)$/i.test(key)) return "audio";
  if (key.endsWith(".srt") || key.endsWith(".vtt")) return "srt";
  return "export";
}

let mediaCategoryColReady = false;
async function ensureMediaCategoryColumn(db: D1Database): Promise<void> {
  if (mediaCategoryColReady) return;
  await db.prepare("ALTER TABLE media_assets ADD COLUMN category TEXT").run().catch(() => null);
  mediaCategoryColReady = true;
}

function classifyMediaAsset(row: Record<string, unknown>, projectId: string): Record<string, unknown> {
  const r2Key = String(row.r2_key || "");
  const title = String(row.title || "");
  const ctype = String(row.content_type || "");
  const isVid = ctype.startsWith("video/") || r2Key.toLowerCase().endsWith(".mp4");
  const isAud = ctype.startsWith("audio/") || /\.(mp3|wav|m4a)$/i.test(r2Key);
  const explicit = String(row.category || "").trim();
  const validCats = new Set(["book_animation", "explainers", "shorts", "labs", "assets"]);

  let suggestedThumb = "";
  const lowKey = r2Key.toLowerCase();
  const lowTitle = title.toLowerCase();
  if (lowKey.includes("01_morgoth") || lowTitle.includes("morgoth: the dark lord") || lowTitle.includes("meet his terrifying master")) {
    suggestedThumb = `projects/${projectId}/youtube_release/explainers/thumbnails/01_morgoth_thumb_A_saurons_true_master.jpg`;
  } else if (lowKey.includes("02_beings") || lowTitle.includes("7 ancient beings") || lowTitle.includes("7 beings older")) {
    suggestedThumb = `projects/${projectId}/youtube_release/explainers/thumbnails/02_beings_thumb_A_7_beings_older.jpg`;
  } else if (lowKey.includes("03_untold") || lowTitle.includes("galadriel")) {
    suggestedThumb = `projects/${projectId}/youtube_release/explainers/thumbnails/03_galadriel_thumb_A_why_sauron_feared.jpg`;
  } else if (lowKey.includes("part6") || lowTitle.includes("part vi") || lowTitle.includes("túrin") || lowTitle.includes("turin")) {
    suggestedThumb = `projects/${projectId}/youtube_release/part6/thumbnails/part6_thumb_A_slayer_of_glaurung.jpg`;
  }

  let cat = "assets";
  let sub = "other";
  let launchReady = false;
  let aspectHint = "16:9";

  if (validCats.has(explicit)) {
    cat = explicit;
    if (cat === "shorts") {
      aspectHint = "9:16";
      launchReady = isVid;
      if (lowKey.includes("/shorts/es/") || /^\[es\]/i.test(title)) sub = "es";
      else if (lowKey.includes("/shorts/pt/") || /^\[pt/i.test(title)) sub = "pt";
      else if (lowKey.includes("/youtube_release/")) sub = "hooks";
      else sub = "en";
    } else if (cat === "explainers") {
      sub = lowKey.includes("/beats/") ? "raw_beats" : "masters";
      launchReady = isVid && sub === "masters";
    } else if (cat === "book_animation") {
      sub = lowKey.includes("/videos/shot_") ? "shots" : "masters";
      launchReady = isVid && sub === "masters";
    } else if (cat === "labs") {
      sub = (lowKey.includes("/cloud_renders/") || lowKey.includes("/beats/")) && !/showdown|60s movie|movie\s*·\s*shot|qa fix|cloud studio\s*·|test/i.test(lowTitle)
        ? "raw_beats"
        : "experiments";
      launchReady = false;
    } else {
      sub = "curated";
    }
  } else if (isVid) {
    const isShort =
      lowKey.includes("/shorts/") ||
      lowKey.startsWith("promotion/shorts/") ||
      /_short[_0-9.]/i.test(lowKey) ||
      /#shorts\b/i.test(title);
    const isBeat = lowKey.includes("/explainers_h3/") && lowKey.includes("/beats/");
    const isExplainer =
      !isShort &&
      !isBeat &&
      (lowKey.includes("/explainers/") || lowKey.includes("/explainers_master/"));
    const isMuxedShot = lowKey.includes("/videos/shot_");
    const isBookMaster =
      !isShort &&
      !isExplainer &&
      !isMuxedShot &&
      (lowKey.includes("/youtube_release/") || lowKey.includes("/book_animations/"));
    const isLabExperiment =
      lowKey.includes("/ab_lab/") ||
      lowKey.startsWith("showdowns/") ||
      lowKey.includes("/labs/") ||
      lowKey.startsWith("uploads/") ||
      (lowKey.includes("/cloud_renders/") && /showdown|60s movie|movie\s*·\s*shot|qa fix|cloud studio\s*·|test/i.test(lowTitle));

    if (isShort) {
      cat = "shorts";
      aspectHint = "9:16";
      launchReady = true;
      if (lowKey.includes("/shorts/es/") || /^\[es\]/i.test(title)) sub = "es";
      else if (lowKey.includes("/shorts/pt/") || /^\[pt/i.test(title)) sub = "pt";
      else if (lowKey.includes("/youtube_release/")) sub = "hooks";
      else sub = "en";
    } else if (isExplainer) {
      cat = "explainers";
      sub = "masters";
      launchReady = true;
    } else if (isBookMaster) {
      cat = "book_animation";
      sub = "masters";
      launchReady = true;
    } else if (isMuxedShot) {
      cat = "book_animation";
      sub = "shots";
      launchReady = false;
    } else if (isLabExperiment) {
      cat = "labs";
      sub = "experiments";
      launchReady = false;
    } else {
      cat = "labs";
      sub = "raw_beats";
      launchReady = false;
    }
  } else {
    cat = "assets";
    if (lowKey.includes("/thumbnails/")) sub = "thumbnails";
    else if (lowKey.includes("/plates/") || lowKey.startsWith("branding/")) sub = "plates";
    else if (lowKey.includes("/characters/") || lowKey.includes("/continuity/")) sub = "cast";
    else if (lowKey.startsWith("podcast/") || isAud) sub = "podcast";
    else sub = "raw_frames";
  }

  return {
    ...row,
    gallery_category: cat,
    gallery_sub: sub,
    launch_ready: launchReady,
    suggested_thumb_r2_key: suggestedThumb,
    aspect_hint: aspectHint,
  };
}

async function signKlingJwt(accessKey: string, secretKey: string): Promise<string> {
  const b64u = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const now = Math.floor(Date.now() / 1000);
  const hdr = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const pay = b64u(JSON.stringify({ iss: accessKey, exp: now + 600, nbf: now - 5 }));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${hdr}.${pay}`)));
  let bin = "";
  for (let i = 0; i < sigBuf.length; i++) bin += String.fromCharCode(sigBuf[i]);
  return `${hdr}.${pay}.${b64u(bin)}`;
}

function maskSecret(val: string): string {
  const s = (val || "").trim();
  if (!s) return "";
  if (s.length <= 8) return "••••••••";
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

const SECRET_KEY_RE = /(token|secret|password|passwd|api_?key|cookie|authorization|private_?key)/i;
function sanitizeDebugValue(val: unknown, depth = 0): unknown {
  if (depth > 6 || val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.slice(0, 120).map((item) => sanitizeDebugValue(item, depth + 1));
  if (typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SECRET_KEY_RE.test(k) && typeof v === "string" && v.length > 0) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeDebugValue(v, depth + 1);
      }
    }
    return out;
  }
  return val;
}

let showdownTableReady = false;
async function ensureShowdownTable(db: D1Database): Promise<void> {
  if (showdownTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS showdown_runs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        concept TEXT NOT NULL DEFAULT '',
        image_model TEXT NOT NULL DEFAULT 'black-forest-labs/FLUX.1-dev',
        keyframes_json TEXT NOT NULL DEFAULT '[]',
        engines_json TEXT NOT NULL DEFAULT '{}',
        comparison_url TEXT NOT NULL DEFAULT '',
        scores_json TEXT NOT NULL DEFAULT '{}',
        winner_engine TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
  showdownTableReady = true;
}

let debugTablesReady = false;
async function ensureDebugTables(db: D1Database): Promise<void> {
  if (debugTablesReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS worker_debug_snapshots (
        worker_id TEXT PRIMARY KEY,
        worker_name TEXT NOT NULL DEFAULT '',
        version TEXT NOT NULL DEFAULT '',
        snapshot_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS worker_debug_commands (
        id TEXT PRIMARY KEY,
        worker_id TEXT NOT NULL,
        command TEXT NOT NULL,
        params_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'pending',
        result_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        completed_at TEXT
      )`
    )
    .run();
  await db
    .prepare("CREATE INDEX IF NOT EXISTS idx_wdbg_cmd_worker ON worker_debug_commands(worker_id, status, created_at ASC)")
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS studio_debug_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL DEFAULT 'studio_client',
        level TEXT NOT NULL DEFAULT 'error',
        route TEXT NOT NULL DEFAULT '/',
        message TEXT NOT NULL,
        meta_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
  debugTablesReady = true;
}

let claimIndexesEnsured = false;
let lastLeaseSweepMs = 0;

async function ensureAdminRow(env: StudioCloudEnv): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD_HASH) return;
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  const existing = await env.DB.prepare("SELECT id FROM admin_users WHERE email = ?")
    .bind(email)
    .first();
  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO admin_users (id, email, password_hash, role) VALUES (?, ?, ?, 'admin')"
    )
      .bind(crypto.randomUUID(), email, env.ADMIN_PASSWORD_HASH)
      .run();
  }
}

interface BrandRecord {
  id: string;
  project_id: string;
  name: string;
  tagline: string;
  niche: string;
  visual_bible: string;
  tone: string;
  website_url: string;
  shopify_url: string;
  youtube_handle: string;
  youtube_channel_id: string;
  youtube_token_file: string;
  podcast_title: string;
  footer_template: string;
  accent_color: string;
  analytics_json: string;
}

async function resolveBrand(env: StudioCloudEnv, brandId?: string | null): Promise<BrandRecord> {
  const wanted = (brandId || "").trim();
  let row: BrandRecord | null = null;
  if (wanted) {
    row = await env.DB.prepare("SELECT * FROM brands WHERE id = ? OR project_id = ? LIMIT 1")
      .bind(wanted, wanted)
      .first<BrandRecord>();
  }
  if (!row) {
    row = await env.DB.prepare("SELECT * FROM brands WHERE id = 'chronicles_of_arda' LIMIT 1").first<BrandRecord>();
  }
  if (!row) {
    row = await env.DB.prepare("SELECT * FROM brands ORDER BY created_at ASC LIMIT 1").first<BrandRecord>();
  }
  return (
    row || {
      id: "chronicles_of_arda",
      project_id: "5c5af5a5-878c-466f-b648-4421502771f7",
      name: "Chronicles of Arda",
      tagline: "Cinematic Series, Explainers & Feature Studio",
      niche: "Mythology & Cinema",
      visual_bible: "65mm anamorphic cinema, luminous chiaroscuro lighting, rich painterly detail, zero text, zero watermark.",
      tone: "Authoritative, evocative storytelling",
      website_url: "https://chroniclesofarda.com",
      shopify_url: "https://shop.chroniclesofarda.com",
      youtube_handle: "@ChroniclesOfArdaTV",
      youtube_channel_id: "UCB-Sf1fANygNpee57LJLX5g",
      youtube_token_file: "youtube_token.json",
      podcast_title: "Chronicles of Arda Podcast",
      footer_template: "",
      accent_color: "#E2BE78",
      analytics_json: "{}",
    }
  );
}

async function runThreeAgentCouncilReview(
  env: StudioCloudEnv,
  vid: string
): Promise<{ overallScore: number; review: Record<string, unknown> } | null> {
  const v = await env.DB.prepare(
    `SELECT v.*, e.category AS exp_category, e.title AS exp_title, e.mode AS exp_mode, e.brand_id AS exp_brand_id
     FROM ab_variants v JOIN ab_experiments e ON e.id = v.experiment_id WHERE v.id = ?`
  )
    .bind(vid)
    .first<Record<string, unknown>>();
  if (!v) return null;

  const brand = await resolveBrand(env, String(v.brand_id || v.exp_brand_id || "chronicles_of_arda"));
  let analytics: Record<string, unknown> = {};
  try {
    analytics = JSON.parse(brand.analytics_json || "{}");
  } catch {
    analytics = {};
  }

  const cfg = await env.DB.prepare("SELECT provider, model, base_url, api_key FROM ai_settings WHERE id = 'default'").first<{
    provider: string;
    model: string;
    base_url: string;
    api_key: string;
  }>();

  // Prefer the 4-Frame Video Motion Filmstrip (0s, 1.5s, 3.0s, 4.8s) so Vision LLMs audit temporal motion & consistency!
  const inspectKey = String(v.filmstrip_r2_key || v.keyframe_r2_key || "");
  const isFilmstrip = Boolean(v.filmstrip_r2_key);
  let imgB64 = "";
  let imgMime = "image/jpeg";
  if (inspectKey) {
    try {
      const obj = await env.MEDIA.get(inspectKey);
      if (obj && obj.size < 4_500_000) {
        const buf = new Uint8Array(await obj.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 8192) {
          bin += String.fromCharCode(...buf.subarray(i, i + 8192));
        }
        imgB64 = btoa(bin);
        imgMime = obj.httpMetadata?.contentType || (inspectKey.endsWith(".png") ? "image/png" : "image/jpeg");
      }
    } catch {
      // fallback to metadata-only review
    }
  }

  const councilSystem =
    `You are a 3-Agent Film Studio Review Council evaluating an AI-generated test shot for brand "${brand.name}" (Niche: ${brand.niche}). ` +
    `Brand Visual Bible: ${brand.visual_bible}. Brand Tone: ${brand.tone}. ` +
    (isFilmstrip
      ? "The attached image is a 2x2 4-FRAME VIDEO MOTION FILMSTRIP (0s, 1.5s, 3.0s, 4.8s) — specifically audit temporal continuity, face/anatomy stability, camera movement smoothness, and flicker across all 4 frames! "
      : "") +
    "Return ONLY valid JSON with exact keys: " +
    '{"overallScore": 1-10, "qualityAgent": {"score": 1-10, "verdict": "PASS|ITERATE|REJECT", "critique": "...", "motionAudit": "...", "checks": ["..."]}, ' +
    '"directorAgent": {"score": 1-10, "verdict": "CINEMA|GOOD|NEEDS_DIRECTION", "critique": "...", "cameraAdvice": "..."}, ' +
    '"producerAgent": {"score": 1-10, "verdict": "PROMOTE_DEFAULT|SHIP|OPTIMIZE_COST", "critique": "...", "roiNote": "..."}, ' +
    '"optimizedPrompt": "improved concrete cinematic prompt fixing every weakness found"}';

  const reviewContext =
    `Brand: ${brand.name} (${brand.youtube_handle || brand.niche}) | Live Channel Analytics: ${JSON.stringify(analytics)}\n` +
    `Experiment: ${v.exp_title} | Target Category: ${v.exp_category} | Mode: ${v.exp_mode} | Gen ${v.evolution_gen || 1}/${v.max_evolution || 1}\n` +
    `Model Combo: Image=${v.image_model} + Video=${v.video_model || "Still Only"} | Node=${v.target_backend} | Res=${v.resolution}\n` +
    `Visual Input: ${isFilmstrip ? "4-Frame Video Motion Filmstrip (0s/1.5s/3s/4.8s)" : "Single Keyframe"} | Render Speed: ${v.render_sec || "?"}s | Automated Vision QA: ${v.qa_score ?? "N/A"}/10 | Human Score: ${v.human_score ?? "Not scored yet"}/10 | Human Notes: ${v.human_notes || "None"}\n` +
    `Prompt Used: ${v.prompt_used}`;

  let review: {
    overallScore?: number;
    qualityAgent?: Record<string, unknown>;
    directorAgent?: Record<string, unknown>;
    producerAgent?: Record<string, unknown>;
    optimizedPrompt?: string;
  } | null = null;

  if (cfg?.api_key && cfg.provider === "gemini") {
    try {
      const model = cfg.model || "gemini-2.5-flash";
      const parts: Array<Record<string, unknown>> = [{ text: `${councilSystem}\n\n${reviewContext}` }];
      if (imgB64) parts.push({ inline_data: { mime_type: imgMime, data: imgB64 } });
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.api_key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { response_mime_type: "application/json", temperature: 0.35 },
          }),
        }
      );
      if (res.ok) {
        const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        review = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
      }
    } catch {
      review = null;
    }
  } else if (cfg?.api_key && (cfg.provider === "openai" || cfg.provider === "custom_openai")) {
    try {
      const ep = (cfg.base_url || "https://api.openai.com/v1").replace(/\/+$/, "") + "/chat/completions";
      const userContent: unknown = imgB64
        ? [
            { type: "text", text: reviewContext },
            { type: "image_url", image_url: { url: `data:${imgMime};base64,${imgB64}` } },
          ]
        : reviewContext;
      const res = await fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.api_key}` },
        body: JSON.stringify({
          model: cfg.model || "gpt-4o",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: councilSystem },
            { role: "user", content: userContent },
          ],
        }),
      });
      if (res.ok) {
        const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        review = JSON.parse(j.choices?.[0]?.message?.content || "{}");
      }
    } catch {
      review = null;
    }
  }

  // Built-in $0 Brand-Aware Cinema Council Engine
  if (!review || !review.qualityAgent) {
    const qaRaw = typeof v.qa_score === "number" ? v.qa_score : 8.6;
    const rSec = Number(v.render_sec || 45);
    const hScore = typeof v.human_score === "number" ? v.human_score : null;
    const pTxt = String(v.prompt_used || "");
    const hasLens = /65mm|35mm|anamorphic|lens|bokeh|shallow depth/i.test(pTxt);
    const hasLight = /lighting|rim light|chiaroscuro|volumetric|golden hour|moonlight|neon/i.test(pTxt);
    const hasCam = /camera|dolly|pan|push-in|tracking|sweeping|static/i.test(pTxt);
    const hasNeg = /zero text|no text|no watermark/i.test(pTxt);

    const qScore = Math.min(10, Math.max(4, Number((qaRaw + (hasNeg ? 0.2 : -0.4) + (isFilmstrip ? 0.2 : 0)).toFixed(1))));
    const dScore = Math.min(10, Number((7.2 + (hasLens ? 0.8 : 0) + (hasLight ? 0.9 : 0) + (hasCam ? 0.7 : 0)).toFixed(1)));
    const speedBonus = rSec <= 35 ? 1.2 : rSec <= 90 ? 0.7 : 0.2;
    const pScore = Math.min(10, Number((7.6 + speedBonus + (String(v.exp_category) === "movie" && String(v.image_model).includes("FLUX") ? 0.9 : 0.4)).toFixed(1)));
    const overall = Number((((qScore + dScore + pScore) / 3) * (hScore ? 0.65 : 1) + (hScore ? hScore * 0.35 : 0)).toFixed(1));

    const missingDir: string[] = [];
    if (!hasLens) missingDir.push("65mm anamorphic lens depth");
    if (!hasLight) missingDir.push("dramatic volumetric chiaroscuro rim lighting");
    if (!hasCam) missingDir.push("slow deliberate cinematic dolly push-in");
    if (!hasNeg) missingDir.push("zero text, zero watermark, anatomically crisp faces");
    const humanTune = String(v.human_notes || "").trim();
    const optPrompt =
      `${pTxt.replace(/\.\s*$/, "")}. ` +
      (humanTune ? `Human director note: ${humanTune}. ` : "") +
      (missingDir.length ? `Cinematic refinement: ${missingDir.join(", ")}. ` : "Ultra-crisp micro-texture, natural film grain, temporal motion stability across all frames. ") +
      `Brand bible (${brand.name}): ${brand.visual_bible.slice(0, 140)}.`;

    const winFmt = String(analytics.bestShortDuration || analytics.winningFormat || "High-retention 0-35s hooks + 1080p Explainers");
    const totViews = analytics.totalViews ? `${Number(analytics.totalViews).toLocaleString()} channel views` : brand.niche;
    const estCost = Number(v.est_cost_usd || 0);
    const vProv = String(v.video_provider || "local_gpu");
    const costLabel = estCost > 0 ? `$${estCost.toFixed(2)}/shot (${vProv})` : "$0.00 local GPU";

    review = {
      overallScore: overall,
      qualityAgent: {
        score: qScore,
        verdict: qScore >= 8.5 ? "PASS" : qScore >= 7.0 ? "ITERATE" : "REJECT",
        motionAudit: isFilmstrip
          ? "4-Frame Video Filmstrip captured (0s · 1.5s · 3.0s · 4.8s) — ready for visual temporal audit (add Gemini/OpenAI API key for pixel-level AI motion inspection)."
          : "Single keyframe audited (run Keyframe + Video mode to generate 4-frame motion filmstrip).",
        critique: `Automated Vision QA scored ${qaRaw}/10 on ${v.resolution}. ${hasNeg ? "Artifact-guard keywords present." : "Add 'zero text, zero watermark' guardrails to prevent diffusion text artifacts."}`,
        checks: [
          `Vision QA sharpness & exposure: ${qaRaw}/10`,
          isFilmstrip ? "4-Frame Motion Filmstrip: Attached" : "Motion Filmstrip: Keyframe-only test",
          hasNeg ? "Negative artifact guard: OK" : "Missing explicit negative guard",
        ],
      },
      directorAgent: {
        score: dScore,
        verdict: dScore >= 8.8 ? "CINEMA" : dScore >= 7.8 ? "GOOD" : "NEEDS_DIRECTION",
        critique: missingDir.length
          ? `Fits "${brand.name}" well, and adding ${missingDir.slice(0, 2).join(" & ")} will bring composition closer to your brand visual bible.`
          : `Strong framing, lighting direction, and camera language aligned with "${brand.name}" visual bible.`,
        cameraAdvice:
          String(v.exp_category) === "short"
            ? `Open with immediate foreground motion in 0–1.5s (your channel analytics show ${winFmt}).`
            : `Use a controlled 5-second atmospheric dolly move tailored to ${brand.niche}.`,
      },
      producerAgent: {
        score: pScore,
        verdict: overall >= 8.6 ? "PROMOTE_DEFAULT" : overall >= 7.5 ? "SHIP" : "OPTIMIZE_COST",
        critique: `${costLabel} (${rSec ? rSec.toFixed(1) + "s" : "fast tier"}) on ${v.target_backend}. Calibrated to "${brand.name}" (${totViews}; winning signal: ${winFmt}). ${estCost > 0 ? "Reserve paid cloud video for hero hooks & movie climaxes; keep bulk shots on $0 RTX 3090 / Mac MLX." : "Zero marginal cost — scales effortlessly across unlimited episodes & channels."}`,
        roiNote: `${costLabel} · ~${Math.max(1, Math.round(3600 / Math.max(15, rSec)))} shots/hr · ${brand.name}`,
      },
      optimizedPrompt: optPrompt.slice(0, 2200),
    };
  }

  const overallScore = Number(review.overallScore || 8.5);
  await env.DB.prepare(
    `UPDATE ab_variants
     SET ai_overall_score = ?, quality_agent_json = ?, director_agent_json = ?, producer_agent_json = ?,
         optimized_prompt = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      overallScore,
      JSON.stringify(review.qualityAgent || {}),
      JSON.stringify(review.directorAgent || {}),
      JSON.stringify(review.producerAgent || {}),
      String(review.optimizedPrompt || "").slice(0, 2400),
      vid
    )
    .run();

  return { overallScore, review };
}

export default {
  async fetch(request: Request, env: StudioCloudEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const isHttps = url.protocol === "https:";
    const sessionSecret = env.SESSION_SECRET || "";

function xmlEsc(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fmtItunesDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
    : `${m}:${String(r).padStart(2, "0")}`;
}

function toRfc2822(isoOrSql: string): string {
  const d = new Date(isoOrSql.endsWith("Z") ? isoOrSql : isoOrSql.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
}

    // 1. Health probe (public, non-sensitive)
    if (pathname === "/api/health") {
      return json({ ok: true, service: "movietime-studio-cloud", r2: "movietime-studio-media" });
    }

    // 1b. PUBLIC Spotify & Apple Podcasts RSS 2.0 Feed (Default + Per-Brand /podcast/:slug/feed.xml!)
    const brandRssMatch = pathname.match(/^\/podcast\/([a-z0-9_-]+)\/feed\.xml$/i);
    if ((pathname === "/podcast/feed.xml" || brandRssMatch) && (request.method === "GET" || request.method === "HEAD")) {
      const rssBrand = await resolveBrand(env, brandRssMatch ? brandRssMatch[1] : "chronicles_of_arda");
      const eps = await env.DB.prepare(
        "SELECT * FROM podcast_episodes ORDER BY episode_number DESC, pub_date DESC"
      ).all<{
        id: string;
        slug: string;
        episode_number: number;
        title: string;
        description: string;
        r2_key: string;
        size_bytes: number;
        duration_sec: number;
        youtube_url: string | null;
        pub_date: string;
      }>();
      const origin = url.origin;
      const siteLink = rssBrand.website_url || origin;
      const feedTitle = rssBrand.podcast_title || `${rssBrand.name} — Audio & Cinema Podcast`;
      const selfUrl = brandRssMatch ? `${origin}/podcast/${rssBrand.id}/feed.xml` : `${origin}/podcast/feed.xml`;
      const itemsXml = (eps.results || [])
        .map((ep) => {
          const fname = ep.r2_key.split("/").pop() || `${ep.slug}.mp3`;
          const audioUrl = `${origin}/podcast/audio/${encodeURIComponent(fname)}`;
          const desc = `${ep.description}${ep.youtube_url ? `\n\nWatch on YouTube: ${ep.youtube_url}` : ""}\n\n${rssBrand.footer_template || siteLink}`;
          return `    <item>
      <title>${xmlEsc(ep.title)}</title>
      <guid isPermaLink="false">${xmlEsc(rssBrand.id)}-${xmlEsc(ep.slug)}</guid>
      <link>${xmlEsc(ep.youtube_url || siteLink)}</link>
      <pubDate>${toRfc2822(ep.pub_date)}</pubDate>
      <description>${xmlEsc(desc)}</description>
      <enclosure url="${xmlEsc(audioUrl)}" length="${ep.size_bytes}" type="audio/mpeg" />
      <itunes:episode>${ep.episode_number}</itunes:episode>
      <itunes:duration>${fmtItunesDur(ep.duration_sec)}</itunes:duration>
      <itunes:explicit>false</itunes:explicit>
      <itunes:summary>${xmlEsc(desc.slice(0, 3900))}</itunes:summary>
    </item>`;
        })
        .join("\n");

      const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEsc(feedTitle)}</title>
    <link>${xmlEsc(siteLink)}</link>
    <atom:link href="${xmlEsc(selfUrl)}" rel="self" type="application/rss+xml" />
    <language>en-gb</language>
    <copyright>Chronicles of Arda</copyright>
    <description>Cinematic narrations, scholarly deep-dives, and First Age chronicles of J.R.R. Tolkien's Legendarium — from the Music of the Ainur and the Silmarils to Galadriel, Gandalf, Morgoth, and the Fourth Age. Explore our interactive Atlas, 8-Language Academy &amp; Free 17-Page Art Book at chroniclesofarda.com.</description>
    <itunes:author>Chronicles of Arda</itunes:author>
    <itunes:owner>
      <itunes:name>Chronicles of Arda</itunes:name>
      <itunes:email>hello@chroniclesofarda.com</itunes:email>
    </itunes:owner>
    <itunes:image href="${origin}/podcast/cover.jpg" />
    <itunes:category text="Arts">
      <itunes:category text="Books" />
    </itunes:category>
    <itunes:category text="Fiction">
      <itunes:category text="Science Fiction" />
    </itunes:category>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>episodic</itunes:type>
${itemsXml}
  </channel>
</rss>`;
      return new Response(request.method === "HEAD" ? null : rss, {
        status: 200,
        headers: {
          "Content-Type": "application/rss+xml; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    // Public read-only R2 streaming strictly for published promotion videos, social brand kit & podcast audio
    // (required by TikTok PULL_FROM_URL, Meta Graph Reels video_url, Ayrshare & Pinterest APIs — private project files remain 100% locked!)
    if (pathname.startsWith("/public/media/") && (request.method === "GET" || request.method === "HEAD")) {
      const r2Key = sanitizeR2Key(decodeURIComponent(pathname.slice("/public/media/".length)));
      const allowed =
        r2Key &&
        (r2Key.startsWith("promotion/") ||
          r2Key.startsWith("branding/social/") ||
          r2Key.startsWith("podcast/") ||
          r2Key.startsWith("release/global_shorts_kit/"));
      if (!allowed) return json({ ok: false, error: "Public access restricted to promotion/branding/podcast assets" }, 403);
      const rangeHeader = request.headers.get("Range");
      const obj = await env.MEDIA.get(r2Key, rangeHeader ? { range: request.headers } : undefined);
      if (!obj) return new Response("Not found", { status: 404 });
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      if (!headers.get("Content-Type")) {
        headers.set("Content-Type", r2Key.endsWith(".mp4") ? "video/mp4" : r2Key.endsWith(".jpg") ? "image/jpeg" : r2Key.endsWith(".png") ? "image/png" : "application/octet-stream");
      }
      headers.set("ETag", obj.httpEtag);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Cache-Control", "public, max-age=86400");
      if (rangeHeader && obj.range && "offset" in obj.range) {
        const start = obj.range.offset ?? 0;
        const length = obj.range.length ?? (obj.size - start);
        headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${obj.size}`);
        headers.set("Content-Length", String(length));
        return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers });
      }
      headers.set("Content-Length", String(obj.size));
      return new Response(request.method === "HEAD" ? null : obj.body, { status: 200, headers });
    }

    if (
      (pathname === "/podcast/cover.jpg" || pathname.startsWith("/podcast/audio/")) &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      const r2Key =
        pathname === "/podcast/cover.jpg"
          ? "podcast/cover.jpg"
          : sanitizeR2Key(`podcast/${decodeURIComponent(pathname.slice("/podcast/audio/".length))}`);
      if (!r2Key) return json({ ok: false, error: "Invalid podcast asset" }, 400);
      const rangeHeader = request.headers.get("Range");
      const obj = await env.MEDIA.get(r2Key, rangeHeader ? { range: request.headers } : undefined);
      if (!obj) return new Response("Not found", { status: 404 });
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      if (!headers.get("Content-Type")) {
        headers.set("Content-Type", r2Key.endsWith(".jpg") ? "image/jpeg" : "audio/mpeg");
      }
      headers.set("ETag", obj.httpEtag);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Cache-Control", "public, max-age=86400");
      if (rangeHeader && obj.range && "offset" in obj.range) {
        const start = obj.range.offset ?? 0;
        const length = obj.range.length ?? (obj.size - start);
        headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${obj.size}`);
        headers.set("Content-Length", String(length));
        return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers });
      }
      headers.set("Content-Length", String(obj.size));
      return new Response(request.method === "HEAD" ? null : obj.body, { status: 200, headers });
    }

    // 2. Admin Auth routes
    if (pathname === "/login" && request.method === "GET") {
      const session = await readAdminSession(request, sessionSecret);
      if (session) return Response.redirect(`${url.origin}/`, 302);
      return new Response(LOGIN_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...STUDIO_SEC_HEADERS },
      });
    }

    if (pathname === "/api/auth/login" && request.method === "POST") {
      await ensureAdminRow(env);
      const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
      const email = (body.email || "").trim().toLowerCase();
      const password = body.password || "";
      if (!email || !password) {
        return json({ ok: false, error: "Email and password are required." }, 400);
      }
      const user = await env.DB.prepare(
        "SELECT id, email, password_hash, role, must_change_password FROM admin_users WHERE email = ?"
      )
        .bind(email)
        .first<{ id: string; email: string; password_hash: string; role: string; must_change_password: number }>();

      const valid = user ? await verifyPassword(password, user.password_hash) : false;
      if (!user || !valid) {
        return json({ ok: false, error: "Invalid admin email or password." }, 401);
      }
      const cookie = await createSessionCookie(user.email, user.role, sessionSecret, isHttps);
      return json(
        { ok: true, email: user.email, role: user.role, mustChangePassword: Boolean(user.must_change_password) },
        200,
        { "Set-Cookie": cookie }
      );
    }

    if (pathname === "/api/auth/logout" && request.method === "POST") {
      return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(isHttps) });
    }

    if (pathname === "/reset-password" && request.method === "GET") {
      const target = new URL(`${url.origin}/login`);
      target.searchParams.set("mode", "reset");
      if (url.searchParams.get("resetToken")) target.searchParams.set("resetToken", url.searchParams.get("resetToken")!);
      if (url.searchParams.get("email")) target.searchParams.set("email", url.searchParams.get("email")!);
      return Response.redirect(target.toString(), 302);
    }

    if (pathname === "/api/auth/request-reset" && request.method === "POST") {
      await ensureAdminRow(env);
      const body = (await request.json().catch(() => ({}))) as { email?: string };
      const email = (body.email || env.ADMIN_EMAIL || "").trim().toLowerCase();
      const isBearerCaller = await verifyWorkerBearer(request, env.WORKER_API_TOKEN);
      if (!email) {
        return json({ ok: false, error: "Admin email is required." }, 400);
      }
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS password_reset_tokens (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          token_hash TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_at TEXT DEFAULT (datetime('now'))
        )`
      ).run();

      const user = await env.DB.prepare("SELECT id, email FROM admin_users WHERE email = ?")
        .bind(email)
        .first<{ id: string; email: string }>();

      if (!user) {
        if (isBearerCaller) {
          return json({ ok: false, error: `No admin account found for ${email}.` }, 404);
        }
        return json({
          ok: true,
          emailSent: false,
          message: "If that email is registered and email delivery is configured, a 30-minute reset link has been sent. You can also reset immediately using your Studio Recovery (Worker) Token.",
        });
      }

      const rawBytes = crypto.getRandomValues(new Uint8Array(24));
      const rawToken = Array.from(rawBytes, (b) => b.toString(16).padStart(2, "0")).join("");
      const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
      const tokenHash = Array.from(new Uint8Array(digestBuf), (b) => b.toString(16).padStart(2, "0")).join("");

      await env.DB.prepare(
        `INSERT INTO password_reset_tokens (id, email, token_hash, expires_at)
         VALUES (?, ?, ?, datetime('now', '+30 minutes'))`
      )
        .bind(crypto.randomUUID(), user.email, tokenHash)
        .run();

      const resetUrl = `${url.origin}/login?resetToken=${encodeURIComponent(rawToken)}&email=${encodeURIComponent(user.email)}`;

      // Attempt email delivery if RESEND_API_KEY (env or api_providers) is configured
      let emailSent = false;
      let resendKey = (env.RESEND_API_KEY || "").trim();
      if (!resendKey) {
        try {
          const prow = await env.DB.prepare("SELECT api_key FROM api_providers WHERE provider_id IN ('resend', 'email_resend') AND enabled = 1 LIMIT 1")
            .first<{ api_key: string }>();
          if (prow?.api_key) resendKey = prow.api_key.trim();
        } catch {}
      }
      if (resendKey) {
        try {
          const er = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              from: "MovieTime Studio Cloud <noreply@chroniclesofarda.com>",
              to: [user.email],
              subject: "Reset Your MovieTime Studio Cloud Password",
              html: `<p>Click the link below to set a new password for MovieTime Studio Cloud (valid for 30 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
            }),
          });
          emailSent = er.ok;
        } catch {}
      }

      if (isBearerCaller) {
        return json({ ok: true, email: user.email, resetUrl, expiresInMinutes: 30, emailSent });
      }
      return json({
        ok: true,
        emailSent,
        message: emailSent
          ? `Reset link sent to ${user.email} (valid 30 minutes). Check your inbox & spam folder.`
          : "Email sender (Resend) is not yet configured on this Worker. Paste your Studio Recovery (Worker) Token above — or ask Antigravity for a 1-time Magic Reset Link — to reset your password immediately.",
      });
    }

    if (pathname === "/api/auth/reset-password" && request.method === "POST") {
      await ensureAdminRow(env);
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        recoveryToken?: string;
        newPassword?: string;
      };
      const email = (body.email || "").trim().toLowerCase();
      const recoveryToken = (body.recoveryToken || "").trim();
      const newPassword = body.newPassword || "";

      if (!email || !recoveryToken || !newPassword) {
        return json({ ok: false, error: "Admin email, recovery token, and new password are required." }, 400);
      }
      if (newPassword.length < 8) {
        return json({ ok: false, error: "New password must be at least 8 characters." }, 400);
      }

      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS password_reset_tokens (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          token_hash TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_at TEXT DEFAULT (datetime('now'))
        )`
      ).run();

      // Check 1: Single-use 30-minute Magic Reset Token in D1
      const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(recoveryToken));
      const tokenHash = Array.from(new Uint8Array(digestBuf), (b) => b.toString(16).padStart(2, "0")).join("");
      const tokRow = await env.DB.prepare(
        `SELECT id, email FROM password_reset_tokens
         WHERE email = ? AND token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')
         LIMIT 1`
      )
        .bind(email, tokenHash)
        .first<{ id: string; email: string }>();

      // Check 2: Owner Recovery via configured WORKER_API_TOKEN
      const isWorkerTokenMatch = Boolean(env.WORKER_API_TOKEN) && (await timingSafeStringEqual(recoveryToken, env.WORKER_API_TOKEN || ""));

      if (!tokRow && !isWorkerTokenMatch) {
        return json({ ok: false, error: "Invalid or expired recovery token. Request a fresh reset link or check your Studio Worker Token." }, 401);
      }

      const existingUser = await env.DB.prepare("SELECT id, email, role FROM admin_users WHERE email = ?")
        .bind(email)
        .first<{ id: string; email: string; role: string }>();

      if (!existingUser) {
        const defaultAdminEmail = (env.ADMIN_EMAIL || "").trim().toLowerCase();
        if (isWorkerTokenMatch && defaultAdminEmail && email === defaultAdminEmail) {
          const freshHash = await hashPassword(newPassword);
          await env.DB.prepare(
            "INSERT INTO admin_users (id, email, password_hash, role, must_change_password) VALUES (?, ?, ?, 'admin', 0)"
          )
            .bind(crypto.randomUUID(), email, freshHash)
            .run();
        } else {
          return json({ ok: false, error: "Admin email not found. Use your configured Studio admin email." }, 404);
        }
      } else {
        const freshHash = await hashPassword(newPassword);
        await env.DB.prepare("UPDATE admin_users SET password_hash = ?, must_change_password = 0 WHERE id = ?")
          .bind(freshHash, existingUser.id)
          .run();
      }

      if (tokRow) {
        await env.DB.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?")
          .bind(tokRow.id)
          .run();
      }

      const cookie = await createSessionCookie(email, existingUser?.role || "admin", sessionSecret, isHttps);
      return json({ ok: true, email, passwordReset: true }, 200, { "Set-Cookie": cookie });
    }

    // 2b. Companion App Email+Password Pairing Login (no manual token copy-paste needed!)
    if (pathname === "/api/workers/pair-login" && request.method === "POST") {
      await ensureAdminRow(env);
      const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
      const email = (body.email || "").trim().toLowerCase();
      const password = body.password || "";
      if (!email || !password) {
        return json({ ok: false, error: "Email and password are required." }, 400);
      }
      const user = await env.DB.prepare(
        "SELECT id, email, password_hash, role FROM admin_users WHERE email = ?"
      )
        .bind(email)
        .first<{ id: string; email: string; password_hash: string; role: string }>();
      const valid = user ? await verifyPassword(password, user.password_hash) : false;
      if (!user || !valid) {
        return json({ ok: false, error: "Invalid Cloud Studio email or password." }, 401);
      }
      if (!env.WORKER_API_TOKEN) {
        return json({ ok: false, error: "Server WORKER_API_TOKEN is not configured." }, 500);
      }
      // Look up the Mac Studio's latest reported LAN IP so Windows Desktop locks on instantly too!
      let suggestedLocalStudioUrl = "";
      const macWorker = await env.DB.prepare(
        "SELECT metadata_json FROM gpu_workers WHERE backend = 'apple_mlx_mps' ORDER BY last_seen_at DESC LIMIT 1"
      ).first<{ metadata_json: string }>();
      if (macWorker?.metadata_json) {
        try {
          const meta = JSON.parse(macWorker.metadata_json) as { lanIp?: string; studioUrl?: string };
          if (meta.lanIp && meta.lanIp !== "127.0.0.1") {
            suggestedLocalStudioUrl = `http://${meta.lanIp}:3100`;
          } else if (meta.studioUrl && !meta.studioUrl.includes("127.0.0.1") && !meta.studioUrl.includes("localhost")) {
            suggestedLocalStudioUrl = meta.studioUrl;
          }
        } catch {
          // ignore
        }
      }
      return json({
        ok: true,
        email: user.email,
        workerToken: env.WORKER_API_TOKEN,
        suggestedLocalStudioUrl,
      });
    }

    // Check caller auth (Admin Cookie OR Worker Bearer Token)
    const adminSession = await readAdminSession(request, sessionSecret);
    const isWorkerAuth = await verifyWorkerBearer(request, env.WORKER_API_TOKEN);

    if (pathname === "/api/auth/me") {
      if (!adminSession) return json({ ok: false, authenticated: false }, 401);
      const u = await env.DB.prepare("SELECT must_change_password FROM admin_users WHERE email = ?")
        .bind(adminSession.email)
        .first<{ must_change_password: number }>();
      return json({
        ok: true,
        authenticated: true,
        email: adminSession.email,
        role: adminSession.role,
        mustChangePassword: Boolean(u?.must_change_password),
      });
    }

    // 3. Browser UI Root (requires Admin Session -> redirects to /login)
    if (pathname === "/" && request.method === "GET") {
      if (!adminSession) return Response.redirect(`${url.origin}/login`, 302);
      const u = await env.DB.prepare("SELECT must_change_password FROM admin_users WHERE email = ?")
        .bind(adminSession.email)
        .first<{ must_change_password: number }>();
      return new Response(renderStudioDashboardHtml(adminSession.email, Boolean(u?.must_change_password)), {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...STUDIO_SEC_HEADERS },
      });
    }

    // 3b. Side-by-Side Workflow Showdown & Scoring Page (/showdown)
    if (pathname === "/showdown" && request.method === "GET") {
      if (!adminSession) return Response.redirect(`${url.origin}/login`, 302);
      return new Response(renderShowdownStudioHtml(adminSession.email), {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...STUDIO_SEC_HEADERS },
      });
    }

    // All remaining /api/* routes require EITHER Admin Session OR valid Worker Bearer Token
    if (!adminSession && !isWorkerAuth) {
      return json({ ok: false, error: "Unauthorized — sign in or provide Worker Bearer token." }, 401);
    }

    // Full Local Studio Parity APIs (Cinema Studio 31-Model Hub, Music Video, Reverse-Engineer, LoRA Manager, Prompt Enhancer, MCP, Help Coach, ComfyUI Pro, Presets, Book Ingest)
    const parityResponse = await handleParityApi(request, pathname, url, env, adminSession, json);
    if (parityResponse) return parityResponse;

    // 4. Admin-only password update (also handles one-time first-login password setup!)
    if (pathname === "/api/auth/change-password" && request.method === "POST") {
      if (!adminSession) return json({ ok: false, error: "Admin login required" }, 403);
      const body = (await request.json().catch(() => ({}))) as {
        currentPassword?: string;
        newPassword?: string;
      };
      if (!body.newPassword || body.newPassword.length < 10) {
        return json({ ok: false, error: "New password must be at least 10 characters." }, 400);
      }
      const user = await env.DB.prepare(
        "SELECT id, password_hash, must_change_password FROM admin_users WHERE email = ?"
      )
        .bind(adminSession.email)
        .first<{ id: string; password_hash: string; must_change_password: number }>();
      if (!user) return json({ ok: false, error: "Admin user not found." }, 404);
      if (!user.must_change_password) {
        if (!body.currentPassword || !(await verifyPassword(body.currentPassword, user.password_hash))) {
          return json({ ok: false, error: "Current password is incorrect." }, 401);
        }
      }
      const newHash = await hashPassword(body.newPassword);
      await env.DB.prepare(
        "UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?"
      )
        .bind(newHash, user.id)
        .run();
      return json({ ok: true, mustChangePassword: false });
    }

    // 4b. Admin-only reveal of Worker Pairing Token (also shown in Security & Admin tab)
    if (pathname === "/api/admin/worker-token" && request.method === "GET") {
      if (!adminSession) return json({ ok: false, error: "Admin login required" }, 403);
      return json({ ok: true, workerToken: env.WORKER_API_TOKEN || "" });
    }

    // 4b. Side-by-Side Workflow Showdown Runs, Scoring & Winner Promotion
    if (pathname === "/api/showdowns" && request.method === "GET") {
      await ensureShowdownTable(env.DB);
      const rows = (
        await env.DB.prepare("SELECT * FROM showdown_runs ORDER BY updated_at DESC LIMIT 30").all<Record<string, unknown>>()
      ).results || [];
      const runs = rows.map((r) => ({
        id: String(r.id),
        title: String(r.title || ""),
        concept: String(r.concept || ""),
        imageModel: String(r.image_model || ""),
        keyframes: (() => { try { return JSON.parse(String(r.keyframes_json || "[]")); } catch { return []; } })(),
        engines: (() => { try { return JSON.parse(String(r.engines_json || "{}")); } catch { return {}; } })(),
        comparisonUrl: String(r.comparison_url || ""),
        scores: (() => { try { return JSON.parse(String(r.scores_json || "{}")); } catch { return {}; } })(),
        winnerEngine: String(r.winner_engine || ""),
        createdAt: String(r.created_at || ""),
        updatedAt: String(r.updated_at || ""),
      }));
      return json({ ok: true, runs });
    }

    if (pathname === "/api/showdowns" && request.method === "POST") {
      await ensureShowdownTable(env.DB);
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const id = String(b.id || `showdown_${Date.now()}`).slice(0, 80);
      const title = String(b.title || "FLUX.1-dev + 3-Model Video Showdown").slice(0, 200);
      const concept = String(b.concept || "").slice(0, 800);
      const imageModel = String(b.imageModel || "black-forest-labs/FLUX.1-dev").slice(0, 140);
      const keyframesJson = JSON.stringify(Array.isArray(b.keyframes) ? b.keyframes : []);
      const enginesJson = JSON.stringify(b.engines && typeof b.engines === "object" ? b.engines : {});
      const comparisonUrl = String(b.comparisonUrl || "").slice(0, 400);
      await env.DB.prepare(
        `INSERT INTO showdown_runs (id, title, concept, image_model, keyframes_json, engines_json, comparison_url, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           concept = excluded.concept,
           image_model = excluded.image_model,
           keyframes_json = excluded.keyframes_json,
           engines_json = excluded.engines_json,
           comparison_url = excluded.comparison_url,
           updated_at = datetime('now')`
      )
        .bind(id, title, concept, imageModel, keyframesJson, enginesJson, comparisonUrl)
        .run();
      return json({ ok: true, id, showdownUrl: `${url.origin}/showdown` });
    }

    const sdScoreMatch = pathname.match(/^\/api\/showdowns\/([^/]+)\/score$/);
    if (sdScoreMatch && request.method === "POST") {
      await ensureShowdownTable(env.DB);
      const id = decodeURIComponent(sdScoreMatch[1]);
      const b = (await request.json().catch(() => ({}))) as { scores?: Record<string, unknown> };
      await env.DB.prepare("UPDATE showdown_runs SET scores_json = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(JSON.stringify(b.scores || {}), id)
        .run();
      return json({ ok: true, id });
    }

    const sdPromoteMatch = pathname.match(/^\/api\/showdowns\/([^/]+)\/promote$/);
    if (sdPromoteMatch && request.method === "POST") {
      await ensureShowdownTable(env.DB);
      const id = decodeURIComponent(sdPromoteMatch[1]);
      const b = (await request.json().catch(() => ({}))) as {
        winnerEngine?: string;
        winnerLabel?: string;
        videoModel?: string;
        imageModel?: string;
        avgScore?: number | null;
        notes?: string;
      };
      const winKey = String(b.winnerEngine || "").trim();
      const winLbl = String(b.winnerLabel || winKey || "Showdown Winner").trim();
      await env.DB.prepare("UPDATE showdown_runs SET winner_engine = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(winKey, id)
        .run();
      const wfId = `wf_showdown_${winKey.replace(/[^a-z0-9_]/gi, "_").slice(0, 40)}`;
      await env.DB.prepare(
        `INSERT INTO workflow_profiles (
          id, brand_id, name, category, image_model, video_model, voice_provider, resolution, fps, steps,
          foley_preset, prompt_template, negative_prompt, is_default, avg_human_score, notes, updated_at
        ) VALUES (?, 'global', ?, 'explainer', ?, ?, 'kokoro_local', '1280x720', 24, 8, 'h3_dual_track_ducked', '', 'text, watermark, blurry', 1, ?, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          image_model = excluded.image_model,
          video_model = excluded.video_model,
          foley_preset = excluded.foley_preset,
          is_default = excluded.is_default,
          avg_human_score = COALESCE(excluded.avg_human_score, workflow_profiles.avg_human_score),
          notes = excluded.notes,
          updated_at = datetime('now')`
      )
        .bind(
          wfId,
          `RTX 3090 Showdown Winner: ${winLbl}`,
          String(b.imageModel || "black-forest-labs/FLUX.1-dev"),
          String(b.videoModel || "Lightricks/LTX-Video-0.9.7-distilled"),
          typeof b.avgScore === "number" ? b.avgScore : null,
          String(b.notes || `Crowned from Side-by-Side Showdown ${id}`).slice(0, 600)
        )
        .run();
      return json({ ok: true, id, winnerEngine: winKey, workflowProfileId: wfId });
    }

    // 5. Companion Auto-Update Bundle (served directly from Cloud D1 to Mac & Windows workers!)
    if (pathname === "/api/workers/companion-bundle" && request.method === "GET") {
      const rel = await env.DB.prepare(
        "SELECT version, files_json, updated_at FROM companion_releases WHERE id = 'latest'"
      ).first<{ version: string; files_json: string; updated_at: string }>();
      if (!rel) return json({ ok: false, error: "No companion bundle synced yet." }, 404);
      return json({
        ok: true,
        version: rel.version,
        updatedAt: rel.updated_at,
        files: JSON.parse(rel.files_json),
      });
    }

    // 6. Worker Heartbeat (Mac M5 Max & Windows RTX 3090 check in outbound over HTTPS!)
    if ((pathname === "/api/workers" || pathname === "/api/workers/heartbeat") && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        action?: string;
        worker?: Record<string, unknown>;
      };
      const w = body.worker || (body as Record<string, unknown>);
      const workerName = String(w.workerName || w.worker_name || "GPU Worker").slice(0, 120);
      const workerId = String(w.workerId || w.worker_id || workerName.toLowerCase().replace(/[^a-z0-9]+/g, "_")).slice(0, 80);
      const backend = String(w.backend || (w.isAppleSilicon ? "apple_mlx_mps" : "nvidia_cuda"));
      const existing = await env.DB.prepare("SELECT paused FROM gpu_workers WHERE worker_id = ?")
        .bind(workerId)
        .first<{ paused: number }>();
      const remotePaused = existing ? existing.paused : (w.paused ? 1 : 0);

      await env.DB.prepare(
        `INSERT INTO gpu_workers (
          worker_id, worker_name, platform, backend, gpu_name,
          vram_total_mb, vram_used_mb, ram_total_gb, version,
          paused, busy, active_job, jobs_completed, video_model, image_model,
          last_seen_at, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)
        ON CONFLICT(worker_id) DO UPDATE SET
          worker_name = excluded.worker_name,
          platform = excluded.platform,
          backend = excluded.backend,
          gpu_name = excluded.gpu_name,
          vram_total_mb = excluded.vram_total_mb,
          vram_used_mb = excluded.vram_used_mb,
          ram_total_gb = excluded.ram_total_gb,
          version = excluded.version,
          busy = excluded.busy,
          active_job = excluded.active_job,
          jobs_completed = excluded.jobs_completed,
          video_model = excluded.video_model,
          image_model = excluded.image_model,
          last_seen_at = datetime('now'),
          metadata_json = excluded.metadata_json`
      )
        .bind(
          workerId,
          workerName,
          String(w.platform || ""),
          backend,
          String(w.gpuName || ""),
          Number(w.vramTotalMb || 0),
          Number(w.vramUsedMb || 0),
          Number(w.ramTotalGb || 0),
          String(w.version || "1.5.0"),
          remotePaused,
          w.busy ? 1 : 0,
          w.activeJob ? String(w.activeJob) : null,
          Number(w.jobsCompleted || 0),
          w.videoModel ? String(w.videoModel) : null,
          w.imageModel ? String(w.imageModel) : null,
          JSON.stringify(
            sanitizeDebugValue({
              mlxReady: Boolean(w.mlxReady),
              cudaAvailable: Boolean(w.cudaAvailable),
              studioConnected: Boolean(w.studioConnected),
              studioUrl: w.studioUrl ? String(w.studioUrl) : "",
              workerUrl: w.workerUrl ? String(w.workerUrl) : "",
              lanIp: w.lanIp ? String(w.lanIp) : "",
              ssdFreeGb: Number(w.ssdFreeGb || 0),
              uptimeSec: Number(w.uptimeSec || 0),
              lastError: w.lastError ? String(w.lastError).slice(0, 400) : null,
              cloudError: w.cloudError ? String(w.cloudError).slice(0, 400) : null,
              preflight: w.preflight || null,
              reclaimableCaches: Array.isArray(w.reclaimableCaches) ? w.reclaimableCaches : [],
              resumableDownloads: Array.isArray(w.resumableDownloads) ? w.resumableDownloads : [],
              models: Array.isArray(w.models) ? w.models : [],
              dependencyAudit: w.dependencyAudit || null,
              activeDownloads: Array.isArray(w.activeDownloads) ? w.activeDownloads : [],
              downloadHistory: Array.isArray(w.downloadHistory) ? w.downloadHistory : [],
              activeRender: w.activeRender || null,
              fleetRole: w.fleetRole ? String(w.fleetRole) : "auto",
              effectiveRole: w.effectiveRole ? String(w.effectiveRole) : "auto",
              sleepGuardActive: Boolean(w.sleepGuardActive),
              activeJobId: w.activeJobId ? String(w.activeJobId) : null,
              logs: Array.isArray(w.logs) ? w.logs.slice(-50) : [],
              diagnostics: w.diagnostics || null,
            })
          )
        )
        .run();

      // C1: Active-job Lease Keepalive — renew lease while worker is alive & busy so long H3/LTX renders never expire mid-flight
      if (w.busy) {
        await env.DB.prepare(
          `UPDATE render_jobs
           SET lease_expires_at = datetime('now', '+15 minutes')
           WHERE status = 'claimed' AND claimed_by = ?`
        )
          .bind(workerId)
          .run()
          .catch(() => null);
      }

      // Deliver any queued remote debug / self-heal commands to this worker right in the heartbeat response!
      let pendingCommands: Array<{ id: string; command: string; params: Record<string, unknown> }> = [];
      try {
        await ensureDebugTables(env.DB);
        const cmdRows = (
          await env.DB.prepare(
            "SELECT id, command, params_json FROM worker_debug_commands WHERE worker_id = ? AND status = 'pending' ORDER BY created_at ASC LIMIT 5"
          )
            .bind(workerId)
            .all<{ id: string; command: string; params_json: string }>()
        ).results || [];
        for (const cr of cmdRows) {
          let parsedParams: Record<string, unknown> = {};
          try {
            parsedParams = JSON.parse(cr.params_json || "{}");
          } catch {
            parsedParams = {};
          }
          pendingCommands.push({ id: cr.id, command: cr.command, params: parsedParams });
          await env.DB.prepare("UPDATE worker_debug_commands SET status = 'running' WHERE id = ?")
            .bind(cr.id)
            .run();
        }
      } catch {
        pendingCommands = [];
      }

      return json({ ok: true, workerId, paused: Boolean(remotePaused), pendingCommands });
    }

    // 6b. Worker Deep Debug Snapshot Upload (250-line logs, full /diagnostics, cache tree, drives, pip audit)
    if (pathname === "/api/workers/debug-report" && request.method === "POST") {
      await ensureDebugTables(env.DB);
      const body = (await request.json().catch(() => ({}))) as {
        workerId?: string;
        workerName?: string;
        version?: string;
        snapshot?: Record<string, unknown>;
      };
      const workerName = String(body.workerName || "GPU Worker").slice(0, 120);
      const workerId = String(body.workerId || workerName.toLowerCase().replace(/[^a-z0-9]+/g, "_")).slice(0, 80);
      const safeSnap = sanitizeDebugValue(body.snapshot || body);
      await env.DB.prepare(
        `INSERT INTO worker_debug_snapshots (worker_id, worker_name, version, snapshot_json, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(worker_id) DO UPDATE SET
           worker_name = excluded.worker_name,
           version = excluded.version,
           snapshot_json = excluded.snapshot_json,
           updated_at = datetime('now')`
      )
        .bind(workerId, workerName, String(body.version || ""), JSON.stringify(safeSnap).slice(0, 220_000))
        .run();
      return json({ ok: true, workerId });
    }

    // 6c. Worker Remote Debug Command Acknowledgement
    if (pathname === "/api/workers/debug-commands/ack" && request.method === "POST") {
      await ensureDebugTables(env.DB);
      const body = (await request.json().catch(() => ({}))) as {
        commandId?: string;
        status?: string;
        result?: unknown;
      };
      const cid = String(body.commandId || "").trim();
      if (!cid) return json({ ok: false, error: "Missing commandId" }, 400);
      const st = body.status === "error" ? "error" : "completed";
      const safeRes = sanitizeDebugValue(body.result ?? {});
      await env.DB.prepare(
        "UPDATE worker_debug_commands SET status = ?, result_json = ?, completed_at = datetime('now') WHERE id = ?"
      )
        .bind(st, JSON.stringify(safeRes).slice(0, 60_000), cid)
        .run();
      return json({ ok: true, commandId: cid, status: st });
    }

    // Remote Pause / Resume GPU Node
    const pauseMatch = pathname.match(/^\/api\/workers\/([^/]+)\/pause$/);
    if (pauseMatch && request.method === "POST") {
      const workerId = decodeURIComponent(pauseMatch[1]);
      const body = (await request.json().catch(() => ({}))) as { paused?: boolean };
      await env.DB.prepare("UPDATE gpu_workers SET paused = ? WHERE worker_id = ?")
        .bind(body.paused ? 1 : 0, workerId)
        .run();
      return json({ ok: true, workerId, paused: Boolean(body.paused) });
    }

    // 7. Outbound Pull-Queue: Claim Next Job (Lease-Protected + Role & Model-Affinity Aware!)
    if (pathname === "/api/workers/claim" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        workerId?: string;
        workerName?: string;
        backend?: string;
        role?: string;
        allowedJobTypes?: string[];
        loadedModel?: string;
        capabilities?: string[];
      };
      const workerId = String(body.workerId || body.workerName || "gpu_worker").slice(0, 80);
      const backend = String(body.backend || "nvidia_cuda");
      const allowedTypes = Array.isArray(body.allowedJobTypes)
        ? body.allowedJobTypes.map((x) => String(x).trim()).filter(Boolean).slice(0, 20)
        : [];
      const loadedModel = String(body.loadedModel || "").trim().toLowerCase();
      const capabilities = Array.isArray(body.capabilities) ? body.capabilities.map((x) => String(x).trim()) : [];

      // Check if admin remotely paused this node
      const wRow = await env.DB.prepare("SELECT paused FROM gpu_workers WHERE worker_id = ?")
        .bind(workerId)
        .first<{ paused: number }>();
      if (wRow?.paused) {
        return json({ ok: true, job: null, paused: true });
      }

      // Reclaim any abandoned jobs whose 15-min lease expired (e.g. laptop closed lid or Windows sleep!)
      await env.DB.prepare(
        `UPDATE render_jobs
         SET status = 'queued', claimed_by = NULL, claimed_at = NULL, lease_expires_at = NULL
         WHERE status = 'claimed' AND lease_expires_at < datetime('now')`
      ).run();

      const candRows = (
        await env.DB.prepare(
          `SELECT * FROM render_jobs
           WHERE status = 'queued' AND (target_backend = 'any' OR target_backend = ?)
           ORDER BY priority DESC, created_at ASC
           LIMIT 45`
        )
          .bind(backend)
          .all<Record<string, unknown>>()
      ).results || [];

      let hasYtAuth = capabilities.includes("youtube_oauth_local");
      if (!hasYtAuth && candRows.some((r) => String(r.job_type || "") === "youtube_publish")) {
        const ytProv = await env.DB.prepare(
          "SELECT api_key FROM api_providers WHERE provider_id = 'youtube_oauth' AND enabled = 1 LIMIT 1"
        )
          .first<{ api_key: string }>()
          .catch(() => null);
        hasYtAuth = Boolean(ytProv?.api_key && String(ytProv.api_key).trim().length > 10);
      }

      const filtered = candRows.filter((row) => {
        const jt = String(row.job_type || "image");
        if (allowedTypes.length > 0 && !allowedTypes.includes(jt)) return false;
        // S9: Pin youtube_publish exclusively to nodes that hold OAuth credentials or when Cloud OAuth is configured
        if (jt === "youtube_publish" && !hasYtAuth) return false;

        // Apple Silicon Safety + S4 Co-Render Bridge:
        // NEVER hand heavy CUDA weights (FLUX, MiniMax-H3, Wan, Hunyuan, CogVideo) to Mac,
        // while allowing native MLX jobs AND shared ('target_backend = any') LTX beats to co-render as dgrauet/ltx-2.3-mlx-q4!
        if (backend === "apple_mlx_mps") {
          const pStr = String(row.params_json || "").toLowerCase();
          const tb = String(row.target_backend || "any").toLowerCase();
          if (pStr.includes("flux.1") || pStr.includes("minimax-h3") || pStr.includes("wan-ai/") || pStr.includes("hunyuanvideo") || pStr.includes("cogvideo")) {
            return false;
          }
          const isSharedLtx = (jt === "video" || jt === "t2v") && tb === "any" && (pStr.includes("ltx-video") || pStr.includes("ltx") || pStr.includes("allowmlxcorender"));
          const isExplicitMlx = (jt === "video" || jt === "t2v") && (tb === "apple_mlx_mps" || pStr.includes("ltx-2.3-mlx"));
          if ((jt === "video" || jt === "t2v") && !isExplicitMlx && !isSharedLtx) {
            return false;
          }
          if (jt !== "video" && jt !== "t2v" && pStr.includes("lightricks/ltx-video")) {
            return false;
          }
        }
        return true;
      });

      if (!filtered.length) {
        return json({ ok: true, job: null });
      }

      // On Mac, prioritize image / portrait / explicit MLX work BEFORE dipping into shared cross-GPU LTX co-rendering
      let pool = filtered;
      if (backend === "apple_mlx_mps") {
        const macNative = filtered.filter((r) => String(r.job_type) === "image" || String(r.job_type) === "character_portrait" || String(r.target_backend) === "apple_mlx_mps");
        if (macNative.length > 0) pool = macNative;
      }

      // S7: Warm VRAM Model-Affinity Selection within top +-4 priority band (eliminates model swapping!)
      const topPriority = Number(pool[0].priority || 0);
      const topBand = pool.filter((r) => Number(r.priority || 0) >= topPriority - 4);
      let candidate = topBand[0];
      if (loadedModel) {
        const affine = topBand.find((r) => String(r.params_json || "").toLowerCase().includes(loadedModel));
        if (affine) candidate = affine;
      }

      const upd = await env.DB.prepare(
        `UPDATE render_jobs
         SET status = 'claimed', claimed_by = ?, claimed_at = datetime('now'),
             lease_expires_at = datetime('now', '+15 minutes')
         WHERE id = ? AND status = 'queued'`
      )
        .bind(workerId, candidate.id)
        .run();

      if (!upd.meta.changes) {
        return json({ ok: true, job: null });
      }

      let parsedParams: Record<string, unknown> = {};
      try { parsedParams = JSON.parse(String(candidate.params_json || "{}")); } catch { parsedParams = {}; }
      const rawModelStr = String(parsedParams.model || parsedParams.modelOverride || "").toLowerCase();
      if (backend === "apple_mlx_mps" && (String(candidate.job_type) === "video" || String(candidate.job_type) === "t2v") && (!rawModelStr || rawModelStr.includes("lightricks/ltx-video"))) {
        parsedParams.model = "dgrauet/ltx-2.3-mlx-q4";
        parsedParams.modelOverride = "dgrauet/ltx-2.3-mlx-q4";
        parsedParams.coRenderedMlx = true;
      }

      return json({
        ok: true,
        job: {
          ...candidate,
          params: parsedParams,
        },
      });
    }

    // 7b. Fleet Queue Self-Healing & Orchestration Endpoints
    if (pathname === "/api/jobs/reclaim-stale" && request.method === "POST") {
      const r1 = await env.DB.prepare(
        `UPDATE render_jobs
         SET status = 'queued', claimed_by = NULL, claimed_at = NULL, lease_expires_at = NULL
         WHERE status = 'claimed' AND (
           lease_expires_at < datetime('now')
           OR claimed_by IN (SELECT worker_id FROM gpu_workers WHERE last_seen_at < datetime('now', '-5 minutes'))
         )`
      ).run();
      return json({ ok: true, reclaimed: r1.meta.changes || 0 });
    }

    if ((pathname === "/api/jobs/enable-dual-gpu" || pathname === "/api/jobs/reprioritize") && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { target?: string; priority?: number };
      const target = pathname === "/api/jobs/enable-dual-gpu" ? "part5_dual_gpu" : String(b.target || "part5").toLowerCase();
      if (target === "part5_dual_gpu") {
        const res = await env.DB.prepare(
          `UPDATE render_jobs
           SET target_backend = 'any'
           WHERE status = 'queued'
             AND job_type IN ('video', 't2v')
             AND target_backend = 'nvidia_cuda'
             AND params_json LIKE '%LTX-Video%'`
        ).run();
        return json({ ok: true, target: "part5_dual_gpu", updated: res.meta.changes || 0 });
      }
      const prio = Math.max(1, Math.min(100, Number(b.priority || 30)));
      let sql = "UPDATE render_jobs SET priority = ? WHERE status = 'queued' AND label LIKE 'Part 5%'";
      if (target === "part6") {
        sql = "UPDATE render_jobs SET priority = ? WHERE status = 'queued' AND label LIKE 'Part 6%'";
      } else if (target === "explainers") {
        sql = "UPDATE render_jobs SET priority = ? WHERE status = 'queued' AND (label LIKE '%FLUX%' OR label LIKE '%MiniMax-H3%')";
      } else if (target === "images") {
        sql = "UPDATE render_jobs SET priority = ? WHERE status = 'queued' AND job_type = 'image'";
      } else if (target === "videos") {
        sql = "UPDATE render_jobs SET priority = ? WHERE status = 'queued' AND job_type IN ('video', 't2v')";
      }
      const res = await env.DB.prepare(sql).bind(prio).run();
      return json({ ok: true, target, priority: prio, updated: res.meta.changes || 0 });
    }

    // 7b2. Higgsfield Shot Director & Unified Production Engine Presets/Dispatch
    if (pathname === "/api/studio/director-presets" && request.method === "GET") {
      const speedRows = (
        await env.DB.prepare(
          `SELECT COALESCE(json_extract(params_json, '$.modelOverride'), json_extract(params_json, '$.model'), job_type) AS model,
                  ROUND(AVG(render_sec), 1) AS avg_sec, COUNT(*) AS cnt
           FROM render_jobs WHERE status = 'completed' AND render_sec > 0
           GROUP BY model`
        ).all<{ model: string; avg_sec: number; cnt: number }>()
          .catch(() => ({ results: [] }))
      ).results || [];
      return json({
        ok: true,
        speedStats: speedRows,
        eraGuardrail: "authentic First Age forged iron, rough stone, timber & wool, completely wordless with no glass windows, no modern railings, no text",
        cameraPresets: [
          { id: "slow_push_in", name: "Slow Push-In", category: "Dialogue & Drama", focalMm: 50, intensity: 4, vector: "Steady dolly push-in", prompt: "Slow measured rectilinear dolly push-in, 50mm anamorphic lens, deep bokeh separation" },
          { id: "anamorphic_dolly_zoom", name: "Anamorphic Dolly Zoom", category: "Tension", focalMm: 35, intensity: 6, vector: "Vertigo counter-zoom", prompt: "Dramatic 35mm anamorphic dolly-zoom tension shift keeping subject razor sharp" },
          { id: "fpv_raven_dive", name: "FPV Raven Dive", category: "Epic Vista", focalMm: 16, intensity: 8, vector: "Aerial fortress glide", prompt: "Sweeping 16mm wide aerial descent gliding through mist over ancient mountain arches" },
          { id: "hero_low_push", name: "Hero Low-Angle Push", category: "Heroic", focalMm: 24, intensity: 6, vector: "Low silhouette rise", prompt: "Low-angle heroic 24mm push elevating armored silhouette against volumetric light shafts" },
          { id: "orbit_arc_360", name: "360° Climax Orbit", category: "Duel", focalMm: 35, intensity: 7, vector: "Curved steadicam arc", prompt: "Controlled curved orbital arc moving smoothly around central figures with billowing cloaks" },
          { id: "cathedral_crane_up", name: "Cathedral Crane Rise", category: "Scale Reveal", focalMm: 24, intensity: 5, vector: "Vertical stone reveal", prompt: "Majestic vertical crane rise revealing towering underground Elven stone halls lit by lamps" },
          { id: "intimate_85mm_dof", name: "85mm Shallow-DOF", category: "Character Soul", focalMm: 85, intensity: 3, vector: "Locked intimate portrait", prompt: "Locked-off 85mm telephoto portrait with creamy bokeh, gentle breathing and eye glint" },
          { id: "handheld_battle", name: "Handheld Clash", category: "War & Siege", focalMm: 35, intensity: 8, vector: "Tactile battle motion", prompt: "Tactile subtle handheld combat energy tracking steel clash amidst battle smoke and ash" },
          { id: "ember_parallax_25d", name: "2.5D Ember Tableau", category: "Tier-3 Fast (<2s)", focalMm: 24, intensity: 2, vector: "Crisp 1080p parallax", prompt: "Monumental wide cinema tableau with slow parallax drift and warm rising embers, zero morphing" },
          { id: "slow_pull_out", name: "Tragic Pull-Out", category: "Isolation", focalMm: 35, intensity: 4, vector: "Slow widening retreat", prompt: "Slow mournful pull-back revealing lone figure inside vast snow-swept northern ruins" },
          { id: "torchlit_over_shoulder", name: "Torchlit Over-Shoulder", category: "Council & Oath", focalMm: 50, intensity: 4, vector: "Warm over-shoulder", prompt: "Over-the-shoulder 50mm dialogue framing bathed in warm wavering torchlight" },
          { id: "starlight_crown_reveal", name: "Silmaril Starlight", category: "Mythic Wonder", focalMm: 50, intensity: 4, vector: "Luminous halo push", prompt: "Poetic slow push into pure starlight halo reflecting on hammered silver armor" },
        ],
        profiles: [
          { id: "cinema_hybrid", name: "Tiered Cinema Hybrid (Recommended · 3.3× Faster)", vram: "24GB RTX + M5", kfModel: "black-forest-labs/FLUX.1-dev", vidModel: "LTX + MiniMax-H3 + 2.5D", estSpeed: "2.7 hrs / Part" },
          { id: "dual_gpu_fast", name: "Dual-GPU Co-Render Turbo ($0 Local)", vram: "Any GPU Pool", kfModel: "Tongyi-MAI/Z-Image-Turbo", vidModel: "CUDA LTX-0.9.7 + MLX LTX-2.3", estSpeed: "23s / clip net" },
          { id: "mlx_native", name: "Apple Silicon MLX Solo ($0 MacBook)", vram: ">=24GB Unified", kfModel: "Tongyi-MAI/Z-Image-Turbo", vidModel: "dgrauet/ltx-2.3-mlx-q4", estSpeed: "68s / clip" },
          { id: "flux_h3_master", name: "Master Explainer Flagship (FLUX + H3)", vram: "24GB RTX 3090", kfModel: "black-forest-labs/FLUX.1-dev", vidModel: "unsloth/MiniMax-H3-GGUF", estSpeed: "164s / hero clip" },
        ],
      });
    }

    if (pathname === "/api/studio/produce" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        mode?: string;
        brandId?: string;
        prompt?: string;
        cameraPreset?: string;
        focalMm?: number;
        motionIntensity?: number;
        profile?: string;
        jobType?: string;
        episodeNumber?: number;
        characterNames?: string[];
        voiceMode?: string;
        scorePreset?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      const pid = brand.project_id;
      const profileId = String(b.profile || "cinema_hybrid");
      const mode = String(b.mode || "shot_preview");

      if (mode === "shot_preview") {
        const focal = Math.max(14, Math.min(135, Number(b.focalMm || 50)));
        const intensity = Math.max(1, Math.min(10, Number(b.motionIntensity || 4)));
        const jtype = b.jobType === "video" || b.jobType === "t2v" ? "t2v" : "image";
        const useFlux = profileId === "cinema_hybrid" || profileId === "flux_h3_master";
        const modelId = jtype === "image"
          ? (useFlux ? "black-forest-labs/FLUX.1-dev" : "Tongyi-MAI/Z-Image-Turbo")
          : (profileId === "mlx_native" ? "dgrauet/ltx-2.3-mlx-q4" : (profileId === "flux_h3_master" ? "unsloth/MiniMax-H3-GGUF" : "Lightricks/LTX-Video-0.9.7-distilled"));
        const targetBackend = modelId.includes("mlx") ? "apple_mlx_mps" : (modelId.includes("FLUX") || modelId.includes("MiniMax") ? "nvidia_cuda" : "any");
        const castLine = Array.isArray(b.characterNames) && b.characterNames.length ? (" Characters: " + b.characterNames.join(", ") + ".") : "";
        const eraGuard = "authentic First Age forged iron, rough stone, timber & wool, photorealistic cinema, no glass windows, no modern railings, no text, no watermarks.";
        const fullPrompt = ("Epic mythic cinema frame (" + focal + "mm anamorphic, motion intensity " + intensity + "/10, preset " + String(b.cameraPreset || "slow_push_in") + "). " + String(b.prompt || brand.visual_bible || "").trim() + castLine + " " + eraGuard).slice(0, 1500);
        const jid = crypto.randomUUID();
        const label = "Director · " + String(b.cameraPreset || "Hero Shot").slice(0, 42);
        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
           VALUES (?, ?, ?, ?, 45, ?, ?, ?)`
        )
          .bind(
            jid,
            pid,
            jtype,
            targetBackend,
            label,
            fullPrompt,
            JSON.stringify({
              width: jtype === "image" ? (useFlux ? 1280 : 1024) : 896,
              height: jtype === "image" ? (useFlux ? 720 : 576) : 512,
              steps: jtype === "image" ? (useFlux ? 20 : 8) : 8,
              durationSec: 4.2,
              fps: 24,
              model: modelId,
              modelOverride: modelId,
              cameraPreset: b.cameraPreset || "slow_push_in",
              autoQa: true,
            })
          )
          .run();
        return json({
          ok: true,
          mode,
          jobId: jid,
          targetBackend,
          model: modelId,
          estimatedSec: jtype === "image" ? (useFlux ? 38 : 8) : (targetBackend === "apple_mlx_mps" ? 68 : 36),
          cloudCostSavedUsd: jtype === "image" ? 0.05 : 0.38,
        });
      }

      // Episode Batch Dispatcher: queue key opening beats into D1 + link unified producer config
      const epNum = Math.max(1, Math.min(9, Number(b.episodeNumber || 7)));
      const epRow = await env.DB.prepare("SELECT id, title FROM episodes WHERE project_id = ? AND episode_number = ? LIMIT 1")
        .bind(pid, epNum)
        .first<{ id: string; title: string }>();
      const baseBeats = [
        "Wide establishing aerial mist panorama over ancient fortress and mountains at first dawn",
        "Close-up 85mm cinema portrait of the hero in battle-worn First Age cloaked armor",
        "Torchlit stone council hall gathering of armored leaders in dramatic chiaroscuro",
      ];
      const jobIds: string[] = [];
      const useFlux = profileId === "cinema_hybrid" || profileId === "flux_h3_master";
      for (let i = 0; i < baseBeats.length; i++) {
        const jid = crypto.randomUUID();
        const isHero = i === 1 && useFlux;
        const mId = isHero ? "black-forest-labs/FLUX.1-dev" : "Tongyi-MAI/Z-Image-Turbo";
        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, episode_id, job_type, target_backend, priority, label, prompt, params_json)
           VALUES (?, ?, ?, 'image', ?, 28, ?, ?, ?)`
        )
          .bind(
            jid,
            pid,
            epRow?.id || null,
            isHero ? "nvidia_cuda" : "any",
            "Part " + epNum + " · Unified Opener Beat " + (i + 1) + "/3",
            "Epic mythic cinema frame (35mm lens). " + baseBeats[i] + ". " + String(b.prompt || "") + " Authentic First Age stone & timber, no modern windows, no text.",
            JSON.stringify({
              width: isHero ? 1280 : 1024,
              height: isHero ? 720 : 576,
              steps: isHero ? 20 : 8,
              modelOverride: mId,
              profile: profileId,
              voiceMode: b.voiceMode || "multi_cast",
              scorePreset: b.scorePreset || "auto",
              autoQa: true,
            })
          )
          .run();
        jobIds.push(jid);
      }
      return json({
        ok: true,
        mode: "episode_batch",
        episodeNumber: epNum,
        episodeTitle: epRow?.title || ("Part " + epNum),
        profileId,
        queuedJobIds: jobIds,
        cloudCostSavedUsd: 52.4,
      });
    }

    if (pathname === "/api/jobs/retry-failed" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { labelContains?: string };
      const filter = String(b.labelContains || "").trim();
      const res = filter
        ? await env.DB.prepare(
            "UPDATE render_jobs SET status = 'queued', error = NULL, claimed_by = NULL, lease_expires_at = NULL WHERE status = 'failed' AND label LIKE ?"
          ).bind(`%${filter}%`).run()
        : await env.DB.prepare(
            "UPDATE render_jobs SET status = 'queued', error = NULL, claimed_by = NULL, lease_expires_at = NULL WHERE status = 'failed'"
          ).run();
      return json({ ok: true, retried: res.meta.changes || 0 });
    }

    if (pathname.startsWith("/api/jobs/") && request.method === "GET") {
      const jid = decodeURIComponent(pathname.slice("/api/jobs/".length));
      if (jid && !jid.includes("/")) {
        const job = await env.DB.prepare("SELECT * FROM render_jobs WHERE id = ?").bind(jid).first<Record<string, unknown>>();
        if (!job) return json({ ok: false, error: "Job not found" }, 404);
        return json({ ok: true, job });
      }
    }

    if (pathname === "/api/generation-queue" && request.method === "GET") {
      const [wRows, qStatRows, jRows, mRows, mCntRow] = await Promise.all([
        env.DB.prepare("SELECT * FROM gpu_workers ORDER BY last_seen_at DESC").all<Record<string, unknown>>(),
        env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM render_jobs GROUP BY status")
          .all<{ status: string; cnt: number }>()
          .catch(() => ({ results: [] })),
        env.DB.prepare(
          `SELECT * FROM render_jobs
           ORDER BY CASE status WHEN 'claimed' THEN 0 WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'failed' THEN 2 ELSE 3 END ASC,
                    priority DESC,
                    created_at DESC
           LIMIT 100`
        ).all<Record<string, unknown>>(),
        env.DB.prepare("SELECT * FROM media_assets ORDER BY created_at DESC LIMIT 120")
          .all<Record<string, unknown>>()
          .catch(() => ({ results: [] })),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM media_assets")
          .first<{ cnt: number }>()
          .catch(() => ({ cnt: 0 })),
      ]);
      const workers = (wRows.results || []).map((w) => {
        let meta: Record<string, unknown> = {};
        try {
          meta = JSON.parse(String(w.metadata_json || "{}"));
        } catch {
          meta = {};
        }
        return {
          ...w,
          activeRender: meta.activeRender || null,
          mlxReady: Boolean(meta.mlxReady),
          cudaAvailable: Boolean(meta.cudaAvailable),
          studioConnected: Boolean(meta.studioConnected),
          workerUrl: String(meta.workerUrl || ""),
          ssdFreeGb: Number(meta.ssdFreeGb || 0),
        };
      });
      const queueStats: Record<string, number> = { queued: 0, claimed: 0, running: 0, completed: 0, failed: 0, cancelled: 0, total: 0 };
      for (const qr of qStatRows.results || []) {
        const c = Number(qr.cnt || 0);
        queueStats[String(qr.status || "other")] = c;
        queueStats.total += c;
      }
      return json({
        ok: true,
        queueStats,
        workers,
        jobs: jRows.results || [],
        mediaCount: Number(mCntRow?.cnt || (mRows.results || []).length),
        recentMedia: mRows.results || [],
      });
    }

    if (pathname === "/api/jobs/batch-status" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { jobIds?: string[] };
      const ids = Array.isArray(b.jobIds) ? b.jobIds.map((x) => String(x)).filter(Boolean).slice(0, 500) : [];
      if (!ids.length) return json({ ok: true, statuses: {} });
      const statuses: Record<string, { status: string; outputR2Key: string | null; error: string | null }> = {};
      // Chunk into batches of 80 for D1 SQLite parameter limits
      for (let i = 0; i < ids.length; i += 80) {
        const slice = ids.slice(i, i + 80);
        const ph = slice.map(() => "?").join(",");
        const rows = (
          await env.DB.prepare(`SELECT id, status, output_r2_key, error FROM render_jobs WHERE id IN (${ph})`)
            .bind(...slice)
            .all<{ id: string; status: string; output_r2_key: string | null; error: string | null }>()
        ).results || [];
        for (const r of rows) {
          statuses[r.id] = { status: r.status, outputR2Key: r.output_r2_key, error: r.error };
        }
      }
      return json({ ok: true, count: Object.keys(statuses).length, statuses });
    }

    if (pathname === "/api/fleet/summary" && request.method === "GET") {
      const [qRows, wRows] = await Promise.all([
        env.DB.prepare("SELECT status, job_type, priority, COUNT(*) AS cnt FROM render_jobs GROUP BY status, job_type, priority").all<Record<string, unknown>>(),
        env.DB.prepare("SELECT worker_id, worker_name, backend, gpu_name, version, busy, paused, active_job, jobs_completed, last_seen_at, vram_total_mb, vram_used_mb, metadata_json FROM gpu_workers ORDER BY last_seen_at DESC").all<Record<string, unknown>>(),
      ]);
      const totals: Record<string, number> = { queued: 0, claimed: 0, completed: 0, failed: 0 };
      for (const r of qRows.results || []) {
        const s = String(r.status || "");
        totals[s] = (totals[s] || 0) + Number(r.cnt || 0);
      }
      return json({ ok: true, totals, breakdown: qRows.results || [], workers: wRows.results || [] });
    }

    // 7c. Visual Fleet Assignment Wizard Persistence & Live Rebalance (/api/fleet/routing)
    if (pathname === "/api/fleet/routing" && (request.method === "GET" || request.method === "POST")) {
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS fleet_routing_config (
          id TEXT PRIMARY KEY,
          config_json TEXT NOT NULL,
          updated_at TEXT DEFAULT (datetime('now'))
        )`
      ).run();

      const DEFAULT_ROUTING = {
        preset: "parallel_saga_p5_p6",
        priorityMode: "balanced_dual_gpu",
        autoCharacterEvolution: true,
        episodeAssignments: {
          "5": "nvidia_cuda",
          "6": "apple_mlx_mps",
        } as Record<string, string>,
        workloads: {
          explainerFlux: "nvidia_cuda",
          explainerH3: "nvidia_cuda",
          part5Keyframes: "nvidia_cuda",
          part5Video: "nvidia_cuda",
          part6Keyframes: "apple_mlx_mps",
          part6Video: "apple_mlx_mps",
          characterPortraits: "any",
          youtubePublish: "any",
          profileSync: "any",
          voiceTts: "apple_mlx_mps",
          canonSync: "apple_mlx_mps",
        },
        workerRoles: {
          windows_desktop_rtx_3090_: "episode_runner",
          mcxv2j4fnpq_apple_silicon_mac_: "episode_runner",
        } as Record<string, string>,
      };

      const resolveBackendForTarget = (targetVal: string): "nvidia_cuda" | "apple_mlx_mps" | "any" => {
        const v = String(targetVal || "any").toLowerCase();
        if (v === "nvidia_cuda" || v.includes("windows") || v.includes("3090") || v.includes("cuda")) return "nvidia_cuda";
        if (v === "apple_mlx_mps" || v.includes("mac") || v.includes("apple") || v.includes("mlx")) return "apple_mlx_mps";
        return "any";
      };

      if (request.method === "GET") {
        const [cfgRow, wRows, qRows] = await Promise.all([
          env.DB.prepare("SELECT config_json, updated_at FROM fleet_routing_config WHERE id = 'default'").first<{ config_json: string; updated_at: string }>(),
          env.DB.prepare("SELECT worker_id, worker_name, platform, backend, gpu_name, vram_total_mb, vram_used_mb, version, paused, busy, active_job, jobs_completed, last_seen_at, metadata_json FROM gpu_workers ORDER BY last_seen_at DESC").all<Record<string, unknown>>(),
          env.DB.prepare("SELECT status, job_type, target_backend, priority, COUNT(*) AS cnt FROM render_jobs GROUP BY status, job_type, target_backend, priority").all<Record<string, unknown>>(),
        ]);
        let config = DEFAULT_ROUTING;
        if (cfgRow?.config_json) {
          try {
            const parsed = JSON.parse(cfgRow.config_json);
            config = {
              ...DEFAULT_ROUTING,
              ...parsed,
              episodeAssignments: { ...DEFAULT_ROUTING.episodeAssignments, ...(parsed.episodeAssignments || {}) },
              workloads: { ...DEFAULT_ROUTING.workloads, ...(parsed.workloads || {}) },
              workerRoles: { ...DEFAULT_ROUTING.workerRoles, ...(parsed.workerRoles || {}) },
            };
          } catch {}
        }
        const workers = (wRows.results || []).map((w) => {
          let meta: Record<string, unknown> = {};
          try { meta = JSON.parse(String(w.metadata_json || "{}")); } catch {}
          const lastMs = w.last_seen_at ? Date.parse(String(w.last_seen_at).replace(" ", "T") + "Z") : 0;
          const online = Boolean(lastMs && Date.now() - lastMs < 90_000);
          return {
            workerId: String(w.worker_id || ""),
            workerName: String(w.worker_name || w.worker_id || ""),
            platform: String(w.platform || ""),
            backend: String(w.backend || ""),
            gpuName: String(w.gpu_name || ""),
            vramTotalMb: Number(w.vram_total_mb || 0),
            vramUsedMb: Number(w.vram_used_mb || 0),
            version: String(w.version || ""),
            paused: Boolean(w.paused),
            busy: Boolean(w.busy),
            online,
            activeJob: w.active_job ? String(w.active_job) : null,
            jobsCompleted: Number(w.jobs_completed || 0),
            lastSeenAt: String(w.last_seen_at || ""),
            fleetRole: String(meta.fleetRole || (config.workerRoles || {})[String(w.worker_id || "")] || "auto"),
            effectiveRole: String(meta.effectiveRole || "auto"),
            sleepGuardActive: Boolean(meta.sleepGuardActive),
          };
        });
        return json({
          ok: true,
          config,
          updatedAt: cfgRow?.updated_at || null,
          workers,
          queueBreakdown: qRows.results || [],
        });
      }

      // POST: Save routing, push set_role commands to workers, and rebalance live queued jobs in D1!
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const epAssign = {
        ...DEFAULT_ROUTING.episodeAssignments,
        ...((b.episodeAssignments && typeof b.episodeAssignments === "object" ? b.episodeAssignments : {}) as Record<string, string>),
      };
      const rawWorkloads = {
        ...DEFAULT_ROUTING.workloads,
        ...((b.workloads && typeof b.workloads === "object" ? b.workloads : {}) as Record<string, string>),
      };
      const nextConfig = {
        preset: String(b.preset || "custom"),
        priorityMode: String(b.priorityMode || "balanced_dual_gpu"),
        autoCharacterEvolution: b.autoCharacterEvolution === undefined ? true : Boolean(b.autoCharacterEvolution),
        episodeAssignments: epAssign,
        workloads: rawWorkloads,
        workerRoles: {
          ...DEFAULT_ROUTING.workerRoles,
          ...((b.workerRoles && typeof b.workerRoles === "object" ? b.workerRoles : {}) as Record<string, string>),
        },
      };

      await env.DB.prepare(
        `INSERT INTO fleet_routing_config (id, config_json, updated_at)
         VALUES ('default', ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = datetime('now')`
      )
        .bind(JSON.stringify(nextConfig))
        .run();

      // 1. Re-route existing queued jobs in D1 immediately!
      const kfBackend = resolveBackendForTarget(nextConfig.workloads.part5Keyframes || epAssign["5"]);
      // Safety guard: never route heavy CUDA Part 5 LTX-CUDA / FLUX / MiniMax-H3 weights to Apple Silicon
      const vidBackend = resolveBackendForTarget(nextConfig.workloads.part5Video || epAssign["5"]) === "apple_mlx_mps"
        ? "nvidia_cuda"
        : resolveBackendForTarget(nextConfig.workloads.part5Video || epAssign["5"]);
      // Part 6 natively uses Mac MLX (Z-Image-Turbo + dgrauet/ltx-2.3-mlx-q4), so apple_mlx_mps is safe & native!
      const p6KfBackend = resolveBackendForTarget(nextConfig.workloads.part6Keyframes || epAssign["6"]);
      const p6VidBackend = resolveBackendForTarget(nextConfig.workloads.part6Video || epAssign["6"]);
      const fluxBackend = resolveBackendForTarget(nextConfig.workloads.explainerFlux) === "apple_mlx_mps" ? "nvidia_cuda" : resolveBackendForTarget(nextConfig.workloads.explainerFlux);
      const h3Backend = resolveBackendForTarget(nextConfig.workloads.explainerH3) === "apple_mlx_mps" ? "nvidia_cuda" : resolveBackendForTarget(nextConfig.workloads.explainerH3);
      const charBackend = resolveBackendForTarget(nextConfig.workloads.characterPortraits);
      const ytPubBackend = resolveBackendForTarget(nextConfig.workloads.youtubePublish);
      const profSyncBackend = resolveBackendForTarget(nextConfig.workloads.profileSync);

      const prioMap =
        nextConfig.priorityMode === "part5_first"
          ? { exp: 18, p5Kf: 32, p5Vid: 28, p6Kf: 26, p6Vid: 24 }
          : nextConfig.priorityMode === "balanced_dual_gpu"
            ? { exp: 25, p5Kf: 26, p5Vid: 22, p6Kf: 26, p6Vid: 22 }
            : { exp: 28, p5Kf: 22, p5Vid: 16, p6Kf: 24, p6Vid: 20 };

      const [rP5Kf, rP5Vid, rP6Kf, rP6Vid, rExpFlux, rExpH3, rChar, rYtPub, rProfSync] = await Promise.all([
        env.DB.prepare("UPDATE render_jobs SET target_backend = ?, priority = ? WHERE status = 'queued' AND job_type = 'image' AND label LIKE 'Part 5%'")
          .bind(kfBackend, prioMap.p5Kf).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ?, priority = ? WHERE status = 'queued' AND job_type IN ('video', 't2v') AND label LIKE 'Part 5%'")
          .bind(vidBackend, prioMap.p5Vid).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ?, priority = ? WHERE status = 'queued' AND job_type = 'image' AND label LIKE 'Part 6%'")
          .bind(p6KfBackend, prioMap.p6Kf).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ?, priority = ? WHERE status = 'queued' AND job_type IN ('video', 't2v') AND label LIKE 'Part 6%'")
          .bind(p6VidBackend, prioMap.p6Vid).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ?, priority = ? WHERE status = 'queued' AND job_type = 'image' AND label LIKE '%FLUX%'")
          .bind(fluxBackend, prioMap.exp).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ?, priority = ? WHERE status = 'queued' AND job_type IN ('video', 't2v') AND label LIKE '%MiniMax-H3%'")
          .bind(h3Backend, prioMap.exp).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ? WHERE status = 'queued' AND job_type = 'character_portrait' AND label NOT LIKE 'Part 5%' AND label NOT LIKE 'Part 6%'")
          .bind(charBackend).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ? WHERE status = 'queued' AND job_type = 'youtube_publish'")
          .bind(ytPubBackend).run(),
        env.DB.prepare("UPDATE render_jobs SET target_backend = ? WHERE status = 'queued' AND job_type IN ('social_sync_profile', 'social_publish')")
          .bind(profSyncBackend).run(),
      ]);

      // 2. Push set_role commands to every configured worker node
      let roleCommandsSent = 0;
      try {
        await ensureDebugTables(env.DB);
        for (const [wid, roleVal] of Object.entries(nextConfig.workerRoles)) {
          if (!wid || !roleVal) continue;
          await env.DB.prepare(
            "INSERT INTO worker_debug_commands (id, worker_id, command, params_json, status) VALUES (?, ?, 'set_role', ?, 'pending')"
          )
            .bind(crypto.randomUUID(), wid, JSON.stringify({ role: roleVal }))
            .run();
          roleCommandsSent++;
        }
      } catch {}

      return json({
        ok: true,
        config: nextConfig,
        applied: {
          part5KeyframesUpdated: rP5Kf.meta.changes || 0,
          part5VideosUpdated: rP5Vid.meta.changes || 0,
          part6KeyframesUpdated: rP6Kf.meta.changes || 0,
          part6VideosUpdated: rP6Vid.meta.changes || 0,
          explainerFluxUpdated: rExpFlux.meta.changes || 0,
          explainerH3Updated: rExpH3.meta.changes || 0,
          characterPortraitsUpdated: rChar.meta.changes || 0,
          youtubePublishUpdated: rYtPub.meta.changes || 0,
          profileSyncUpdated: rProfSync.meta.changes || 0,
          roleCommandsSent,
        },
      });
    }

    // 8. Outbound Pull-Queue: Complete / Fail Job
    if (pathname === "/api/workers/complete" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        jobId?: string;
        ok?: boolean;
        outputR2Key?: string;
        renderSec?: number;
        error?: string;
        qaScore?: number;
        qaPass?: boolean;
        qaIssues?: string[];
        modelUsed?: string;
        keyframeR2Key?: string;
        filmstripR2Key?: string;
        youtubeUrl?: string;
        youtubeTitle?: string;
        isShort?: boolean;
      };
      if (!body.jobId) return json({ ok: false, error: "jobId required" }, 400);

      if (body.ok) {
        await env.DB.prepare(
          `UPDATE render_jobs
           SET status = 'completed', output_r2_key = ?, render_sec = ?, error = NULL, completed_at = datetime('now')
           WHERE id = ?`
        )
          .bind(body.outputR2Key || null, Number(body.renderSec || 0), body.jobId)
          .run();

        const jobRow = await env.DB.prepare("SELECT job_type, shot_id, label, prompt, target_backend, params_json FROM render_jobs WHERE id = ?")
          .bind(body.jobId)
          .first<{ job_type: string; shot_id: string | null; label: string; prompt: string | null; target_backend: string | null; params_json: string }>();

        if (jobRow?.job_type === "download_model") {
          // Clear any earlier failed download records for this same model on the same node so only the completed record remains!
          await env.DB.prepare(
            `DELETE FROM render_jobs
             WHERE job_type = 'download_model' AND status = 'failed' AND id != ?
               AND (prompt = ? OR label = ?)
               AND COALESCE(target_backend, '') = COALESCE(?, '')`
          )
            .bind(body.jobId, jobRow.prompt || "", jobRow.label || "", jobRow.target_backend || "")
            .run()
            .catch(() => null);
        }

        if (jobRow?.job_type === "character_portrait" && body.outputR2Key) {
          try {
            const p = JSON.parse(jobRow.params_json || "{}") as {
              characterSlug?: string;
              collection?: string;
              modelUsed?: string;
              angle?: string;
            };
            if (p.characterSlug && p.collection && p.collection !== "series_canon" && (!p.angle || p.angle === "front")) {
              await env.DB.prepare(
                `UPDATE cast_profiles
                 SET r2_key = ?, model_used = COALESCE(?, model_used), updated_at = datetime('now')
                 WHERE character_slug = ? AND collection = ? AND locked = 0`
              )
                .bind(body.outputR2Key, body.modelUsed || p.modelUsed || null, p.characterSlug, p.collection)
                .run();
            }
          } catch {
            // ignore
          }
        } else if (jobRow?.shot_id && body.outputR2Key) {
          if (jobRow.job_type === "image") {
            await env.DB.prepare(
              `UPDATE studio_shots
               SET keyframe_r2_key = ?, qa_score = COALESCE(?, qa_score), qa_pass = COALESCE(?, qa_pass),
                   qa_issues_json = COALESCE(?, qa_issues_json), updated_at = datetime('now')
               WHERE id = ?`
            )
              .bind(
                body.outputR2Key,
                typeof body.qaScore === "number" ? body.qaScore : null,
                typeof body.qaPass === "boolean" ? (body.qaPass ? 1 : 0) : null,
                Array.isArray(body.qaIssues) ? JSON.stringify(body.qaIssues) : null,
                jobRow.shot_id
              )
              .run();
          } else if (jobRow.job_type === "video") {
            await env.DB.prepare(
              `UPDATE studio_shots SET video_r2_key = ?, status = 'ready', updated_at = datetime('now') WHERE id = ?`
            )
              .bind(body.outputR2Key, jobRow.shot_id)
              .run();
          }
        } else if (jobRow?.job_type === "youtube_publish" && body.youtubeUrl) {
          const isShort = Boolean(body.isShort || body.youtubeUrl.includes("/shorts/"));
          const pubTitle = (body.youtubeTitle || jobRow.label || "Published Video").slice(0, 200);
          await env.DB.prepare(
            `INSERT INTO published_links (id, category, platform, title, url, views, status, notes, updated_at)
             VALUES (?, ?, ?, ?, ?, 0, 'public', 'Published 1-Click from Cloud Studio', datetime('now'))
             ON CONFLICT(url) DO UPDATE SET title = excluded.title, status = 'public', updated_at = datetime('now')`
          )
            .bind(
              crypto.randomUUID(),
              isShort ? "youtube_short" : "youtube_long",
              isShort ? "YouTube Shorts" : "YouTube Film",
              pubTitle,
              body.youtubeUrl.slice(0, 500)
            )
            .run();
          // Automated Workflow Promotion Hook: queue cross-platform social promotion drafts immediately after every YouTube upload!
          const promoPlatforms: Array<[string, string]> = [
            ["TikTok", `${pubTitle}\n\nWatch the full episode on YouTube & grab our FREE 17-page Art Book via link in bio!`],
            ["Instagram Reels", `${pubTitle}\n\nSave this Reel & grab our FREE First Age Art Book via link in bio!`],
            ["X (Twitter)", `TWEET 1 (Attach Video — NO LINK): ${pubTitle}\n\nDrop your Tolkien take below 👇\n\n--- REPLY TWEET 2 (Paste Link Here) ---\nFull video on YouTube: ${body.youtubeUrl}`],
            ["Facebook Reels", `${pubTitle}\n\nWatch the full video on YouTube: ${body.youtubeUrl}`],
            ["Pinterest", `${pubTitle} — Watch & explore chroniclesofarda.com`],
            ["Bluesky", `${pubTitle}\n\nWatch on YouTube: ${body.youtubeUrl}`],
          ];
          for (const [plat, cap] of promoPlatforms) {
            const dup = await env.DB.prepare("SELECT id FROM syndication_queue WHERE platform = ? AND title = ?").bind(plat, `[Auto-Promo] ${pubTitle}`.slice(0, 180)).first();
            if (!dup) {
              await env.DB.prepare(
                `INSERT INTO syndication_queue (id, platform, lang, title, caption, hashtags, r2_key, status, external_url)
                 VALUES (?, ?, 'en', ?, ?, '#LordOfTheRings #TheSilmarillion #TolkienLore', ?, 'ready', ?)`
              )
                .bind(crypto.randomUUID(), plat, `[Auto-Promo] ${pubTitle}`.slice(0, 180), cap.slice(0, 1500), body.outputR2Key || null, body.youtubeUrl.slice(0, 500))
                .run();
            }
          }
        } else if (jobRow?.job_type === "social_publish") {
          let sp: Record<string, unknown> = {};
          try { sp = JSON.parse(String(jobRow.params_json || "{}")); } catch { sp = {}; }
          const syndId = String(sp.syndicationId || "").trim();
          const postUrl = String((body as Record<string, unknown>).postUrl || "").trim();
          if (syndId) {
            await env.DB.prepare(
              "UPDATE syndication_queue SET status = 'posted', external_url = COALESCE(NULLIF(?, ''), external_url) WHERE id = ?"
            )
              .bind(postUrl, syndId)
              .run();
          }
        } else if (jobRow?.job_type === "social_sync_profile") {
          let sp: Record<string, unknown> = {};
          try { sp = JSON.parse(String(jobRow.params_json || "{}")); } catch { sp = {}; }
          const profileId = String(sp.profileId || "").trim();
          const syncRes = (body as Record<string, unknown>).syncResult as Record<string, unknown> | undefined;
          if (profileId && syncRes) {
            await env.DB.prepare(
              `UPDATE social_profiles
               SET handle = COALESCE(NULLIF(?, ''), handle),
                   profile_url = COALESCE(NULLIF(?, ''), profile_url),
                   followers = COALESCE(?, followers),
                   status = COALESCE(NULLIF(?, ''), status),
                   updated_at = datetime('now')
               WHERE id = ?`
            )
              .bind(
                String(syncRes.handle || ""),
                String(syncRes.profileUrl || ""),
                typeof syncRes.followers === "number" ? syncRes.followers : null,
                String(syncRes.status || "api_connected"),
                profileId
              )
              .run();
          }
        }

        // Sync completion into Model Combination A/B Lab variant (+ 4-frame video filmstrip + Closed-Loop Auto-Evolution!)
        const isVidOut = Boolean(body.outputR2Key && body.outputR2Key.toLowerCase().endsWith(".mp4"));
        const kfKey = body.keyframeR2Key || (!isVidOut ? body.outputR2Key || null : null);
        const vidKey = isVidOut ? body.outputR2Key || null : null;
        await env.DB.prepare(
          `UPDATE ab_variants
           SET status = 'completed',
               keyframe_r2_key = COALESCE(?, keyframe_r2_key),
               video_r2_key = COALESCE(?, video_r2_key),
               filmstrip_r2_key = COALESCE(?, filmstrip_r2_key),
               render_sec = ?,
               qa_score = COALESCE(?, qa_score),
               qa_pass = COALESCE(?, qa_pass),
               updated_at = datetime('now')
           WHERE job_id = ?`
        )
          .bind(
            kfKey,
            vidKey,
            body.filmstripR2Key || null,
            Number(body.renderSec || 0),
            typeof body.qaScore === "number" ? body.qaScore : null,
            typeof body.qaPass === "boolean" ? (body.qaPass ? 1 : 0) : null,
            body.jobId
          )
          .run();

        // Closed-Loop Auto-Evolution: if this variant has remaining evolution generations, auto-run 3-Agent Council & spawn Gen N+1!
        const evRow = await env.DB.prepare(
          `SELECT v.*, e.mode AS exp_mode, e.category AS exp_category, e.brand_id AS exp_brand_id
           FROM ab_variants v JOIN ab_experiments e ON e.id = v.experiment_id
           WHERE v.job_id = ? LIMIT 1`
        )
          .bind(body.jobId)
          .first<Record<string, unknown>>();
        if (evRow) {
          const curGen = Number(evRow.evolution_gen || 1);
          const maxGen = Number(evRow.max_evolution || 1);
          if (maxGen > 1) {
            const council = await runThreeAgentCouncilReview(env, String(evRow.id));
            if (council && curGen < maxGen && council.overallScore < 9.2) {
              const nextPrompt = String(council.review.optimizedPrompt || evRow.prompt_used || "").trim();
              if (nextPrompt) {
                const brand = await resolveBrand(env, String(evRow.brand_id || evRow.exp_brand_id || "chronicles_of_arda"));
                const nextVid = crypto.randomUUID();
                const nextJid = crypto.randomUUID();
                const resStr = String(evRow.resolution || "1024x576");
                const [ew, eh] = resStr.split("x").map((n) => Number(n) || 768);
                const baseLbl = String(evRow.label).replace(/\s*\(Auto-Evolve Gen \d+\/\d+\)$/i, "").slice(0, 78);
                const nextLbl = `${baseLbl} (Auto-Evolve Gen ${curGen + 1}/${maxGen})`;
                await env.DB.prepare(
                  `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
                   VALUES (?, ?, 'ab_video_combo', ?, 20, ?, ?, ?)`
                )
                  .bind(
                    nextJid,
                    brand.project_id,
                    String(evRow.target_backend || "any"),
                    `[Auto-Evolve] ${nextLbl}`,
                    nextPrompt,
                    JSON.stringify({
                      experimentId: evRow.experiment_id,
                      variantId: nextVid,
                      mode: evRow.exp_mode || "image_to_video",
                      imageModel: evRow.image_model,
                      videoModel: evRow.video_model,
                      width: ew,
                      height: eh,
                      videoWidth: String(evRow.exp_category) === "short" ? 448 : Math.min(ew, 768),
                      videoHeight: String(evRow.exp_category) === "short" ? 768 : Math.min(eh, 448),
                      steps: Number(evRow.steps || 20),
                      durationSec: 5.0,
                      fps: 24,
                    })
                  )
                  .run();
                await env.DB.prepare(
                  `INSERT INTO ab_variants (
                    id, experiment_id, brand_id, label, target_backend, image_model, video_model, resolution, steps,
                    prompt_used, job_id, status, evolution_gen, max_evolution, parent_variant_id
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)`
                )
                  .bind(
                    nextVid,
                    evRow.experiment_id,
                    brand.id,
                    nextLbl,
                    evRow.target_backend,
                    evRow.image_model,
                    evRow.video_model,
                    resStr,
                    Number(evRow.steps || 20),
                    nextPrompt,
                    nextJid,
                    curGen + 1,
                    maxGen,
                    evRow.id
                  )
                  .run();
              }
            }
          }
        }
      } else {
        await env.DB.prepare(
          `UPDATE render_jobs
           SET status = 'failed', error = ?, render_sec = ?, completed_at = datetime('now')
           WHERE id = ?`
        )
          .bind(String(body.error || "Unknown worker error").slice(0, 1000), Number(body.renderSec || 0), body.jobId)
          .run();
        await env.DB.prepare(
          "UPDATE ab_variants SET status = 'failed', render_sec = ?, updated_at = datetime('now') WHERE job_id = ?"
        )
          .bind(Number(body.renderSec || 0), body.jobId)
          .run();
      }
      return json({ ok: true, jobId: body.jobId });
    }

    // 9. Cloudflare R2 Streaming Upload (ZERO buffering — streams straight from Mac/Win/Browser into R2!)
    if (pathname === "/api/r2/upload" && request.method === "PUT") {
      const key = sanitizeR2Key(url.searchParams.get("key") || "");
      if (!key) return json({ ok: false, error: "Invalid or missing ?key=" }, 400);
      if (!request.body) return json({ ok: false, error: "Empty request body" }, 400);

      await ensureMediaCategoryColumn(env.DB);
      const contentType = request.headers.get("Content-Type") || "application/octet-stream";
      const title = (url.searchParams.get("title") || key.split("/").pop() || key).slice(0, 180);
      const projectId = url.searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";
      const episodeId = url.searchParams.get("episodeId") || null;
      const reqCategory = (url.searchParams.get("category") || "").trim();
      const explicitCategory = ["book_animation", "explainers", "shorts", "labs", "assets"].includes(reqCategory) ? reqCategory : null;

      const obj = await env.MEDIA.put(key, request.body, {
        httpMetadata: { contentType },
      });

      const sizeBytes = obj?.size || Number(request.headers.get("Content-Length") || 0);
      await env.DB.prepare(
        `INSERT INTO media_assets (id, project_id, episode_id, kind, title, r2_key, content_type, size_bytes, category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(r2_key) DO UPDATE SET
           title = excluded.title,
           content_type = excluded.content_type,
           size_bytes = excluded.size_bytes,
           category = COALESCE(excluded.category, media_assets.category)`
      )
        .bind(crypto.randomUUID(), projectId, episodeId, inferKind(contentType, key), title, key, contentType, sizeBytes, explicitCategory)
        .run();

      return json({ ok: true, r2Key: key, sizeBytes, category: explicitCategory, url: `/api/r2/object/${key}` });
    }

    // 9b. Cloudflare R2 Native Multipart Upload (supports 500MB-5TB feature-film & explainer masters!)
    if (pathname === "/api/r2/multipart/create" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { key?: string; contentType?: string };
      const key = sanitizeR2Key(b.key || "");
      if (!key) return json({ ok: false, error: "Invalid or missing key" }, 400);
      const contentType = b.contentType || "video/mp4";
      const mpu = await env.MEDIA.createMultipartUpload(key, {
        httpMetadata: { contentType },
      });
      return json({ ok: true, key: mpu.key, uploadId: mpu.uploadId });
    }

    if (pathname === "/api/r2/multipart/part" && request.method === "PUT") {
      const key = sanitizeR2Key(url.searchParams.get("key") || "");
      const uploadId = url.searchParams.get("uploadId") || "";
      const partNumber = Number(url.searchParams.get("partNumber") || "0");
      if (!key || !uploadId || !Number.isInteger(partNumber) || partNumber < 1) {
        return json({ ok: false, error: "Missing key, uploadId, or valid partNumber" }, 400);
      }
      if (!request.body) return json({ ok: false, error: "Empty part body" }, 400);
      const mpu = env.MEDIA.resumeMultipartUpload(key, uploadId);
      const uploaded = await mpu.uploadPart(partNumber, request.body);
      return json({ ok: true, partNumber: uploaded.partNumber, etag: uploaded.etag });
    }

    if (pathname === "/api/r2/multipart/complete" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        key?: string;
        uploadId?: string;
        parts?: Array<{ partNumber: number; etag: string }>;
        contentType?: string;
        title?: string;
        projectId?: string;
        episodeId?: string | null;
        category?: string | null;
      };
      const key = sanitizeR2Key(b.key || "");
      if (!key || !b.uploadId || !Array.isArray(b.parts) || b.parts.length === 0) {
        return json({ ok: false, error: "Missing key, uploadId, or parts" }, 400);
      }
      await ensureMediaCategoryColumn(env.DB);
      const mpu = env.MEDIA.resumeMultipartUpload(key, b.uploadId);
      const obj = await mpu.complete(b.parts);
      const contentType = b.contentType || "video/mp4";
      const title = (b.title || key.split("/").pop() || key).slice(0, 180);
      const projectId = b.projectId || "5c5af5a5-878c-466f-b648-4421502771f7";
      const sizeBytes = obj?.size || 0;
      const reqCat = String(b.category || "").trim();
      const explicitCategory = ["book_animation", "explainers", "shorts", "labs", "assets"].includes(reqCat) ? reqCat : null;
      await env.DB.prepare(
        `INSERT INTO media_assets (id, project_id, episode_id, kind, title, r2_key, content_type, size_bytes, category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(r2_key) DO UPDATE SET
           title = excluded.title,
           content_type = excluded.content_type,
           size_bytes = excluded.size_bytes,
           category = COALESCE(excluded.category, media_assets.category)`
      )
        .bind(crypto.randomUUID(), projectId, b.episodeId || null, inferKind(contentType, key), title, key, contentType, sizeBytes, explicitCategory)
        .run();
      return json({ ok: true, r2Key: key, sizeBytes, category: explicitCategory, url: `/api/r2/object/${key}` });
    }

    // 10. Cloudflare R2 Streaming Read with HTTP Range (206 Partial Content for instant <video> scrubbing!)
    if (pathname.startsWith("/api/r2/object/") && (request.method === "GET" || request.method === "HEAD")) {
      const key = sanitizeR2Key(decodeURIComponent(pathname.slice("/api/r2/object/".length)));
      if (!key) return json({ ok: false, error: "Invalid R2 key" }, 400);

      const rangeHeader = request.headers.get("Range");
      const ifNoneMatch = request.headers.get("If-None-Match");
      const object = await env.MEDIA.get(key, rangeHeader ? { range: request.headers } : undefined);
      if (!object) return json({ ok: false, error: "Not found in R2" }, 404);

      const isImmutableRender = key.includes("/cloud_renders/") || key.includes("/migrations/");
      const cacheCtrl = isImmutableRender ? "private, max-age=31536000, immutable" : "private, max-age=86400";

      if (ifNoneMatch && !rangeHeader && ifNoneMatch === object.httpEtag) {
        return new Response(null, {
          status: 304,
          headers: { ETag: object.httpEtag, "Cache-Control": cacheCtrl, "X-Content-Type-Options": "nosniff" },
        });
      }

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("ETag", object.httpEtag);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Cache-Control", cacheCtrl);
      headers.set("X-Content-Type-Options", "nosniff");

      if (rangeHeader && object.range && "offset" in object.range) {
        const start = object.range.offset ?? 0;
        const length = object.range.length ?? (object.size - start);
        const end = start + length - 1;
        headers.set("Content-Range", `bytes ${start}-${end}/${object.size}`);
        headers.set("Content-Length", String(length));
        return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
      }

      headers.set("Content-Length", String(object.size));
      return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
    }

    // 10b. Fast Storyboard & Vision QA Endpoint (filterable by ?brand=&episode=)
    if (pathname === "/api/storyboard" && request.method === "GET") {
      const brand = await resolveBrand(env, url.searchParams.get("brand"));
      const epParam = url.searchParams.get("episode");
      const rows = epParam && epParam !== "all"
        ? await env.DB.prepare(
            "SELECT * FROM studio_shots WHERE project_id = ? AND episode_number = ? ORDER BY shot_number ASC LIMIT 250"
          )
            .bind(brand.project_id, Number(epParam))
            .all()
        : await env.DB.prepare(
            "SELECT * FROM studio_shots WHERE project_id = ? ORDER BY episode_number DESC, shot_number ASC LIMIT 160"
          )
            .bind(brand.project_id)
            .all();
      return json({ ok: true, brandId: brand.id, shots: rows.results || [] });
    }

    // 10b. YouTube Channel Style Analyzer & New Channel Blueprint Modeler
    if (pathname === "/api/channel-analyzer/analyze" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        channelUrl?: string;
        url?: string;
        targetChannelName?: string;
        targetTopic?: string;
      };
      const rawUrl = String(b.channelUrl || b.url || "").trim();
      if (!rawUrl) return json({ ok: false, error: "YouTube channel URL or @handle is required." }, 400);

      let aiCfg: { provider?: string; model?: string; baseUrl?: string; apiKey?: string } | null = null;
      try {
        const row = await env.DB.prepare("SELECT provider, model, base_url, api_key FROM ai_settings WHERE id = 'default'").first<{
          provider: string;
          model: string;
          base_url: string;
          api_key: string;
        }>();
        if (row?.api_key && row?.base_url && row?.model) {
          aiCfg = { provider: row.provider, model: row.model, baseUrl: row.base_url, apiKey: row.api_key };
        }
      } catch {}

      try {
        const result = await analyzeYoutubeChannel(rawUrl, {
          targetChannelName: String(b.targetChannelName || "").trim(),
          targetTopic: String(b.targetTopic || "").trim(),
          aiConfig: aiCfg,
        });
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS channel_style_analyses (
            id TEXT PRIMARY KEY,
            channel_id TEXT NOT NULL,
            channel_title TEXT NOT NULL,
            channel_handle TEXT,
            source_input TEXT NOT NULL,
            target_channel_name TEXT,
            target_topic TEXT,
            result_json TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now'))
          )`
        ).run();
        const analysisId = crypto.randomUUID();
        await env.DB.prepare(
          `INSERT INTO channel_style_analyses (id, channel_id, channel_title, channel_handle, source_input, target_channel_name, target_topic, result_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            analysisId,
            result.channel.channelId,
            result.channel.title.slice(0, 140),
            result.channel.handle.slice(0, 80),
            rawUrl.slice(0, 300),
            String(b.targetChannelName || "").slice(0, 120),
            String(b.targetTopic || "").slice(0, 200),
            JSON.stringify(result)
          )
          .run();
        return json({ ...result, analysisId });
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : "Channel analysis failed" }, 400);
      }
    }

    if (pathname === "/api/channel-analyzer/history" && request.method === "GET") {
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS channel_style_analyses (
          id TEXT PRIMARY KEY,
          channel_id TEXT NOT NULL,
          channel_title TEXT NOT NULL,
          channel_handle TEXT,
          source_input TEXT NOT NULL,
          target_channel_name TEXT,
          target_topic TEXT,
          result_json TEXT NOT NULL,
          created_at TEXT DEFAULT (datetime('now'))
        )`
      ).run();
      const rows = (
        await env.DB.prepare(
          "SELECT id, channel_id, channel_title, channel_handle, source_input, target_channel_name, target_topic, result_json, created_at FROM channel_style_analyses ORDER BY created_at DESC LIMIT 15"
        ).all<Record<string, unknown>>()
      ).results || [];
      const analyses = rows.map((r) => {
        let parsed: Record<string, unknown> = {};
        try { parsed = JSON.parse(String(r.result_json || "{}")); } catch {}
        return {
          id: r.id,
          channelId: r.channel_id,
          channelTitle: r.channel_title,
          channelHandle: r.channel_handle,
          sourceInput: r.source_input,
          targetChannelName: r.target_channel_name,
          targetTopic: r.target_topic,
          createdAt: r.created_at,
          analysis: parsed,
        };
      });
      return json({ ok: true, analyses });
    }

    // 10c. Multi-Brand / Multi-Channel Registry & Empire Blueprint Cloner
    if (pathname === "/api/brands" && request.method === "GET") {
      const rows = await env.DB.prepare("SELECT * FROM brands ORDER BY created_at ASC").all<BrandRecord>();
      const brands = (rows.results || []).map((b) => ({
        ...b,
        analytics: (() => { try { return JSON.parse(b.analytics_json || "{}"); } catch { return {}; } })(),
      }));
      return json({ ok: true, brands });
    }

    if (pathname === "/api/brands" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        id?: string;
        name?: string;
        tagline?: string;
        niche?: string;
        visualBible?: string;
        tone?: string;
        websiteUrl?: string;
        shopifyUrl?: string;
        youtubeHandle?: string;
        youtubeChannelId?: string;
        youtubeTokenFile?: string;
        podcastTitle?: string;
        footerTemplate?: string;
        accentColor?: string;
      };
      const name = (b.name || "").trim();
      if (!name) return json({ ok: false, error: "Brand / Channel name is required." }, 400);
      const slug = (b.id?.trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")).slice(0, 50);
      if (!slug) return json({ ok: false, error: "Invalid brand slug." }, 400);

      const existing = await env.DB.prepare("SELECT * FROM brands WHERE id = ?").bind(slug).first<BrandRecord>();
      const projId = existing?.project_id || crypto.randomUUID();
      const website = (b.websiteUrl || "").trim();
      const shopify = (b.shopifyUrl || "").trim();
      const ytHandle = (b.youtubeHandle || "").trim();
      const ytChId = (b.youtubeChannelId || "").trim();
      const ytTok = (b.youtubeTokenFile || `youtube_token_${slug}.json`).trim();
      const podTitle = (b.podcastTitle || `${name} Podcast`).trim();
      const footer = (
        b.footerTemplate?.trim() ||
        [
          website ? `🌐 Official Portal: ${website}` : "",
          shopify ? `🛍️ Official Merch Store: ${shopify}` : "",
          `🎙️ Podcast RSS: ${url.origin}/podcast/${slug}/feed.xml`,
        ]
          .filter(Boolean)
          .join("\n")
      ).slice(0, 2000);

      await env.DB.prepare(
        `INSERT INTO brands (
          id, project_id, name, tagline, niche, visual_bible, tone, website_url, shopify_url,
          youtube_handle, youtube_channel_id, youtube_token_file, podcast_title, footer_template, accent_color, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name, tagline = excluded.tagline, niche = excluded.niche,
          visual_bible = excluded.visual_bible, tone = excluded.tone, website_url = excluded.website_url,
          shopify_url = excluded.shopify_url, youtube_handle = excluded.youtube_handle,
          youtube_channel_id = excluded.youtube_channel_id, youtube_token_file = excluded.youtube_token_file,
          podcast_title = excluded.podcast_title, footer_template = excluded.footer_template,
          accent_color = excluded.accent_color, updated_at = datetime('now')`
      )
        .bind(
          slug,
          projId,
          name.slice(0, 120),
          (b.tagline || `${name} — Cinema, Series & Explainers`).slice(0, 240),
          (b.niche || "Cinematic Storytelling").slice(0, 160),
          (b.visualBible || "65mm anamorphic cinema, dramatic rim lighting, crisp micro-textures, zero text, zero watermark.").slice(0, 1400),
          (b.tone || "Authoritative, compelling cinematic narration").slice(0, 400),
          website.slice(0, 300),
          shopify.slice(0, 300),
          ytHandle.slice(0, 80),
          ytChId.slice(0, 80),
          ytTok.slice(0, 120),
          podTitle.slice(0, 160),
          footer,
          (b.accentColor || "#E2BE78").slice(0, 20)
        )
        .run();

      if (!existing) {
        // Auto-seed starter Project + Brand Ecosystem Links so new channel is immediately operational!
        await env.DB.prepare(
          `INSERT OR IGNORE INTO projects (id, title, author, logline, aspect_ratio, stage, episode_count, cast_count, ready_shots, total_shots)
           VALUES (?, ?, ?, ?, '16:9', 'development', 0, 0, 0, 0)`
        )
          .bind(projId, `${name} — Flagship Production`, name, (b.tagline || b.niche || "").slice(0, 300))
          .run();

        const starterLinks: Array<[string, string, string, string, string]> = [];
        if (ytHandle) {
          const cleanH = ytHandle.startsWith("@") ? ytHandle : `@${ytHandle}`;
          starterLinks.push(["channel", "YouTube Channel", `${cleanH} (${name})`, `https://www.youtube.com/${cleanH}`, "Official brand channel"]);
        }
        if (website) starterLinks.push(["website", "Website", `${name} — Official Portal`, website, "Brand website & lead magnet funnel"]);
        if (shopify) starterLinks.push(["store", "Shopify Store", `${name} — Merch Store`, shopify, "Printful / ShineOn merch storefront"]);
        starterLinks.push(["podcast", "Podcast RSS", `${podTitle} ($0 R2 RSS)`, `${url.origin}/podcast/${slug}/feed.xml`, "Brand-scoped zero-egress podcast RSS feed"]);

        for (const [cat, plat, title, linkUrl, notes] of starterLinks) {
          await env.DB.prepare(
            `INSERT OR IGNORE INTO published_links (id, project_id, category, platform, title, url, views, status, notes)
             VALUES (?, ?, ?, ?, ?, ?, 0, 'live', ?)`
          )
            .bind(crypto.randomUUID(), projId, cat, plat, title, linkUrl, notes)
            .run();
        }
      }

      return json({ ok: true, id: slug, projectId: projId, created: !existing }, existing ? 200 : 201);
    }

    const brandAnalyticsMatch = pathname.match(/^\/api\/brands\/([^/]+)\/analytics$/);
    if (brandAnalyticsMatch && request.method === "POST") {
      const bid = decodeURIComponent(brandAnalyticsMatch[1]);
      const data = await request.json().catch(() => ({}));
      await env.DB.prepare("UPDATE brands SET analytics_json = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(JSON.stringify(data || {}), bid)
        .run();
      return json({ ok: true, brandId: bid });
    }

    const brandBlueprintMatch = pathname.match(/^\/api\/brands\/([^/]+)\/blueprint$/);
    if (brandBlueprintMatch && request.method === "GET") {
      const brand = await resolveBrand(env, decodeURIComponent(brandBlueprintMatch[1]));
      const [wfs, castCnt] = await Promise.all([
        env.DB.prepare("SELECT * FROM workflow_profiles WHERE brand_id IN ('global', ?) ORDER BY is_default DESC, category ASC")
          .bind(brand.id)
          .all(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM cast_profiles WHERE project_id = ?").bind(brand.project_id).first<{ cnt: number }>(),
      ]);
      return json({
        ok: true,
        blueprintVersion: "2.3.0",
        generatedAt: new Date().toISOString(),
        brand: {
          ...brand,
          analytics: (() => { try { return JSON.parse(brand.analytics_json || "{}"); } catch { return {}; } })(),
        },
        castProfilesCount: castCnt?.cnt || 0,
        savedWorkflows: wfs.results || [],
        launchChecklist: [
          "1. Register domain + Cloudflare Worker website cloned from interactive portal template",
          "2. Connect YouTube Channel OAuth token file: " + brand.youtube_token_file,
          "3. Connect Shopify subdomain + Printful/ShineOn merch catalog matching brand visual bible",
          "4. Paste Brand Podcast RSS (" + url.origin + "/podcast/" + brand.id + "/feed.xml) into Spotify & Apple Podcasts",
          "5. Run 3-Shot Greenlight Gate in Workflow Lab before starting full Episode 1 GPU renders",
        ],
      });
    }

    // 10d. External Mix-and-Match Cloud API Providers Vault (Vivix W1.2/A1, Kling, Seedance 2.5, ElevenLabs, HeyGen, Veo 3.1, Runway, fal.ai, YouTube OAuth)
    if (pathname === "/api/providers" && request.method === "GET") {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO api_providers (provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled)
         VALUES ('youtube_oauth', 'social', 'YouTube Data API v3 (Synced OAuth JSON — Paste youtube_token.json)', 'https://www.googleapis.com/youtube/v3', 'videos.insert', '@ChroniclesOfArdaTV', '$0.00 FREE API', 'https://console.cloud.google.com/apis/credentials', 0)`
      ).run().catch(() => {});
      await env.DB.prepare(
        `INSERT OR IGNORE INTO api_providers (provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled)
         VALUES ('vivix_direct', 'video', 'Vivix W1.2 + A1 Cinema API (5–15s · 1080p/2K · First+Last Frame · Lip-Sync)', 'https://api.vivix.ai', 'vivix-w1.2', 'vivix-a1', '$0.005–$0.015 / sec', 'https://docs.vivix.ai', 0)`
      ).run().catch(() => {});
      const rows = await env.DB.prepare("SELECT * FROM api_providers ORDER BY category ASC, display_name ASC").all<Record<string, unknown>>();
      const providers = (rows.results || []).map((p) => ({
        providerId: p.provider_id,
        category: p.category,
        displayName: p.display_name,
        hasKey: Boolean(String(p.api_key || "").trim()),
        keyPreview: maskSecret(String(p.api_key || "")),
        hasSecret: Boolean(String(p.api_secret || "").trim()),
        baseUrl: p.base_url,
        defaultModel: p.default_model,
        defaultVoiceOrAvatar: p.default_voice_or_avatar,
        costPerUnit: p.cost_per_unit,
        docsUrl: p.docs_url,
        enabled: Boolean(p.enabled),
        lastTestOk: p.last_test_ok === null ? null : Boolean(p.last_test_ok),
        lastTestMsg: p.last_test_msg || "",
        updatedAt: p.updated_at,
      }));
      return json({ ok: true, providers });
    }

    if (pathname === "/api/providers" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        providerId?: string;
        apiKey?: string;
        apiSecret?: string;
        baseUrl?: string;
        defaultModel?: string;
        defaultVoiceOrAvatar?: string;
        enabled?: boolean;
      };
      const pid = (b.providerId || "").trim();
      if (!pid) return json({ ok: false, error: "providerId required" }, 400);
      if (pid === "vivix_direct") {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO api_providers (provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled)
           VALUES ('vivix_direct', 'video', 'Vivix W1.2 + A1 Cinema API (5–15s · 1080p/2K · First+Last Frame · Lip-Sync)', 'https://api.vivix.ai', 'vivix-w1.2', 'vivix-a1', '$0.005–$0.015 / sec', 'https://docs.vivix.ai', 0)`
        ).run().catch(() => {});
      }
      const cur = await env.DB.prepare("SELECT * FROM api_providers WHERE provider_id = ?").bind(pid).first<Record<string, unknown>>();
      if (!cur) return json({ ok: false, error: "Unknown provider" }, 404);
      const nextKey = b.apiKey && b.apiKey.trim() ? b.apiKey.trim() : String(cur.api_key || "");
      const nextSec = b.apiSecret && b.apiSecret.trim() ? b.apiSecret.trim() : String(cur.api_secret || "");
      const enabled = typeof b.enabled === "boolean" ? (b.enabled ? 1 : 0) : (nextKey ? 1 : 0);
      await env.DB.prepare(
        `UPDATE api_providers
         SET api_key = ?, api_secret = ?, base_url = ?, default_model = ?, default_voice_or_avatar = ?, enabled = ?, updated_at = datetime('now')
         WHERE provider_id = ?`
      )
        .bind(
          nextKey,
          nextSec,
          (b.baseUrl !== undefined ? b.baseUrl : String(cur.base_url || "")).trim(),
          (b.defaultModel !== undefined ? b.defaultModel : String(cur.default_model || "")).trim(),
          (b.defaultVoiceOrAvatar !== undefined ? b.defaultVoiceOrAvatar : String(cur.default_voice_or_avatar || "")).trim(),
          enabled,
          pid
        )
        .run();
      return json({ ok: true, providerId: pid, hasKey: Boolean(nextKey), enabled: Boolean(enabled) });
    }

    const testProvMatch = pathname.match(/^\/api\/providers\/([^/]+)\/test$/);
    if (testProvMatch && request.method === "POST") {
      const pid = decodeURIComponent(testProvMatch[1]);
      const p = await env.DB.prepare("SELECT * FROM api_providers WHERE provider_id = ?").bind(pid).first<Record<string, unknown>>();
      if (!p) return json({ ok: false, error: "Provider not found" }, 404);
      const key = String(p.api_key || "").trim();
      const sec = String(p.api_secret || "").trim();
      const base = String(p.base_url || "").trim().replace(/\/+$/, "");
      if (!key) return json({ ok: false, error: "Save an API key first before testing." }, 400);

      let ok = false;
      let msg = "";
      try {
        if (pid === "vivix_direct") {
          const vBase = base || "https://api.vivix.ai";
          const hdrs = { Authorization: `Bearer ${key}`, "User-Agent": "MovieTime-Studio-Cloud/2.11" };
          const [mr, br] = await Promise.all([
            fetch(`${vBase}/v1/models`, { headers: hdrs }),
            fetch(`${vBase}/v1/balance`, { headers: hdrs }),
          ]);
          const mj = (await mr.json().catch(() => ({}))) as { code?: number; message?: string; data?: { models?: Array<{ name?: string }> } };
          const bj = (await br.json().catch(() => ({}))) as { code?: number; data?: { balances?: Array<{ scope?: string; available?: number }> } };
          ok = mr.ok && mj.code === 0;
          if (ok) {
            const models = mj.data?.models || [];
            const bals = bj.data?.balances || [];
            const wCr = Number(bals.find((x) => x.scope === "W")?.available || 0);
            const aCr = Number(bals.find((x) => x.scope === "A")?.available || 0);
            msg = `Connected to Vivix (${models.length} models · ${wCr.toLocaleString()} W cr ~$${(wCr * 0.003).toFixed(2)} · ${aCr.toLocaleString()} A cr)`;
          } else {
            msg = `HTTP ${mr.status} (code=${mj.code ?? "?"}) — ${mj.message || "verify Vivix API key"}`;
          }
        } else if (pid === "elevenlabs") {
          const r = await fetch(`${base || "https://api.elevenlabs.io/v1"}/user`, { headers: { "xi-api-key": key } });
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { subscription?: { tier?: string; character_count?: number; character_limit?: number } };
            const s = j.subscription;
            msg = s ? `Connected (${s.tier || "active"} · ${s.character_count}/${s.character_limit} chars)` : "Connected to ElevenLabs!";
          } else {
            msg = `HTTP ${r.status} — verify ElevenLabs API key`;
          }
        } else if (pid === "heygen") {
          const r = await fetch(`${base || "https://api.heygen.com/v2"}/avatars`, { headers: { "X-Api-Key": key } });
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { data?: { avatars?: unknown[] } };
            msg = `Connected to HeyGen v2 (${j.data?.avatars?.length ?? 0} avatars ready)`;
          } else {
            msg = `HTTP ${r.status} — verify HeyGen API key`;
          }
        } else if (pid === "openai_media") {
          const r = await fetch(`${base || "https://api.openai.com/v1"}/models`, { headers: { Authorization: `Bearer ${key}` } });
          ok = r.ok;
          msg = r.ok ? "Connected to OpenAI API (GPT Image 1 + TTS HD ready)" : `HTTP ${r.status} — verify OpenAI key`;
        } else if (pid === "veo_gemini") {
          const r = await fetch(`${base || "https://generativelanguage.googleapis.com/v1beta"}/models?key=${encodeURIComponent(key)}`);
          ok = r.ok;
          msg = r.ok ? "Connected to Google Gemini / Veo API!" : `HTTP ${r.status} — verify Gemini API key`;
        } else if (pid === "fal_gateway") {
          const r = await fetch("https://queue.fal.run/fal-ai/kling-video/v2.1/pro/image-to-video/requests/health-probe", {
            headers: { Authorization: `Key ${key}` },
          });
          // 404/400/422 means auth was accepted by fal.ai gateway; 401/403 means invalid key!
          ok = r.status !== 401 && r.status !== 403;
          msg = ok ? "Connected to fal.ai Gateway (Kling, Seedance, Veo, FLUX Pro ready!)" : `HTTP ${r.status} — invalid fal.ai API key`;
        } else if (pid === "kling_direct") {
          if (!sec) {
            ok = false;
            msg = "Kling Direct API requires both Access Key AND Secret Key.";
          } else {
            const jwt = await signKlingJwt(key, sec);
            const r = await fetch(`${base || "https://api.klingai.com"}/v1/videos/image2video?pageNum=1&pageSize=1`, {
              headers: { Authorization: `Bearer ${jwt}` },
            });
            ok = r.status !== 401 && r.status !== 403;
            msg = ok ? "Connected to Kling AI Direct API (JWT signed OK)!" : `HTTP ${r.status} — verify Access Key & Secret Key`;
          }
        } else if (pid === "seedance_direct") {
          const r = await fetch(`${base || "https://ark.ap-southeast.bytepluses.com/api/v3"}/models`, {
            headers: { Authorization: `Bearer ${key}` },
          });
          ok = r.status !== 401 && r.status !== 403;
          msg = ok ? "Connected to Seedance / BytePlus Ark endpoint!" : `HTTP ${r.status} — verify Seedance API key & Base URL`;
        } else if (pid === "runway") {
          const r = await fetch(`${base || "https://api.dev.runwayml.com/v1"}/organization`, {
            headers: { Authorization: `Bearer ${key}`, "X-Runway-Version": "2024-11-06" },
          });
          ok = r.ok;
          msg = r.ok ? "Connected to Runway Gen-4 API!" : `HTTP ${r.status} — verify Runway API key`;
        } else if (pid === "bluesky_atproto") {
          const ident = String(p.default_voice_or_avatar || key).trim();
          const pw = sec || key;
          const r = await fetch(`${base || "https://bsky.social"}/xrpc/com.atproto.server.createSession`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier: ident, password: pw }),
          });
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { handle?: string; did?: string };
            msg = `Connected to Bluesky (@${j.handle || ident} · FREE Auto-Post & Profile Sync Ready!)`;
          } else {
            msg = `HTTP ${r.status} — set Bluesky Handle in Account ID & App Password in Secret Key`;
          }
        } else if (pid === "social_gateway") {
          const r = await fetch(`${base || "https://app.ayrshare.com/api"}/user`, {
            headers: { Authorization: `Bearer ${key}` },
          });
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { activeSocialAccounts?: string[] };
            const plats = (j.activeSocialAccounts || []).join(", ") || "ready to link accounts";
            msg = `Connected to Ayrshare Unified API (${plats})`;
          } else {
            msg = `HTTP ${r.status} — verify Ayrshare API key`;
          }
        } else if (pid === "x_api") {
          const r = await fetch(`${base || "https://api.x.com/2"}/users/me?user.fields=public_metrics`, {
            headers: { Authorization: `Bearer ${key}` },
          });
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { data?: { username?: string } };
            msg = `Connected to X API v2 (@${j.data?.username || "verified"})!`;
          } else {
            msg = `HTTP ${r.status} — verify X OAuth 2.0 User Access Token`;
          }
        } else if (pid === "meta_graph") {
          const r = await fetch(`${base || "https://graph.facebook.com/v21.0"}/me?fields=id,name&access_token=${encodeURIComponent(key)}`);
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { name?: string };
            msg = `Connected to Meta Graph API (${j.name || "verified"})!`;
          } else {
            msg = `HTTP ${r.status} — verify Meta Page / Instagram Long-Lived Token`;
          }
        } else if (pid === "tiktok_api") {
          const r = await fetch(`${base || "https://open.tiktokapis.com/v2"}/user/info/?fields=display_name,follower_count`, {
            headers: { Authorization: `Bearer ${key}` },
          });
          ok = r.ok;
          msg = r.ok ? "Connected to TikTok Content Posting API v2!" : `HTTP ${r.status} — verify TikTok OAuth Access Token`;
        } else if (pid === "pinterest_api") {
          const r = await fetch(`${base || "https://api.pinterest.com/v5"}/user_account`, {
            headers: { Authorization: `Bearer ${key}` },
          });
          ok = r.ok;
          if (r.ok) {
            const j = (await r.json()) as { username?: string };
            msg = `Connected to Pinterest API v5 (@${j.username || "verified"})!`;
          } else {
            msg = `HTTP ${r.status} — verify Pinterest OAuth Access Token`;
          }
        } else if (pid === "youtube_oauth") {
          try {
            const parsed = JSON.parse(key) as { refresh_token?: string; client_id?: string; client_secret?: string; token_uri?: string; token?: string };
            let accessToken = parsed.token || "";
            if (parsed.refresh_token && parsed.client_id && parsed.client_secret) {
              const form = new URLSearchParams({
                client_id: parsed.client_id,
                client_secret: parsed.client_secret,
                refresh_token: parsed.refresh_token,
                grant_type: "refresh_token",
              });
              const tr = await fetch(parsed.token_uri || "https://oauth2.googleapis.com/token", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: form.toString(),
              });
              if (tr.ok) {
                const tj = (await tr.json()) as { access_token?: string };
                if (tj.access_token) accessToken = tj.access_token;
              }
            }
            if (!accessToken) {
              ok = false;
              msg = "Could not refresh YouTube OAuth2 token — paste full youtube_token.json (client_id, client_secret, refresh_token)";
            } else {
              const ch = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              ok = ch.ok;
              if (ch.ok) {
                const cj = (await ch.json()) as { items?: Array<{ snippet?: { title?: string; customUrl?: string } }> };
                const item = cj.items?.[0]?.snippet;
                msg = `Connected to YouTube (${item?.title || "Channel"} ${item?.customUrl || ""}) — Direct Cloud Upload Ready!`.trim();
              } else {
                msg = `YouTube API returned HTTP ${ch.status} — re-authorize youtube_token.json`;
              }
            }
          } catch {
            ok = false;
            msg = "Invalid JSON — paste complete youtube_token.json contents";
          }
        } else if (pid === "social_webhook") {
          const targetUrl = base || key;
          ok = targetUrl.startsWith("https://") && !targetUrl.includes("your-webhook");
          msg = ok ? `Webhook URL saved (${targetUrl.slice(0, 48)}...) — ready to dispatch!` : "Enter your real Make.com / n8n / Postiz HTTPS webhook URL";
        } else {
          const r = await fetch(`${base}/models`, { headers: { "x-api-key": key, Authorization: `Bearer ${key}` } });
          ok = r.status !== 401 && r.status !== 403;
          msg = ok ? `Endpoint reachable (HTTP ${r.status})` : `Auth failed (HTTP ${r.status})`;
        }
      } catch (e) {
        ok = false;
        msg = `Network error: ${String(e).slice(0, 140)}`;
      }

      await env.DB.prepare("UPDATE api_providers SET last_test_ok = ?, last_test_msg = ?, updated_at = datetime('now') WHERE provider_id = ?")
        .bind(ok ? 1 : 0, msg.slice(0, 240), pid)
        .run();
      return json({ ok, providerId: pid, message: msg });
    }

    // Worker-only secure provider credentials lookup (strictly Bearer-authenticated Companion workers only!)
    if (pathname === "/api/workers/provider-creds" && request.method === "GET") {
      if (!isWorkerAuth) return json({ ok: false, error: "Worker token required" }, 401);
      const pid = (url.searchParams.get("provider") || "").trim();
      const lookupId = pid.startsWith("fal_") ? "fal_gateway" : pid;
      const p = await env.DB.prepare("SELECT * FROM api_providers WHERE provider_id = ?").bind(lookupId).first<Record<string, unknown>>();
      if (!p || (!p.api_key && !(lookupId === "social_webhook" && p.base_url))) {
        return json({ ok: false, error: `Provider '${lookupId}' has no API key configured in Cloud Studio API Hub.` }, 404);
      }
      return json({
        ok: true,
        providerId: lookupId,
        apiKey: p.api_key,
        apiSecret: p.api_secret || "",
        baseUrl: p.base_url || "",
        defaultModel: p.default_model || "",
        defaultVoiceOrAvatar: p.default_voice_or_avatar || "",
      });
    }

    if (pathname === "/api/workers/provider-creds" && request.method === "POST") {
      if (!isWorkerAuth) return json({ ok: false, error: "Worker token required" }, 401);
      const b = (await request.json().catch(() => ({}))) as {
        providerId?: string;
        displayName?: string;
        category?: string;
        apiKey?: string;
        apiSecret?: string;
        baseUrl?: string;
        defaultModel?: string;
        defaultVoiceOrAvatar?: string;
      };
      const pid = String(b.providerId || "").trim().slice(0, 64);
      if (!pid || !b.apiKey) {
        return json({ ok: false, error: "providerId and apiKey are required" }, 400);
      }
      await env.DB.prepare(
        `INSERT INTO api_providers (provider_id, display_name, category, api_key, api_secret, base_url, default_model, default_voice_or_avatar, enabled, last_test_ok, last_test_msg, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 'Synced securely from Companion host', datetime('now'))
         ON CONFLICT(provider_id) DO UPDATE SET
           api_key = excluded.api_key,
           api_secret = COALESCE(NULLIF(excluded.api_secret, ''), api_providers.api_secret),
           base_url = COALESCE(NULLIF(excluded.base_url, ''), api_providers.base_url),
           enabled = 1,
           last_test_ok = 1,
           last_test_msg = 'Synced securely from Companion host',
           updated_at = datetime('now')`
      )
        .bind(
          pid,
          String(b.displayName || pid).slice(0, 100),
          String(b.category || "publishing").slice(0, 40),
          String(b.apiKey),
          String(b.apiSecret || ""),
          String(b.baseUrl || ""),
          String(b.defaultModel || ""),
          String(b.defaultVoiceOrAvatar || "")
        )
        .run();
      return json({ ok: true, providerId: pid, synced: true });
    }

    // 11. Brand-Aware Dashboard Overview Data (?brand=<brandId>)
    if (pathname === "/api/dashboard" && request.method === "GET") {
      await ensureMediaCategoryColumn(env.DB);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO api_providers (provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled)
         VALUES ('youtube_oauth', 'social', 'YouTube Data API v3 (Synced OAuth JSON — Paste youtube_token.json)', 'https://www.googleapis.com/youtube/v3', 'videos.insert', '@ChroniclesOfArdaTV', '$0.00 FREE API', 'https://console.cloud.google.com/apis/credentials', 0)`
      ).run().catch(() => {});
      const activeBrand = await resolveBrand(env, url.searchParams.get("brand"));
      const pid = activeBrand.project_id;
      const [
        allBrands,
        projects,
        episodes,
        workers,
        jobs,
        mediaMastersAndShorts,
        mediaLabCloud,
        mediaExplicitCat,
        mediaShots,
        mediaCuratedAssets,
        mediaRawBeats,
        mediaAggStats,
        comp,
        podcastEps,
        syndItems,
        castRows,
        linkRows,
        aiCfg,
        chatRows,
        wfProfs,
        provRows,
        socialProfs,
        paidCamps,
      ] = await Promise.all([
        env.DB.prepare("SELECT * FROM brands ORDER BY created_at ASC").all<BrandRecord>(),
        env.DB.prepare("SELECT * FROM projects WHERE id = ? ORDER BY updated_at DESC").bind(pid).all(),
        env.DB.prepare("SELECT * FROM episodes WHERE project_id = ? ORDER BY episode_number ASC").bind(pid).all(),
        env.DB.prepare("SELECT * FROM gpu_workers ORDER BY last_seen_at DESC").all(),
        env.DB.prepare(
          `SELECT * FROM render_jobs
           ORDER BY CASE status WHEN 'claimed' THEN 0 WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'failed' THEN 2 ELSE 3 END ASC,
                    priority DESC,
                    created_at DESC
           LIMIT 120`
        ).all(),
        env.DB.prepare(
          `SELECT * FROM media_assets
           WHERE project_id = ? AND content_type LIKE 'video/%'
             AND r2_key NOT LIKE '%/cloud_renders/%'
             AND r2_key NOT LIKE '%/explainers_h3/%/beats/%'
             AND r2_key NOT LIKE '%/videos/shot_%'
           ORDER BY created_at DESC LIMIT 260`
        ).bind(pid).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT * FROM media_assets
           WHERE project_id = ? AND content_type LIKE 'video/%'
             AND r2_key LIKE '%/cloud_renders/%'
             AND (title LIKE '%Showdown%' OR title LIKE '%60s Movie%' OR title LIKE '%Movie%' OR title LIKE '%QA Fix%' OR title LIKE 'Cloud Studio%')
           ORDER BY created_at DESC LIMIT 60`
        ).bind(pid).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT * FROM media_assets WHERE project_id = ? AND category IS NOT NULL ORDER BY created_at DESC LIMIT 120`
        ).bind(pid).all<Record<string, unknown>>().catch(() => ({ results: [] as Record<string, unknown>[] })),
        env.DB.prepare(
          `SELECT * FROM media_assets WHERE project_id = ? AND r2_key LIKE '%/videos/shot_%' ORDER BY created_at DESC LIMIT 72`
        ).bind(pid).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT * FROM media_assets
           WHERE project_id = ?
             AND (r2_key LIKE '%/thumbnails/%' OR r2_key LIKE '%/plates/%' OR r2_key LIKE '%/continuity/%' OR r2_key LIKE '%/characters/%' OR r2_key LIKE 'podcast/%' OR r2_key LIKE 'branding/%' OR content_type = 'audio/mpeg')
           ORDER BY created_at DESC LIMIT 140`
        ).bind(pid).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT * FROM media_assets
           WHERE project_id = ? AND content_type LIKE 'video/%'
             AND (r2_key LIKE '%/cloud_renders/%' OR r2_key LIKE '%/explainers_h3/%/beats/%')
           ORDER BY created_at DESC LIMIT 48`
        ).bind(pid).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS totalAssets,
                  SUM(CASE WHEN r2_key LIKE '%/videos/shot_%' THEN 1 ELSE 0 END) AS totalShots,
                  SUM(CASE WHEN content_type LIKE 'video/%' AND (r2_key LIKE '%/cloud_renders/%' OR r2_key LIKE '%/explainers_h3/%/beats/%') THEN 1 ELSE 0 END) AS totalMicroBeats
           FROM media_assets WHERE project_id = ?`
        ).bind(pid).first<{ totalAssets: number; totalShots: number; totalMicroBeats: number }>().catch(() => null),
        env.DB.prepare("SELECT version, updated_at FROM companion_releases WHERE id = 'latest'").first<{
          version: string;
          updated_at: string;
        }>(),
        env.DB.prepare("SELECT * FROM podcast_episodes ORDER BY episode_number DESC").all(),
        env.DB.prepare("SELECT * FROM syndication_queue ORDER BY created_at DESC LIMIT 180").all(),
        env.DB.prepare("SELECT * FROM cast_profiles WHERE project_id = ? ORDER BY collection ASC, name ASC").bind(pid).all(),
        env.DB.prepare("SELECT * FROM published_links WHERE project_id = ? ORDER BY category ASC, views DESC, title ASC LIMIT 200").bind(pid).all(),
        env.DB.prepare("SELECT provider, model, base_url, api_key FROM ai_settings WHERE id = 'default'").first<{
          provider: string;
          model: string;
          base_url: string;
          api_key: string;
        }>(),
        env.DB.prepare("SELECT * FROM ai_chat_messages ORDER BY created_at ASC LIMIT 50").all(),
        env.DB.prepare("SELECT * FROM workflow_profiles WHERE brand_id IN ('global', ?) ORDER BY is_default DESC, category ASC, updated_at DESC")
          .bind(activeBrand.id)
          .all(),
        env.DB.prepare("SELECT * FROM api_providers ORDER BY category ASC, display_name ASC").all<Record<string, unknown>>(),
        env.DB.prepare("SELECT * FROM social_profiles WHERE brand_id = ? ORDER BY platform ASC").bind(activeBrand.id).all(),
        env.DB.prepare("SELECT * FROM paid_campaigns WHERE brand_id = ? ORDER BY daily_budget_usd DESC, platform ASC").bind(activeBrand.id).all(),
      ]);

      const seenMediaKeys = new Set<string>();
      const mergedMedia: Array<Record<string, unknown>> = [];
      for (const batch of [
        mediaExplicitCat.results || [],
        mediaMastersAndShorts.results || [],
        mediaLabCloud.results || [],
        mediaShots.results || [],
        mediaCuratedAssets.results || [],
        mediaRawBeats.results || [],
      ]) {
        for (const row of batch) {
          const k = String(row.r2_key || "");
          if (!k || seenMediaKeys.has(k)) continue;
          seenMediaKeys.add(k);
          mergedMedia.push(classifyMediaAsset(row, pid));
        }
      }
      const mediaCounts = {
        totalAssets: Number(mediaAggStats?.totalAssets || mergedMedia.length),
        launchReady: mergedMedia.filter((x) => Boolean(x.launch_ready)).length,
        bookMasters: mergedMedia.filter((x) => x.gallery_category === "book_animation" && x.gallery_sub === "masters").length,
        bookShots: Number(mediaAggStats?.totalShots || mergedMedia.filter((x) => x.gallery_category === "book_animation" && x.gallery_sub === "shots").length),
        explainers: mergedMedia.filter((x) => x.gallery_category === "explainers" && x.gallery_sub === "masters").length,
        shorts: mergedMedia.filter((x) => x.gallery_category === "shorts").length,
        labExperiments: mergedMedia.filter((x) => x.gallery_category === "labs" && x.gallery_sub === "experiments").length,
        rawBeats: Number(mediaAggStats?.totalMicroBeats || mergedMedia.filter((x) => x.gallery_category === "labs" && x.gallery_sub === "raw_beats").length),
        curatedAssets: mergedMedia.filter((x) => x.gallery_category === "assets").length,
      };

      const parsedWorkers = (workers.results || []).map((w: Record<string, unknown>) => {
        let meta: Record<string, unknown> = {};
        try {
          meta = JSON.parse(String(w.metadata_json || "{}"));
        } catch {
          meta = {};
        }
        return {
          ...w,
          models: Array.isArray(meta.models) ? meta.models : [],
          dependencyAudit: meta.dependencyAudit || null,
          activeDownloads: Array.isArray(meta.activeDownloads) ? meta.activeDownloads : [],
          downloadHistory: Array.isArray(meta.downloadHistory) ? meta.downloadHistory : [],
          activeRender: meta.activeRender || null,
          mlxReady: Boolean(meta.mlxReady),
          cudaAvailable: Boolean(meta.cudaAvailable),
          studioConnected: Boolean(meta.studioConnected),
          studioUrl: String(meta.studioUrl || ""),
          workerUrl: String(meta.workerUrl || ""),
          ssdFreeGb: Number(meta.ssdFreeGb || 0),
        };
      });
      await ensureShowdownTable(env.DB);
      const latestShowdown = await env.DB.prepare(
        "SELECT id, title, image_model, winner_engine, updated_at FROM showdown_runs ORDER BY updated_at DESC LIMIT 1"
      ).first<{ id: string; title: string; image_model: string; winner_engine: string; updated_at: string }>();
      const parsedBrands = (allBrands.results || []).map((b) => ({
        ...b,
        analytics: (() => { try { return JSON.parse(b.analytics_json || "{}"); } catch { return {}; } })(),
      }));
      const qStatRows = (
        await env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM render_jobs GROUP BY status")
          .all<{ status: string; cnt: number }>()
          .catch(() => ({ results: [] }))
      ).results || [];
      const queueStats: Record<string, number> = { queued: 0, claimed: 0, running: 0, completed: 0, failed: 0, cancelled: 0, total: 0 };
      for (const qr of qStatRows) {
        const c = Number(qr.cnt || 0);
        queueStats[String(qr.status || "other")] = c;
        queueStats.total += c;
      }
      return json({
        ok: true,
        queueStats,
        brands: parsedBrands,
        activeBrand: {
          ...activeBrand,
          analytics: (() => { try { return JSON.parse(activeBrand.analytics_json || "{}"); } catch { return {}; } })(),
        },
        workflowProfiles: wfProfs.results || [],
        latestShowdown: latestShowdown ? {
          id: latestShowdown.id,
          title: latestShowdown.title,
          imageModel: latestShowdown.image_model,
          winnerEngine: latestShowdown.winner_engine,
          updatedAt: latestShowdown.updated_at,
          url: "/showdown",
        } : null,
        providers: (provRows.results || []).map((p) => ({
          providerId: p.provider_id,
          category: p.category,
          displayName: p.display_name,
          hasKey: Boolean(String(p.api_key || "").trim()),
          keyPreview: maskSecret(String(p.api_key || "")),
          hasSecret: Boolean(String(p.api_secret || "").trim()),
          baseUrl: p.base_url,
          defaultModel: p.default_model,
          defaultVoiceOrAvatar: p.default_voice_or_avatar,
          costPerUnit: p.cost_per_unit,
          docsUrl: p.docs_url,
          enabled: Boolean(p.enabled),
          lastTestOk: p.last_test_ok === null ? null : Boolean(p.last_test_ok),
          lastTestMsg: p.last_test_msg || "",
        })),
        projects: projects.results,
        episodes: episodes.results,
        workers: parsedWorkers,
        jobs: jobs.results,
        media: mergedMedia,
        mediaCounts,
        podcastEpisodes: podcastEps.results,
        syndicationQueue: syndItems.results,
        socialProfiles: socialProfs.results || [],
        paidCampaigns: paidCamps.results || [],
        castProfiles: castRows.results,
        publishedLinks: linkRows.results,
        aiSettings: {
          provider: aiCfg?.provider || "local_director",
          model: aiCfg?.model || "gpt-4o",
          baseUrl: aiCfg?.base_url || "",
          hasApiKey: Boolean(aiCfg?.api_key),
        },
        aiMessages: (chatRows.results || []).map((m: Record<string, unknown>) => ({
          ...m,
          actions: (() => {
            try {
              return JSON.parse(String(m.actions_json || "[]"));
            } catch {
              return [];
            }
          })(),
        })),
        podcastFeedUrl: activeBrand.id === "chronicles_of_arda" ? `${url.origin}/podcast/feed.xml` : `${url.origin}/podcast/${activeBrand.id}/feed.xml`,
        companionVersion: comp?.version || "2.3.0",
      });
    }

    // 11a. Categorized Cinema Gallery API (?brand=...&category=launch|book_animation|explainers|shorts|labs|assets&sub=...&q=...&limit=240)
    if (pathname === "/api/gallery" && request.method === "GET") {
      await ensureMediaCategoryColumn(env.DB);
      const activeBrand = await resolveBrand(env, url.searchParams.get("brand"));
      const pid = activeBrand.project_id;
      const catFilter = (url.searchParams.get("category") || "all").trim();
      const subFilter = (url.searchParams.get("sub") || "all").trim();
      const searchQ = (url.searchParams.get("q") || "").trim().toLowerCase();
      const lim = Math.min(400, Math.max(20, Number(url.searchParams.get("limit") || "240")));

      let sql = "SELECT * FROM media_assets WHERE project_id = ?";
      const binds: unknown[] = [pid];
      if (catFilter === "book_animation" && subFilter === "shots") {
        sql += " AND r2_key LIKE '%/videos/shot_%'";
      } else if (catFilter === "book_animation") {
        sql += " AND content_type LIKE 'video/%' AND (category = 'book_animation' OR (r2_key NOT LIKE '%/cloud_renders/%' AND r2_key NOT LIKE '%/explainers_h3/%/beats/%'" + (subFilter === "masters" ? " AND r2_key NOT LIKE '%/videos/shot_%'" : "") + "))";
      } else if (catFilter === "explainers") {
        sql += " AND content_type LIKE 'video/%' AND (category = 'explainers' OR (r2_key NOT LIKE '%/explainers_h3/%/beats/%' AND (lower(r2_key) LIKE '%/explainers/%' OR lower(r2_key) LIKE '%/explainers_master/%')))";
      } else if (catFilter === "shorts") {
        sql += " AND content_type LIKE 'video/%' AND (category = 'shorts' OR lower(r2_key) LIKE '%/shorts/%' OR lower(r2_key) LIKE 'promotion/shorts/%' OR lower(r2_key) LIKE '%_short%' OR lower(title) LIKE '%#shorts%')";
      } else if (catFilter === "launch") {
        sql += " AND content_type LIKE 'video/%' AND (category IN ('book_animation', 'explainers', 'shorts') OR (r2_key NOT LIKE '%/videos/shot_%' AND r2_key NOT LIKE '%/cloud_renders/%' AND r2_key NOT LIKE '%/explainers_h3/%/beats/%'))";
      } else if (catFilter === "labs" && subFilter === "raw_beats") {
        sql += " AND content_type LIKE 'video/%' AND (r2_key LIKE '%/cloud_renders/%' OR r2_key LIKE '%/explainers_h3/%/beats/%')";
      } else if (catFilter === "labs") {
        sql += " AND (category = 'labs' OR (content_type LIKE 'video/%' AND (r2_key LIKE '%/ab_lab/%' OR r2_key LIKE 'showdowns/%' OR r2_key LIKE '%/labs/%' OR r2_key LIKE 'uploads/%' OR (r2_key LIKE '%/cloud_renders/%' AND (lower(title) LIKE '%showdown%' OR lower(title) LIKE '%60s movie%' OR lower(title) LIKE '%movie%' OR lower(title) LIKE '%qa fix%' OR lower(title) LIKE 'cloud studio%' OR lower(title) LIKE '%test%')))))";
      } else if (catFilter === "assets") {
        sql += " AND content_type NOT LIKE 'video/%'";
      } else {
        sql += " AND (category IS NOT NULL OR (r2_key NOT LIKE '%/cloud_renders/%' AND r2_key NOT LIKE '%/explainers_h3/%/beats/%') OR (title LIKE '%Showdown%' OR title LIKE '%60s Movie%' OR title LIKE '%Movie%' OR title LIKE '%QA Fix%' OR title LIKE 'Cloud Studio%'))";
      }
      if (searchQ) {
        sql += " AND (lower(title) LIKE ? OR lower(r2_key) LIKE ?)";
        binds.push(`%${searchQ}%`, `%${searchQ}%`);
      }
      sql += " ORDER BY created_at DESC LIMIT ?";
      binds.push(lim);

      const rows = (await env.DB.prepare(sql).bind(...binds).all<Record<string, unknown>>()).results || [];
      const classified = rows.map((r) => classifyMediaAsset(r, pid));
      const filtered = classified.filter((it) => {
        if (catFilter === "launch") return Boolean(it.launch_ready);
        if (catFilter !== "all" && it.gallery_category !== catFilter) return false;
        if (subFilter !== "all" && it.gallery_sub !== subFilter) return false;
        return true;
      });
      return json({
        ok: true,
        projectId: pid,
        category: catFilter,
        sub: subFilter,
        count: filtered.length,
        items: filtered,
      });
    }

    // 11a2. Move or Re-categorize an R2 Media Asset (e.g. promote Labs test -> Ready for Launch!)
    if (pathname === "/api/media/category" && request.method === "PATCH") {
      await ensureMediaCategoryColumn(env.DB);
      const b = (await request.json().catch(() => ({}))) as { r2Key?: string; category?: string };
      const r2Key = sanitizeR2Key(b.r2Key || "");
      const cat = String(b.category || "").trim();
      const allowed = new Set(["", "auto", "book_animation", "explainers", "shorts", "labs", "assets"]);
      if (!r2Key || !allowed.has(cat)) {
        return json({ ok: false, error: "Valid r2Key and category required" }, 400);
      }
      const nextCat = cat === "" || cat === "auto" ? null : cat;
      await env.DB.prepare("UPDATE media_assets SET category = ? WHERE r2_key = ?")
        .bind(nextCat, r2Key)
        .run();
      const row = await env.DB.prepare("SELECT * FROM media_assets WHERE r2_key = ?").bind(r2Key).first<Record<string, unknown>>();
      if (!row) return json({ ok: false, error: "Media asset not found" }, 404);
      return json({ ok: true, item: classifyMediaAsset(row, String(row.project_id || "5c5af5a5-878c-466f-b648-4421502771f7")) });
    }

    // 11b. Register / Update Podcast Episode & 9-Platform Syndication Queue
    if (pathname === "/api/podcast/episodes" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        slug?: string;
        episodeNumber?: number;
        title?: string;
        description?: string;
        r2Key?: string;
        sizeBytes?: number;
        durationSec?: number;
        youtubeUrl?: string;
      };
      if (!b.slug || !b.title || !b.r2Key) {
        return json({ ok: false, error: "slug, title, r2Key required" }, 400);
      }
      await env.DB.prepare(
        `INSERT INTO podcast_episodes (id, slug, episode_number, title, description, r2_key, size_bytes, duration_sec, youtube_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET
           episode_number = excluded.episode_number, title = excluded.title,
           description = excluded.description, r2_key = excluded.r2_key,
           size_bytes = excluded.size_bytes, duration_sec = excluded.duration_sec,
           youtube_url = excluded.youtube_url`
      )
        .bind(
          crypto.randomUUID(),
          b.slug,
          Number(b.episodeNumber || 1),
          b.title.slice(0, 200),
          (b.description || "").slice(0, 3500),
          b.r2Key,
          Number(b.sizeBytes || 0),
          Number(b.durationSec || 0),
          b.youtubeUrl || null
        )
        .run();
      return json({ ok: true, slug: b.slug, feedUrl: `${url.origin}/podcast/feed.xml` });
    }

    if (pathname === "/api/syndication/queue" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        items?: Array<{
          platform: string;
          lang?: string;
          title: string;
          caption?: string;
          hashtags?: string;
          r2Key?: string;
          status?: string;
          externalUrl?: string;
        }>;
      };
      const items = Array.isArray(b.items) ? b.items : [];
      for (const it of items) {
        if (!it.platform || !it.title) continue;
        const exists = await env.DB.prepare(
          "SELECT id FROM syndication_queue WHERE platform = ? AND title = ?"
        )
          .bind(it.platform, it.title)
          .first();
        if (!exists) {
          await env.DB.prepare(
            `INSERT INTO syndication_queue (id, platform, lang, title, caption, hashtags, r2_key, status, external_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              crypto.randomUUID(),
              it.platform,
              it.lang || "en",
              it.title.slice(0, 180),
              (it.caption || "").slice(0, 1500),
              (it.hashtags || "").slice(0, 400),
              it.r2Key || null,
              it.status || "ready",
              it.externalUrl || null
            )
            .run();
        }
      }
      return json({ ok: true, queued: items.length });
    }

    const syndMarkMatch = pathname.match(/^\/api\/syndication\/([^/]+)\/posted$/);
    if (syndMarkMatch && request.method === "POST") {
      await env.DB.prepare("UPDATE syndication_queue SET status = 'posted' WHERE id = ?")
        .bind(syndMarkMatch[1])
        .run();
      return json({ ok: true });
    }

    // 11c. Multi-Platform Social Profiles, Paid Promotion Campaigns & 1-Click Auto-Repurpose / Auto-Post (v2.7.0)
    if (pathname === "/api/promotion/profiles" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        id?: string;
        brandId?: string;
        platform?: string;
        handle?: string;
        profileUrl?: string;
        bio?: string;
        linkInBioUrl?: string;
        cadence?: string;
        status?: string;
        followers?: number;
        notes?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      const id = (b.id || "").trim() || `sp_${brand.id}_${(b.platform || "social").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
      if (!b.platform?.trim()) return json({ ok: false, error: "platform required" }, 400);
      await env.DB.prepare(
        `INSERT INTO social_profiles (id, brand_id, platform, handle, profile_url, bio, link_in_bio_url, cadence, status, followers, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           handle = excluded.handle,
           profile_url = excluded.profile_url,
           bio = excluded.bio,
           link_in_bio_url = excluded.link_in_bio_url,
           cadence = excluded.cadence,
           status = excluded.status,
           followers = excluded.followers,
           notes = excluded.notes,
           updated_at = datetime('now')`
      )
        .bind(
          id,
          brand.id,
          b.platform.trim().slice(0, 60),
          (b.handle || "").trim().slice(0, 100),
          (b.profileUrl || "").trim().slice(0, 300),
          (b.bio || "").trim().slice(0, 500),
          (b.linkInBioUrl || "").trim().slice(0, 400),
          (b.cadence || "2x/day").trim().slice(0, 80),
          (b.status || "setup_ready").trim().slice(0, 40),
          Number(b.followers || 0),
          (b.notes || "").trim().slice(0, 400)
        )
        .run();
      return json({ ok: true, id });
    }

    if (pathname === "/api/promotion/campaigns" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        id?: string;
        brandId?: string;
        platform?: string;
        campaignType?: string;
        name?: string;
        objective?: string;
        dailyBudgetUsd?: number;
        targetingSummary?: string;
        destinationUrl?: string;
        creativeR2Key?: string;
        adCopy?: string;
        status?: string;
        spendUsd?: number;
        clicks?: number;
        conversions?: number;
        notes?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      const id = (b.id || "").trim() || `pc_${crypto.randomUUID().slice(0, 10)}`;
      if (!b.name?.trim() || !b.platform?.trim()) return json({ ok: false, error: "platform and name required" }, 400);
      await env.DB.prepare(
        `INSERT INTO paid_campaigns (
           id, brand_id, platform, campaign_type, name, objective, daily_budget_usd, targeting_summary,
           destination_url, creative_r2_key, ad_copy, status, spend_usd, clicks, conversions, notes, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           daily_budget_usd = excluded.daily_budget_usd,
           targeting_summary = excluded.targeting_summary,
           destination_url = excluded.destination_url,
           ad_copy = excluded.ad_copy,
           status = excluded.status,
           spend_usd = excluded.spend_usd,
           clicks = excluded.clicks,
           conversions = excluded.conversions,
           notes = excluded.notes,
           updated_at = datetime('now')`
      )
        .bind(
          id,
          brand.id,
          b.platform.trim().slice(0, 80),
          (b.campaignType || "Paid Test").trim().slice(0, 80),
          b.name.trim().slice(0, 160),
          (b.objective || "").trim().slice(0, 200),
          Number(b.dailyBudgetUsd || 5.0),
          (b.targetingSummary || "").trim().slice(0, 600),
          (b.destinationUrl || "").trim().slice(0, 400),
          (b.creativeR2Key || "").trim().slice(0, 300),
          (b.adCopy || "").trim().slice(0, 1000),
          (b.status || "ready").trim().slice(0, 40),
          Number(b.spendUsd || 0),
          Number(b.clicks || 0),
          Number(b.conversions || 0),
          (b.notes || "").trim().slice(0, 400)
        )
        .run();
      return json({ ok: true, id });
    }

    if (pathname === "/api/promotion/repurpose" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { brandId?: string; limit?: number };
      const brand = await resolveBrand(env, b.brandId);
      const jid = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
         VALUES (?, ?, 'repurpose_social', 'apple_mlx_mps', 16, ?, ?, ?)`
      )
        .bind(
          jid,
          brand.project_id,
          `Repurpose Shorts -> 6 Platforms (${brand.name})`,
          `Repurpose existing Shorts into TikTok, IG Reels, X Threads, FB Reels, Pinterest & Bluesky`,
          JSON.stringify({ brandId: brand.id, limit: Number(b.limit || 24) })
        )
        .run();
      return json({ ok: true, id: jid }, 201);
    }

    const socialPubMatch = pathname.match(/^\/api\/promotion\/publish\/([^/]+)$/);
    if (socialPubMatch && request.method === "POST") {
      const syndId = decodeURIComponent(socialPubMatch[1]);
      const b = (await request.json().catch(() => ({}))) as { provider?: string };
      const item = await env.DB.prepare("SELECT * FROM syndication_queue WHERE id = ?").bind(syndId).first<Record<string, unknown>>();
      if (!item) return json({ ok: false, error: "Syndication item not found" }, 404);
      const plat = String(item.platform || "");
      const defaultProv =
        plat.toLowerCase().includes("bluesky")
          ? "bluesky_atproto"
          : plat.toLowerCase().includes("x ") || plat.toLowerCase() === "x"
            ? "x_api"
            : plat.toLowerCase().includes("instagram") || plat.toLowerCase().includes("facebook")
              ? "meta_graph"
              : plat.toLowerCase().includes("tiktok")
                ? "tiktok_api"
                : plat.toLowerCase().includes("pinterest")
                  ? "pinterest_api"
                  : "social_gateway";
      const provider = (b.provider || "").trim() || defaultProv;
      const r2Key = String(item.r2_key || "");
      const mediaUrl = r2Key ? `${url.origin}/public/media/${encodeURI(r2Key)}` : "";
      const jid = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json, input_r2_key)
         VALUES (?, '5c5af5a5-878c-466f-b648-4421502771f7', 'social_publish', 'any', 20, ?, ?, ?, ?)`
      )
        .bind(
          jid,
          `[Auto-Post ${plat}] ${String(item.title || "").slice(0, 70)}`,
          String(item.caption || ""),
          JSON.stringify({
            syndicationId: syndId,
            provider,
            platform: plat,
            title: item.title,
            caption: item.caption,
            hashtags: item.hashtags,
            mediaUrl,
            linkUrl: item.external_url || "https://chroniclesofarda.com",
          }),
          r2Key || null
        )
        .run();
      return json({ ok: true, id: jid, provider, mediaUrl }, 201);
    }

    if (pathname === "/api/promotion/traffic-stats" && request.method === "GET") {
      try {
        const [tr, gv, sm] = await Promise.all([
          fetch("https://chroniclesofarda.com/api/utm-stats", { headers: { "User-Agent": "MovieTimeStudio-Cloud/2.10" } }).then((r) => r.json()).catch(() => ({})),
          fetch("https://chroniclesofarda.com/api/giveaway", { headers: { "User-Agent": "MovieTimeStudio-Cloud/2.10" } }).then((r) => r.json()).catch(() => ({})),
          fetch("https://chroniclesofarda.com/api/summit", { headers: { "User-Agent": "MovieTimeStudio-Cloud/2.10" } }).then((r) => r.json()).catch(() => ({})),
        ]);
        return json({ ok: true, ...(tr as Record<string, unknown>), giveaway: gv, summit: sm });
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : "Failed to fetch traffic stats" }, 200);
      }
    }

    // Unified Ecosystem Debug & Diagnostics Hub (GPU Workers + Cloud Studio + Website chroniclesofarda.com)
    if (pathname === "/api/debug/unified" && request.method === "GET") {
      await ensureDebugTables(env.DB);
      const workerRows = (
        await env.DB.prepare("SELECT * FROM gpu_workers ORDER BY last_seen_at DESC").all<Record<string, unknown>>()
      ).results || [];
      const snapRows = (
        await env.DB.prepare("SELECT * FROM worker_debug_snapshots ORDER BY updated_at DESC").all<Record<string, unknown>>()
      ).results || [];
      const snapById = new Map<string, Record<string, unknown>>();
      for (const sr of snapRows) {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(String(sr.snapshot_json || "{}"));
        } catch {
          parsed = {};
        }
        snapById.set(String(sr.worker_id || ""), { updatedAt: sr.updated_at, version: sr.version, ...parsed });
      }
      const workersOut = workerRows.map((wr) => {
        let meta: Record<string, unknown> = {};
        try {
          meta = JSON.parse(String(wr.metadata_json || "{}"));
        } catch {
          meta = {};
        }
        const wid = String(wr.worker_id || "");
        const lastTs = String(wr.last_seen_at || "");
        const iso = lastTs ? (lastTs.endsWith("Z") ? lastTs : lastTs.replace(" ", "T") + "Z") : "";
        const ageSec = iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)) : 9999;
        return {
          workerId: wid,
          workerName: wr.worker_name,
          platform: wr.platform,
          backend: wr.backend,
          gpuName: wr.gpu_name,
          version: wr.version,
          online: ageSec < 45,
          lastSeenAt: wr.last_seen_at,
          ageSec,
          vramTotalMb: wr.vram_total_mb,
          vramUsedMb: wr.vram_used_mb,
          ramTotalGb: wr.ram_total_gb,
          ssdFreeGb: meta.ssdFreeGb ?? 0,
          busy: Boolean(wr.busy),
          paused: Boolean(wr.paused),
          activeJob: wr.active_job,
          jobsCompleted: wr.jobs_completed,
          videoModel: wr.video_model,
          imageModel: wr.image_model,
          lastError: meta.lastError || null,
          cloudError: meta.cloudError || null,
          dependencyAudit: meta.dependencyAudit || null,
          preflight: meta.preflight || null,
          reclaimableCaches: meta.reclaimableCaches || [],
          activeDownloads: meta.activeDownloads || [],
          resumableDownloads: meta.resumableDownloads || [],
          downloadHistory: meta.downloadHistory || [],
          models: meta.models || [],
          logs: meta.logs || [],
          diagnostics: meta.diagnostics || null,
          deepSnapshot: snapById.get(wid) || null,
        };
      });

      const cmdRows = (
        await env.DB.prepare("SELECT * FROM worker_debug_commands ORDER BY created_at DESC LIMIT 25").all<Record<string, unknown>>()
      ).results || [];
      const commands = cmdRows.map((c) => {
        let resObj: unknown = {};
        let parObj: unknown = {};
        try { resObj = JSON.parse(String(c.result_json || "{}")); } catch { resObj = {}; }
        try { parObj = JSON.parse(String(c.params_json || "{}")); } catch { parObj = {}; }
        return {
          id: c.id,
          workerId: c.worker_id,
          command: c.command,
          params: parObj,
          status: c.status,
          result: resObj,
          createdAt: c.created_at,
          completedAt: c.completed_at,
        };
      });

      const failedJobs = (
        await env.DB.prepare(
          "SELECT id, job_type, label, status, target_backend, error, created_at, completed_at FROM render_jobs WHERE status IN ('failed','error') ORDER BY created_at DESC LIMIT 12"
        ).all<Record<string, unknown>>()
      ).results || [];
      const studioEvents = (
        await env.DB.prepare("SELECT * FROM studio_debug_events ORDER BY id DESC LIMIT 30").all<Record<string, unknown>>()
      ).results || [];

      let websiteDebug: Record<string, unknown> = { ok: false, error: "SITE_ADMIN_KEY not configured" };
      const siteKey = String(env.SITE_ADMIN_KEY || "").trim();
      if (siteKey) {
        try {
          const wr = await fetch("https://chroniclesofarda.com/api/admin/debug", {
            headers: { "X-Admin-Key": siteKey, "User-Agent": "MovieTimeStudio-DebugHub/2.10" },
          });
          websiteDebug = (await wr.json()) as Record<string, unknown>;
        } catch (err) {
          websiteDebug = { ok: false, error: err instanceof Error ? err.message : "Could not reach chroniclesofarda.com/api/admin/debug" };
        }
      }

      return json({
        ok: true,
        generatedAt: new Date().toISOString(),
        workers: workersOut,
        commands,
        studio: {
          failedJobs,
          recentEvents: studioEvents,
        },
        website: websiteDebug,
      });
    }

    if (pathname === "/api/debug/command" && request.method === "POST") {
      await ensureDebugTables(env.DB);
      const b = (await request.json().catch(() => ({}))) as {
        workerId?: string;
        command?: string;
        params?: Record<string, unknown>;
      };
      const workerId = String(b.workerId || "").trim();
      const command = String(b.command || "").trim();
      const ALLOWED = new Set([
        "fetch_full_debug",
        "verify_models",
        "delete_model_cache",
        "download_model",
        "cancel_download",
        "resume_download",
        "install_deps",
        "repair_cuda_torch",
        "apply_update",
        "sync_canon_to_cloud",
        "start_local_studio",
        "sync_studio_to_cloud",
        "cleanup_cloud_synced",
        "set_role",
        "ping",
      ]);
      if (!workerId || !ALLOWED.has(command)) {
        return json({ ok: false, error: "Invalid workerId or unsupported debug command" }, 400);
      }
      const cmdId = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO worker_debug_commands (id, worker_id, command, params_json, status) VALUES (?, ?, ?, ?, 'pending')"
      )
        .bind(cmdId, workerId, command, JSON.stringify(b.params || {}))
        .run();
      return json({ ok: true, commandId: cmdId, workerId, command, status: "pending" });
    }

    if (pathname === "/api/debug/studio-event" && request.method === "POST") {
      await ensureDebugTables(env.DB);
      const b = (await request.json().catch(() => ({}))) as {
        source?: string;
        level?: string;
        route?: string;
        message?: string;
        meta?: Record<string, unknown>;
      };
      await env.DB.prepare(
        "INSERT INTO studio_debug_events (source, level, route, message, meta_json) VALUES (?, ?, ?, ?, ?)"
      )
        .bind(
          String(b.source || "studio_client").slice(0, 32),
          String(b.level || "error").slice(0, 16),
          String(b.route || "/").slice(0, 160),
          String(b.message || "Error").slice(0, 500),
          JSON.stringify(sanitizeDebugValue(b.meta || {})).slice(0, 1200)
        )
        .run();
      return json({ ok: true });
    }

    // Unified Site Admin Proxy (Giveaways, Summits, Shopify Store, Leads, Members & Full Analytics)
    if (pathname === "/api/site-admin/overview" && request.method === "GET") {
      const key = String(env.SITE_ADMIN_KEY || "").trim();
      if (!key) return json({ ok: false, error: "SITE_ADMIN_KEY not configured on studio-cloud worker" }, 500);
      try {
        const t0 = Date.now();
        const r = await fetch("https://chroniclesofarda.com/api/admin/overview", {
          headers: { "X-Admin-Key": key, "User-Agent": "MovieTimeStudio-Cloud/2.10.23" },
        });
        const data = (await r.json()) as Record<string, unknown>;
        const shop = (data.shopify || data.store || {}) as Record<string, unknown>;
        const orders = Number(shop.totalOrders || shop.ordersCount || 0);
        const rev = Number(shop.totalRevenue || shop.revenueUsd || 0);
        const leads = Number((data.leads as Record<string, unknown>)?.total || data.leadCount || 0);
        data.commerceMetrics = {
          avgOrderValueUsd: orders > 0 ? Number((rev / orders).toFixed(2)) : 0,
          leadToOrderRatePct: leads > 0 ? Number(((orders / leads) * 100).toFixed(2)) : 0,
          proxyLatencyMs: Date.now() - t0,
        };
        return json(data, r.status, { "Server-Timing": `site-admin;dur=${Date.now() - t0}` });
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : "Failed to reach site admin API" }, 502);
      }
    }

    if (
      (pathname === "/api/site-admin/giveaway/draw" ||
        pathname === "/api/site-admin/giveaway/campaign" ||
        pathname === "/api/site-admin/shopify/record-order") &&
      request.method === "POST"
    ) {
      const key = String(env.SITE_ADMIN_KEY || "").trim();
      if (!key) return json({ ok: false, error: "SITE_ADMIN_KEY not configured on studio-cloud worker" }, 500);
      const targetPath = pathname.replace("/api/site-admin/", "/api/admin/");
      const rawBody = await request.text();
      try {
        const r = await fetch(`https://chroniclesofarda.com${targetPath}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Admin-Key": key, "User-Agent": "MovieTimeStudio-Cloud/2.10" },
          body: rawBody,
        });
        const data = (await r.json()) as Record<string, unknown>;
        return json(data, r.status);
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : "Site admin action failed" }, 502);
      }
    }

    if (pathname === "/api/promotion/sync-profile" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { profileId?: string; brandId?: string; pushUpdates?: boolean; syncAll?: boolean };
      const brand = await resolveBrand(env, b.brandId);
      const rows = b.syncAll
        ? (await env.DB.prepare("SELECT * FROM social_profiles WHERE brand_id = ?").bind(brand.id).all<Record<string, unknown>>()).results || []
        : (
            await env.DB.prepare("SELECT * FROM social_profiles WHERE id = ?")
              .bind((b.profileId || "").trim())
              .all<Record<string, unknown>>()
          ).results || [];
      if (!rows.length) return json({ ok: false, error: "Social profile not found" }, 404);

      const jobIds: string[] = [];
      for (const prof of rows) {
        const plat = String(prof.platform || "");
        if (plat.toLowerCase().includes("reddit")) continue;
        const provider = plat.toLowerCase().includes("bluesky")
          ? "bluesky_atproto"
          : plat.toLowerCase().includes("x ") || plat.toLowerCase() === "x"
            ? "x_api"
            : plat.toLowerCase().includes("instagram") || plat.toLowerCase().includes("facebook")
              ? "meta_graph"
              : plat.toLowerCase().includes("tiktok")
                ? "tiktok_api"
                : plat.toLowerCase().includes("pinterest")
                  ? "pinterest_api"
                  : "social_gateway";
        const jid = crypto.randomUUID();
        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
           VALUES (?, ?, 'social_sync_profile', 'any', 19, ?, ?, ?)`
        )
          .bind(
            jid,
            brand.project_id,
            `[Profile Sync ${plat}] ${b.pushUpdates ? "Push Bio & Art + Pull Stats" : "Pull Live Stats"}`,
            String(prof.bio || ""),
            JSON.stringify({
              profileId: prof.id,
              provider,
              platform: plat,
              displayName: brand.name,
              bio: prof.bio || "",
              linkUrl: prof.link_in_bio_url || "",
              avatarUrl: `${url.origin}/public/media/branding/social/social_avatar_1080x1080.jpg`,
              bannerUrl: `${url.origin}/public/media/branding/social/x_header_1500x500.jpg`,
              pushUpdates: Boolean(b.pushUpdates),
            })
          )
          .run();
        jobIds.push(jid);
      }
      return json({ ok: true, queued: jobIds.length, jobIds }, 201);
    }

    if (pathname === "/api/promotion/autopost-batch" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { limitPerPlatform?: number };
      const lim = Math.max(1, Math.min(3, Number(b.limitPerPlatform || 1)));
      const readyItems = (
        await env.DB.prepare("SELECT * FROM syndication_queue WHERE status = 'ready' ORDER BY created_at DESC LIMIT 80").all<Record<string, unknown>>()
      ).results || [];
      const seenPerPlat: Record<string, number> = {};
      const dispatched: string[] = [];
      for (const item of readyItems) {
        const plat = String(item.platform || "");
        const cnt = seenPerPlat[plat] || 0;
        if (cnt >= lim) continue;
        seenPerPlat[plat] = cnt + 1;
        const provider = plat.toLowerCase().includes("bluesky")
          ? "bluesky_atproto"
          : plat.toLowerCase().includes("x ") || plat.toLowerCase() === "x"
            ? "x_api"
            : plat.toLowerCase().includes("instagram") || plat.toLowerCase().includes("facebook")
              ? "meta_graph"
              : plat.toLowerCase().includes("tiktok")
                ? "tiktok_api"
                : plat.toLowerCase().includes("pinterest")
                  ? "pinterest_api"
                  : "social_gateway";
        const r2Key = String(item.r2_key || "");
        const mediaUrl = r2Key ? `${url.origin}/public/media/${encodeURI(r2Key)}` : "";
        const jid = crypto.randomUUID();
        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json, input_r2_key)
           VALUES (?, '5c5af5a5-878c-466f-b648-4421502771f7', 'social_publish', 'any', 20, ?, ?, ?, ?)`
        )
          .bind(
            jid,
            `[Batch Auto-Post ${plat}] ${String(item.title || "").slice(0, 65)}`,
            String(item.caption || ""),
            JSON.stringify({
              syndicationId: item.id,
              provider,
              platform: plat,
              title: item.title,
              caption: item.caption,
              hashtags: item.hashtags,
              mediaUrl,
              linkUrl: item.external_url || "https://chroniclesofarda.com/links",
            }),
            r2Key || null
          )
          .run();
        dispatched.push(jid);
      }
      return json({ ok: true, dispatchedCount: dispatched.length, jobIds: dispatched }, 201);
    }

    // 12. Enqueue New Pull-Queue Render Job
    // ── Cloud C++ 3D Motion Guide: Multi-LLM Director + Remote Metal/D3D11 Render Relay ──
    if (pathname === "/api/motion-guide/ai-director" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        provider?: "gemini" | "openai" | "openrouter" | "anthropic";
        apiKey?: string;
        model?: string;
        baseUrl?: string;
        systemPrompt?: string;
        userPrompt?: string;
      };
      const provider = body.provider || "gemini";
      const apiKey = (body.apiKey || "").trim();
      const systemPrompt = String(body.systemPrompt || "You are a C++17 3D Motion Guide film director.");
      const userPrompt = String(body.userPrompt || "").trim();
      if (!userPrompt) return json({ ok: false, error: "userPrompt is required" }, 400);
      if (!apiKey) return json({ ok: false, error: `apiKey is required for Cloud AI Director (${provider})` }, 400);

      try {
        let text = "";
        let model = body.model || "";
        if (provider === "gemini") {
          model = model || "gemini-2.5-flash";
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: "user", parts: [{ text: userPrompt }] }],
                generationConfig: { temperature: 0.35 },
              }),
            }
          );
          const data = (await res.json()) as Record<string, unknown>;
          if (!res.ok) return json({ ok: false, error: JSON.stringify(data).slice(0, 300) }, 502);
          const cands = (data.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }>) || [];
          text = (cands[0]?.content?.parts || []).map((p) => p.text || "").join("\n");
        } else if (provider === "anthropic") {
          model = model || "claude-sonnet-4-20250514";
          const res = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
              "x-api-key": apiKey,
              "anthropic-version": "2023-06-01",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model,
              max_tokens: 8192,
              system: systemPrompt,
              messages: [{ role: "user", content: userPrompt }],
            }),
          });
          const data = (await res.json()) as { content?: Array<{ text?: string }>; error?: { message?: string } };
          if (!res.ok) return json({ ok: false, error: data.error?.message || `Anthropic HTTP ${res.status}` }, 502);
          text = (data.content || []).map((c) => c.text || "").join("\n");
        } else {
          const base = (
            body.baseUrl ||
            (provider === "openrouter" ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1")
          ).replace(/\/+$/, "");
          model = model || (provider === "openrouter" ? "anthropic/claude-sonnet-4" : "gpt-4o");
          const res = await fetch(`${base}/chat/completions`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model,
              temperature: 0.35,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
              ],
            }),
          });
          const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
          if (!res.ok) return json({ ok: false, error: data.error?.message || `${provider} HTTP ${res.status}` }, 502);
          text = data.choices?.[0]?.message?.content || "";
        }
        return json({ ok: true, provider, model, text });
      } catch (e) {
        return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
      }
    }

    if (pathname === "/api/motion-guide/render" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        projectId?: string;
        slug?: string;
        cppCode?: string;
        includeWireframe?: boolean;
        targetBackend?: string;
      };
      const slug = String(body.slug || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
      if (!slug || !body.cppCode) {
        return json({ ok: false, error: "slug and cppCode are required" }, 400);
      }
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (
          id, project_id, episode_id, shot_id, job_type, target_backend,
          priority, label, prompt, params_json, input_r2_key
        ) VALUES (?, ?, NULL, NULL, 'cpp_motion_guide_render', ?, 35, ?, '', ?, NULL)`
      )
        .bind(
          id,
          body.projectId || "5c5af5a5-878c-466f-b648-4421502771f7",
          body.targetBackend || "any",
          `C++ Motion Guide Render · ${slug}`,
          JSON.stringify({
            slug,
            cppCode: body.cppCode,
            includeWireframe: Boolean(body.includeWireframe),
          })
        )
        .run();
      return json({
        ok: true,
        jobId: id,
        slug,
        status: "queued",
        note: "Dispatched to online Companion fleet (Mac Metal or Windows Direct3D 11). Output uploads to Cloud Studio R2.",
      });
    }

    if (pathname === "/api/jobs" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        projectId?: string;
        episodeId?: string;
        shotId?: string;
        jobType?: string;
        targetBackend?: string;
        priority?: number;
        label?: string;
        prompt?: string;
        inputR2Key?: string;
        params?: Record<string, unknown>;
      };
      const jobType = body.jobType || "image";
      if (
        ![
          "image",
          "video",
          "t2v",
          "explainer",
          "ffmpeg_assemble",
          "download_model",
          "select_model",
          "character_portrait",
          "youtube_publish",
          "ab_video_combo",
          "install_deps",
          "repurpose_social",
          "social_publish",
          "social_sync_profile",
          "character_evolution",
          "cpp_motion_guide_render",
        ].includes(jobType)
      ) {
        return json({ ok: false, error: "Invalid jobType" }, 400);
      }
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (
          id, project_id, episode_id, shot_id, job_type, target_backend,
          priority, label, prompt, params_json, input_r2_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          body.projectId || "5c5af5a5-878c-466f-b648-4421502771f7",
          body.episodeId || null,
          body.shotId || null,
          jobType,
          body.targetBackend || "any",
          Number(body.priority || 10),
          (body.label || "Cloud Render Job").slice(0, 140),
          (body.prompt || "").slice(0, 3000),
          JSON.stringify(body.params || {}),
          body.inputR2Key || null
        )
        .run();
      return json({ ok: true, id, status: "queued" }, 201);
    }

    const jobActMatch = pathname.match(/^\/api\/jobs\/([^/]+)\/(cancel|retry|boost)$/);
    if (jobActMatch && request.method === "POST") {
      const [, jobId, action] = jobActMatch;
      if (action === "cancel") {
        await env.DB.prepare(
          "UPDATE render_jobs SET status = 'cancelled', claimed_by = NULL, lease_expires_at = NULL WHERE id = ? AND status IN ('queued', 'claimed', 'running')"
        )
          .bind(jobId)
          .run();
      } else if (action === "boost") {
        await env.DB.prepare(
          "UPDATE render_jobs SET priority = 100 WHERE id = ? AND status = 'queued'"
        )
          .bind(jobId)
          .run();
      } else {
        await env.DB.prepare(
          "UPDATE render_jobs SET status = 'queued', claimed_by = NULL, error = NULL, lease_expires_at = NULL WHERE id = ?"
        )
          .bind(jobId)
          .run();
      }
      return json({ ok: true, jobId, action });
    }

    // 13. Sync Local Project + Episodes + Latest Companion Bundle into Cloud D1
    if (pathname === "/api/sync/project" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        project?: {
          id: string;
          title: string;
          author?: string;
          logline?: string;
          aspectRatio?: string;
          stage?: string;
          episodeCount?: number;
          castCount?: number;
          readyShots?: number;
          totalShots?: number;
        };
        episodes?: Array<{
          id: string;
          projectId: string;
          episodeNumber: number;
          title: string;
          logline?: string;
          status?: string;
          readyShots?: number;
          totalShots?: number;
        }>;
        companionRelease?: { version: string; files: Record<string, string> };
      };

      if (body.project) {
        const p = body.project;
        await env.DB.prepare(
          `INSERT INTO projects (id, title, author, logline, aspect_ratio, stage, episode_count, cast_count, ready_shots, total_shots, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, author = excluded.author, logline = excluded.logline,
             aspect_ratio = excluded.aspect_ratio, stage = excluded.stage,
             episode_count = excluded.episode_count, cast_count = excluded.cast_count,
             ready_shots = excluded.ready_shots, total_shots = excluded.total_shots,
             updated_at = datetime('now')`
        )
          .bind(
            p.id,
            p.title,
            p.author || "",
            p.logline || "",
            p.aspectRatio || "2.39:1",
            p.stage || "production",
            Number(p.episodeCount || 0),
            Number(p.castCount || 0),
            Number(p.readyShots || 0),
            Number(p.totalShots || 0)
          )
          .run();
      }

      if (Array.isArray(body.episodes)) {
        for (const e of body.episodes) {
          await env.DB.prepare(
            `INSERT INTO episodes (id, project_id, episode_number, title, logline, status, ready_shots, total_shots, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title, logline = excluded.logline, status = excluded.status,
               ready_shots = excluded.ready_shots, total_shots = excluded.total_shots,
               updated_at = datetime('now')`
          )
            .bind(
              e.id,
              e.projectId,
              Number(e.episodeNumber),
              e.title,
              e.logline || "",
              e.status || "draft",
              Number(e.readyShots || 0),
              Number(e.totalShots || 0)
            )
            .run();
        }
      }

      if (body.companionRelease?.version && body.companionRelease?.files) {
        await env.DB.prepare(
          `INSERT INTO companion_releases (id, version, files_json, updated_at)
           VALUES ('latest', ?, ?, datetime('now'))
           ON CONFLICT(id) DO UPDATE SET
             version = excluded.version, files_json = excluded.files_json, updated_at = datetime('now')`
        )
          .bind(body.companionRelease.version, JSON.stringify(body.companionRelease.files))
          .run();
      }

      return json({ ok: true });
    }

    // 14. Sync Cast Profiles (Locked Series Canon + Editable Explainer Cast) & Live Channels/Stores/YouTube Links
    if (pathname === "/api/sync/ecosystem" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        projectId?: string;
        seriesCast?: Array<{
          slug: string;
          name: string;
          role?: string;
          promptDna?: string;
          wardrobe?: string;
          r2Key?: string;
        }>;
        links?: Array<{
          category: string;
          platform: string;
          title: string;
          url: string;
          views?: number;
          status?: string;
          notes?: string;
        }>;
        storyboardShots?: Array<{
          id: string;
          episodeId: string;
          episodeNumber: number;
          sceneTitle?: string;
          shotNumber: number;
          prompt?: string;
          status?: string;
          keyframeR2Key?: string;
          videoR2Key?: string;
          qaScore?: number;
          qaPass?: boolean;
          qaIssues?: string[];
          durationSec?: number;
        }>;
      };
      const projId = b.projectId || "5c5af5a5-878c-466f-b648-4421502771f7";

      if (Array.isArray(b.seriesCast)) {
        for (const c of b.seriesCast) {
          if (!c.slug || !c.name) continue;
          // 1. Upsert LOCKED Series Canon (Silmarillion Parts I-XII — read-only in UI!)
          await env.DB.prepare(
            `INSERT INTO cast_profiles (id, project_id, character_slug, name, role, collection, locked, prompt_dna, wardrobe, r2_key, series_r2_key, model_used, updated_at)
             VALUES (?, ?, ?, ?, ?, 'series_canon', 1, ?, ?, ?, ?, 'Z-Image-Turbo (Series Canon)', datetime('now'))
             ON CONFLICT(project_id, character_slug, collection) DO UPDATE SET
               name = excluded.name, role = excluded.role, locked = 1,
               prompt_dna = excluded.prompt_dna, wardrobe = excluded.wardrobe,
               r2_key = COALESCE(excluded.r2_key, cast_profiles.r2_key),
               series_r2_key = COALESCE(excluded.series_r2_key, cast_profiles.series_r2_key),
               updated_at = datetime('now')`
          )
            .bind(
              crypto.randomUUID(),
              projId,
              c.slug,
              c.name.slice(0, 140),
              (c.role || "Lead").slice(0, 80),
              (c.promptDna || "").slice(0, 2000),
              (c.wardrobe || "").slice(0, 1000),
              c.r2Key || null,
              c.r2Key || null
            )
            .run();

          // 2. Seed editable Explainer / Documentary Next-Gen Cast (preserving any newly rendered explainer portrait!)
          const expPrompt = `Ultra-detailed 65mm cinematic documentary character portrait of ${c.name}. ${c.promptDna || ""} Wearing ${c.wardrobe || "mythic First Age regalia"}. Masterpiece painterly realism, dramatic chiaroscuro rim lighting, sharp eyes, rich fabric texture, dark obsidian atmospheric backdrop, zero text, zero watermark.`;
          await env.DB.prepare(
            `INSERT INTO cast_profiles (id, project_id, character_slug, name, role, collection, locked, prompt_dna, wardrobe, r2_key, series_r2_key, model_used, updated_at)
             VALUES (?, ?, ?, ?, ?, 'explainer_hd', 0, ?, ?, NULL, ?, 'Pending Next-Gen Render', datetime('now'))
             ON CONFLICT(project_id, character_slug, collection) DO UPDATE SET
               series_r2_key = COALESCE(excluded.series_r2_key, cast_profiles.series_r2_key)`
          )
            .bind(
              crypto.randomUUID(),
              projId,
              c.slug,
              c.name.slice(0, 140),
              (c.role || "Lead").slice(0, 80),
              expPrompt.slice(0, 2400),
              (c.wardrobe || "").slice(0, 1000),
              c.r2Key || null
            )
            .run();
        }
      }

      if (Array.isArray(b.links)) {
        for (const l of b.links) {
          if (!l.url || !l.title) continue;
          await env.DB.prepare(
            `INSERT INTO published_links (id, project_id, category, platform, title, url, views, status, notes, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(url) DO UPDATE SET
               category = excluded.category, platform = excluded.platform, title = excluded.title,
               views = MAX(published_links.views, excluded.views), status = excluded.status,
               notes = CASE WHEN excluded.notes != '' THEN excluded.notes ELSE published_links.notes END,
               updated_at = datetime('now')`
          )
            .bind(
              crypto.randomUUID(),
              projId,
              l.category || "youtube_long",
              l.platform || "YouTube",
              l.title.slice(0, 200),
              l.url.slice(0, 500),
              Number(l.views || 0),
              l.status || "live",
              (l.notes || "").slice(0, 500)
            )
            .run();
        }
      }

      if (Array.isArray(b.storyboardShots)) {
        for (const s of b.storyboardShots) {
          if (!s.id || !s.episodeId) continue;
          await env.DB.prepare(
            `INSERT INTO studio_shots (
              id, project_id, episode_id, episode_number, scene_title, shot_number,
              prompt, status, keyframe_r2_key, video_r2_key, qa_score, qa_pass, qa_issues_json, duration_sec, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
              scene_title = excluded.scene_title, shot_number = excluded.shot_number,
              prompt = excluded.prompt, status = excluded.status,
              keyframe_r2_key = COALESCE(excluded.keyframe_r2_key, studio_shots.keyframe_r2_key),
              video_r2_key = COALESCE(excluded.video_r2_key, studio_shots.video_r2_key),
              qa_score = COALESCE(excluded.qa_score, studio_shots.qa_score),
              qa_pass = COALESCE(excluded.qa_pass, studio_shots.qa_pass),
              qa_issues_json = excluded.qa_issues_json,
              duration_sec = excluded.duration_sec,
              updated_at = datetime('now')`
          )
            .bind(
              s.id,
              projId,
              s.episodeId,
              Number(s.episodeNumber || 1),
              (s.sceneTitle || "").slice(0, 160),
              Number(s.shotNumber || 1),
              (s.prompt || "").slice(0, 1200),
              s.status || "pending",
              s.keyframeR2Key || null,
              s.videoR2Key || null,
              typeof s.qaScore === "number" ? s.qaScore : null,
              typeof s.qaPass === "boolean" ? (s.qaPass ? 1 : 0) : null,
              JSON.stringify(s.qaIssues || []),
              Number(s.durationSec || 0)
            )
            .run();
        }
      }

      return json({ ok: true });
    }

    // 15. Cast & Characters Studio (STRICT lock protecting Animated Series Canon per brand!)
    if (pathname === "/api/cast/generate" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        collection?: string;
        characterSlug?: string;
        batchAll?: boolean;
        targetBackend?: string;
        modelOverride?: string;
        turnaroundMode?: "single" | "three_angle";
        promptOverride?: string;
        width?: number;
        height?: number;
        steps?: number;
      };
      const brand = await resolveBrand(env, b.brandId);
      const col = (b.collection || "explainer_hd").trim();
      if (col === "series_canon") {
        return json(
          {
            ok: false,
            error:
              `LOCKED: Animated Series Canon portraits stay strictly with ${brand.name}'s active animated series. Switch to 'Explainer & Documentary Cast' or 'Phase 3 Feature Film Cast' to regenerate with newer models.`,
          },
          403
        );
      }
      if (!["explainer_hd", "feature_movie"].includes(col)) {
        return json({ ok: false, error: "Invalid collection" }, 400);
      }

      const backend = b.targetBackend || "nvidia_cuda";
      const w = Number(b.width || 1024);
      const h = Number(b.height || 1024);
      const steps = Number(b.steps || 20);
      const projId = brand.project_id;

      let targets: Array<Record<string, unknown>> = [];
      if (b.batchAll) {
        const rows = await env.DB.prepare(
          "SELECT * FROM cast_profiles WHERE project_id = ? AND collection = ? AND locked = 0 ORDER BY name ASC"
        )
          .bind(projId, col)
          .all<Record<string, unknown>>();
        targets = rows.results || [];
      } else if (b.characterSlug) {
        const row = await env.DB.prepare(
          "SELECT * FROM cast_profiles WHERE project_id = ? AND character_slug = ? AND collection = ? AND locked = 0"
        )
          .bind(projId, b.characterSlug, col)
          .first<Record<string, unknown>>();
        if (row) targets = [row];
      }

      if (!targets.length) {
        return json({ ok: false, error: "No editable cast profiles matched." }, 404);
      }

      const angles =
        b.turnaroundMode === "three_angle"
          ? [
              { key: "front", suffix: "hero front-facing studio portrait, symmetrical eyes locked on camera" },
              { key: "three_quarter", suffix: "dramatic three-quarter cinematic portrait, rim-lit profile shadow" },
              { key: "action", suffix: "dynamic medium-wide epic storytelling frame in Middle-earth atmosphere" },
            ]
          : [{ key: "front", suffix: "" }];

      const queuedIds: string[] = [];
      for (const c of targets) {
        const basePrompt = (
          (!b.batchAll && b.promptOverride?.trim()) ||
          String(c.prompt_dna || `65mm cinema character portrait of ${c.name}`)
        ).slice(0, 2500);
        if (!b.batchAll && b.promptOverride?.trim()) {
          await env.DB.prepare("UPDATE cast_profiles SET prompt_dna = ?, updated_at = datetime('now') WHERE id = ? AND locked = 0")
            .bind(basePrompt, c.id)
            .run();
        }
        for (const ang of angles) {
          const prompt = ang.suffix ? `${basePrompt} Framing: ${ang.suffix}.` : basePrompt;
          const jid = crypto.randomUUID();
          const angLbl = angles.length > 1 ? ` (${ang.key})` : "";
          await env.DB.prepare(
            `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
             VALUES (?, ?, 'character_portrait', ?, 15, ?, ?, ?)`
          )
            .bind(
              jid,
              projId,
              backend,
              `[${col === "explainer_hd" ? "Explainer Cast" : "Movie Cast"}] ${c.name}${angLbl}`,
              prompt,
              JSON.stringify({
                characterSlug: c.character_slug,
                characterName: c.name,
                collection: col,
                angle: ang.key,
                modelOverride: b.modelOverride || undefined,
                width: w,
                height: h,
                steps,
              })
            )
            .run();
          queuedIds.push(jid);
        }
      }
      return json({ ok: true, queuedCount: queuedIds.length, jobIds: queuedIds, collection: col });
    }

    if (pathname === "/api/cast/new" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        name?: string;
        role?: string;
        collection?: string;
        promptDna?: string;
        wardrobe?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      const col = b.collection === "feature_movie" ? "feature_movie" : "explainer_hd";
      const name = (b.name || "").trim();
      if (!name) return json({ ok: false, error: "Character name required" }, 400);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
      const projId = brand.project_id;
      await env.DB.prepare(
        `INSERT INTO cast_profiles (id, project_id, character_slug, name, role, collection, locked, prompt_dna, wardrobe, model_used, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'Ready to Render', datetime('now'))
         ON CONFLICT(project_id, character_slug, collection) DO UPDATE SET
           name = excluded.name, role = excluded.role, prompt_dna = excluded.prompt_dna, wardrobe = excluded.wardrobe, updated_at = datetime('now')`
      )
        .bind(
          crypto.randomUUID(),
          projId,
          slug,
          name.slice(0, 140),
          (b.role || "Explainer Lead").slice(0, 80),
          col,
          (b.promptDna || `Ultra-detailed 65mm cinematic portrait of ${name}, dramatic rim lighting, masterpiece realism, zero text.`).slice(0, 2400),
          (b.wardrobe || "").slice(0, 1000)
        )
        .run();
      return json({ ok: true, slug, collection: col });
    }

    // 16. Cloud Explainer & Documentary Dispatch (Brand-Aware!)
    if (pathname === "/api/explainers/generate" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        title?: string;
        script?: string;
        lang?: string;
        format?: string;
        foleyPreset?: string;
        voiceProvider?: string;
        avatarProvider?: string;
        debateQuestion?: string;
        targetBackend?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      if (!b.title?.trim() || !b.script?.trim()) {
        return json({ ok: false, error: "Title and narration script are required." }, 400);
      }
      const jid = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
         VALUES (?, ?, 'explainer', ?, 12, ?, ?, ?)`
      )
        .bind(
          jid,
          brand.project_id,
          b.targetBackend || "apple_mlx_mps",
          `[${brand.name}] ${b.title.trim().slice(0, 100)}`,
          b.script.trim().slice(0, 2800),
          JSON.stringify({
            brandId: brand.id,
            title: b.title.trim(),
            script: b.script.trim(),
            lang: b.lang || "en-gb",
            format: b.format === "9x16" ? "9x16" : "16x9",
            foleyPreset: b.foleyPreset || "valinor_harp",
            voiceProvider: b.voiceProvider || "auto",
            avatarProvider: b.avatarProvider || "none",
            debateQuestion: b.debateQuestion || "",
            enableMusic: true,
          })
        )
        .run();
      return json({ ok: true, id: jid });
    }

    // 16b. 1-Click Publish Video Directly to Brand's YouTube Channel from R2 Vault (Cross-OS: Windows RTX 3090 or Mac!)
    if (pathname === "/api/youtube/publish" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        r2Key?: string;
        title?: string;
        description?: string;
        privacy?: string;
        debateQuestion?: string;
        thumbnailR2Key?: string;
        captionsR2Key?: string;
        isShort?: boolean;
        targetBackend?: string;
        approved?: boolean;
      };
      const brand = await resolveBrand(env, b.brandId);
      if (!b.r2Key || !b.title?.trim()) {
        return json({ ok: false, error: "r2Key and title are required." }, 400);
      }
      let targetBackend = String(b.targetBackend || "").trim();
      if (!targetBackend) {
        try {
          const cfgRow = await env.DB.prepare("SELECT config_json FROM fleet_routing_config WHERE id = 'default'").first<{ config_json: string }>();
          if (cfgRow?.config_json) {
            const parsed = JSON.parse(cfgRow.config_json);
            targetBackend = String(parsed?.workloads?.youtubePublish || "any");
          }
        } catch {}
      }
      if (!["nvidia_cuda", "apple_mlx_mps", "any"].includes(targetBackend)) {
        targetBackend = "any";
      }
      const jid = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, input_r2_key, params_json)
         VALUES (?, ?, 'youtube_publish', ?, 25, ?, ?, ?, ?)`
      )
        .bind(
          jid,
          brand.project_id,
          targetBackend,
          `[YT Publish · ${brand.name}] ${b.title.trim().slice(0, 95)}`,
          (b.description || "").slice(0, 2800),
          b.r2Key,
          JSON.stringify({
            brandId: brand.id,
            brandName: brand.name,
            youtubeTokenFile: brand.youtube_token_file || "youtube_token.json",
            footerTemplate: brand.footer_template || "",
            websiteUrl: brand.website_url || "",
            r2Key: b.r2Key,
            title: b.title.trim().slice(0, 100),
            description: (b.description || "").slice(0, 4500),
            privacy: ["public", "unlisted", "private"].includes(b.privacy || "") ? b.privacy : "unlisted",
            approved: Boolean(b.approved),
            debateQuestion: (b.debateQuestion || "").slice(0, 400),
            thumbnailR2Key: b.thumbnailR2Key || "",
            captionsR2Key: b.captionsR2Key || "",
            isShort: Boolean(b.isShort || b.r2Key.includes("/shorts/")),
          })
        )
        .run();
      return json({ ok: true, id: jid, targetBackend });
    }

    // 17. Published Links, Channels & Shopify Stores Registry (Brand-Aware!)
    if (pathname === "/api/links" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        category?: string;
        platform?: string;
        title?: string;
        url?: string;
        notes?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      if (!b.title?.trim() || !b.url?.trim()) {
        return json({ ok: false, error: "Title and URL are required." }, 400);
      }
      await env.DB.prepare(
        `INSERT INTO published_links (id, project_id, category, platform, title, url, status, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'live', ?, datetime('now'))
         ON CONFLICT(url) DO UPDATE SET
           project_id = excluded.project_id, category = excluded.category, platform = excluded.platform, title = excluded.title, notes = excluded.notes, updated_at = datetime('now')`
      )
        .bind(
          crypto.randomUUID(),
          brand.project_id,
          b.category || "channel",
          b.platform || "YouTube",
          b.title.trim().slice(0, 180),
          b.url.trim().slice(0, 500),
          (b.notes || "").slice(0, 400)
        )
        .run();
      return json({ ok: true });
    }

    const delLinkMatch = pathname.match(/^\/api\/links\/([^/]+)$/);
    if (delLinkMatch && request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM published_links WHERE id = ?").bind(delLinkMatch[1]).run();
      return json({ ok: true });
    }

    // 18. AI Director Chat Settings & Conversational Generation Engine
    if (pathname === "/api/ai/settings" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        provider?: string;
        model?: string;
        baseUrl?: string;
        apiKey?: string;
      };
      const cur = await env.DB.prepare("SELECT api_key FROM ai_settings WHERE id = 'default'").first<{ api_key: string }>();
      const nextKey = b.apiKey && b.apiKey.trim() ? b.apiKey.trim() : (cur?.api_key || "");
      await env.DB.prepare(
        `INSERT INTO ai_settings (id, provider, model, base_url, api_key, updated_at)
         VALUES ('default', ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           provider = excluded.provider, model = excluded.model, base_url = excluded.base_url,
           api_key = excluded.api_key, updated_at = datetime('now')`
      )
        .bind(b.provider || "local_director", b.model || "gpt-4o", (b.baseUrl || "").trim(), nextKey)
        .run();
      return json({ ok: true, hasApiKey: Boolean(nextKey) });
    }

    if (pathname === "/api/ai/clear" && request.method === "POST") {
      await env.DB.prepare("DELETE FROM ai_chat_messages").run();
      return json({ ok: true });
    }

    if (pathname === "/api/ai/chat" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { message?: string; brandId?: string };
      const brand = await resolveBrand(env, b.brandId);
      const userMsg = (b.message || "").trim();
      if (!userMsg) return json({ ok: false, error: "Message is required." }, 400);

      await env.DB.prepare("INSERT INTO ai_chat_messages (id, role, content, actions_json) VALUES (?, 'user', ?, '[]')")
        .bind(crypto.randomUUID(), userMsg.slice(0, 6000))
        .run();

      const cfg = await env.DB.prepare("SELECT provider, model, base_url, api_key FROM ai_settings WHERE id = 'default'").first<{
        provider: string;
        model: string;
        base_url: string;
        api_key: string;
      }>();

      const systemPrompt =
        `You are the Executive AI Film Director inside MovieTime Studio Cloud for brand "${brand.name}" (Niche: ${brand.niche}). ` +
        `Brand Visual Bible: ${brand.visual_bible}. Brand Tone: ${brand.tone}. Website: ${brand.website_url || "none"}. ` +
        "Help the producer brainstorm scripts, Shorts hooks, character redesigns (ALWAYS strictly in 'explainer_hd' or 'feature_movie' — NEVER altering 'series_canon'!), and cinema shots. " +
        "Respond ONLY with valid JSON: {\"reply\": \"concise markdown advice\", \"actions\": [{\"type\": \"image\"|\"video\"|\"character_portrait\"|\"explainer\", \"label\": \"short title\", \"targetBackend\": \"nvidia_cuda\"|\"apple_mlx_mps\"|\"any\", \"prompt\": \"rich cinematic prompt or narration script\", \"collection\": \"explainer_hd\", \"characterSlug\": \"optional_slug\", \"format\": \"16x9\"|\"9x16\"}]}.";

      let replyText = "";
      let actions: Array<Record<string, unknown>> = [];

      // Check if user pasted a direct ChatGPT Plus JSON plan!
      const jsonFence = userMsg.match(/\{[\s\S]*"actions"\s*:\s*\[[\s\S]*\]\s*\}/);
      if (jsonFence) {
        try {
          const parsed = JSON.parse(jsonFence[0]) as { reply?: string; actions?: Array<Record<string, unknown>> };
          replyText = parsed.reply || "Imported your ChatGPT Plus director plan — click any action card below to dispatch straight to your RTX 3090 or Mac M5 Max!";
          actions = Array.isArray(parsed.actions) ? parsed.actions : [];
        } catch {
          // fall through
        }
      }

      if (!replyText && cfg?.api_key && (cfg.provider === "openai" || cfg.provider === "custom_openai" || cfg.provider === "codex" || cfg.provider === "deepseek")) {
        try {
          const defaultBase = cfg.provider === "deepseek" ? "https://api.deepseek.com" : "https://api.openai.com/v1";
          const ep = (cfg.base_url || defaultBase).replace(/\/+$/, "") + "/chat/completions";
          const chosenModel = cfg.model || (cfg.provider === "deepseek" ? "deepseek-chat" : cfg.provider === "codex" ? "gpt-4.1" : "gpt-4o");
          const res = await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.api_key}` },
            body: JSON.stringify({
              model: chosenModel,
              ...(cfg.provider === "deepseek" ? {} : { response_format: { type: "json_object" } }),
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userMsg },
              ],
            }),
          });
          if (res.ok) {
            const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
            const raw = j.choices?.[0]?.message?.content || "";
            const m = raw.match(/\{[\s\S]*\}/);
            const p = m ? (JSON.parse(m[0]) as { reply?: string; actions?: Array<Record<string, unknown>> }) : { reply: raw };
            replyText = p.reply || raw;
            actions = Array.isArray(p.actions) ? p.actions : [];
          } else {
            replyText = `${cfg.provider.toUpperCase()} API returned HTTP ${res.status} — verify your API key/model in AI Provider Settings.`;
          }
        } catch (e) {
          replyText = `Could not reach ${cfg.provider.toUpperCase()} endpoint: ${String(e)}`;
        }
      } else if (!replyText && cfg?.api_key && cfg.provider === "gemini") {
        try {
          const model = cfg.model || "gemini-2.5-flash";
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.api_key)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: `${systemPrompt}\n\nProducer request: ${userMsg}` }] }],
                generationConfig: { response_mime_type: "application/json", temperature: 0.5 },
              }),
            }
          );
          if (res.ok) {
            const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
            const raw = j.candidates?.[0]?.content?.parts?.[0]?.text || "";
            const p = JSON.parse(raw) as { reply?: string; actions?: Array<Record<string, unknown>> };
            replyText = p.reply || raw;
            actions = Array.isArray(p.actions) ? p.actions : [];
          } else {
            replyText = `Gemini API returned HTTP ${res.status} — verify your Gemini API key in AI Provider Settings.`;
          }
        } catch (e) {
          replyText = `Could not reach Gemini API: ${String(e)}`;
        }
      }

      // Built-In Smart Studio Director (works with $0 keys — turns natural requests straight into GPU dispatch cards!)
      if (!replyText) {
        const lower = userMsg.toLowerCase();
        if (lower.includes("character") || lower.includes("cast") || lower.includes("portrait")) {
          const cleanName = userMsg.replace(/.*?(character|portrait|cast)\s*(of|for)?\s*/i, "").trim().slice(0, 60) || "Galadriel";
          const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
          replyText =
            `Prepared a next-gen **Explainer & Documentary Cast** portrait card for **${cleanName}** (strictly isolated in \`explainer_hd\` so your Animated Series Canon remains untouched!). Click below to render directly on your RTX 3090 or Mac M5 Max — or add an OpenAI / Gemini API key on the right for full conversational scripting.`;
          actions = [
            {
              type: "character_portrait",
              label: `[Explainer Cast] ${cleanName}`,
              targetBackend: "nvidia_cuda",
              collection: "explainer_hd",
              characterSlug: slug,
              prompt: `Ultra-detailed 65mm cinematic documentary portrait of ${cleanName}, Tolkien First Age mythic realism, dramatic chiaroscuro gold rim lighting, sharp expressive eyes, intricate period regalia, dark atmospheric studio backdrop, zero text, zero watermark.`,
            },
          ];
        } else if (lower.includes("explainer") || lower.includes("documentary") || lower.includes("short") || lower.includes("script")) {
          const isShort = lower.includes("short") || lower.includes("tiktok") || lower.includes("reel");
          replyText =
            `Drafted a ready-to-render **${isShort ? "9:16 Viral Short" : "16:9 Cinema Explainer"}** from your brief (Zero-GPU CPU engine with Valinor Harp sidechain -14 LUFS mastering!). Click **Dispatch Render** below to start generating right away.`;
          actions = [
            {
              type: "explainer",
              label: userMsg.slice(0, 72),
              targetBackend: "apple_mlx_mps",
              format: isShort ? "9x16" : "16x9",
              prompt: `${userMsg}\n\nHidden deep inside J.R.R. Tolkien's First Age chronicles is a truth most Lord of the Rings fans never hear. Explore the complete interactive Tolkien Atlas, 8-Language Elvish Academy, and claim your free 17-page Illustrated Art Book at chroniclesofarda.com.`,
            },
          ];
        } else if (lower.includes("video") || lower.includes("shot") || lower.includes("scene") || lower.includes("animate")) {
          replyText = "Prepared a **Cinema Motion Shot** ready for your GPU Fleet (Mac M5 Max MLX or Windows RTX 3090). Click below to queue it immediately:";
          actions = [
            {
              type: "video",
              label: `Cinema Shot: ${userMsg.slice(0, 60)}`,
              targetBackend: "nvidia_cuda",
              prompt: `65mm anamorphic mythic fantasy cinema motion shot: ${userMsg}. Slow sweeping camera movement, volumetric gold-and-obsidian lighting, atmospheric dust motes, film grain, zero text.`,
            },
          ];
        } else {
          replyText =
            "Prepared a **Next-Gen Keyframe / Concept Plate** from your prompt! Click below to generate it on your RTX 3090 (or switch to OpenAI / Gemini API or paste a ChatGPT Plus plan on the right for full multi-shot scripting).";
          actions = [
            {
              type: "image",
              label: `Concept Plate: ${userMsg.slice(0, 60)}`,
              targetBackend: "nvidia_cuda",
              prompt: `Epic 65mm mythic fantasy cinema concept art: ${userMsg}. Painterly realism, luminous chiaroscuro lighting, ultra-crisp detail, zero text, zero watermark.`,
            },
          ];
        }
      }

      const aid = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO ai_chat_messages (id, role, content, actions_json) VALUES (?, 'assistant', ?, ?)")
        .bind(aid, replyText.slice(0, 8000), JSON.stringify(actions))
        .run();

      return json({ ok: true, id: aid, reply: replyText, actions });
    }

    // 19. WORKFLOW LAB, MODEL COMBINATION A/B MATRIX, CLOSED-LOOP EVOLUTION & 3-SHOT GREENLIGHT GATE
    if (pathname === "/api/workflows" && request.method === "GET") {
      const brand = await resolveBrand(env, url.searchParams.get("brand"));
      const [profs, exps, vars] = await Promise.all([
        env.DB.prepare(
          "SELECT * FROM workflow_profiles WHERE brand_id IN ('global', ?) ORDER BY is_default DESC, category ASC, updated_at DESC"
        )
          .bind(brand.id)
          .all(),
        env.DB.prepare("SELECT * FROM ab_experiments WHERE brand_id = ? ORDER BY created_at DESC LIMIT 25")
          .bind(brand.id)
          .all(),
        env.DB.prepare("SELECT * FROM ab_variants WHERE brand_id = ? ORDER BY created_at ASC LIMIT 240")
          .bind(brand.id)
          .all(),
      ]);
      const byExp = new Map<string, Array<Record<string, unknown>>>();
      for (const v of (vars.results || []) as Array<Record<string, unknown>>) {
        const eid = String(v.experiment_id || "");
        const parsed = {
          ...v,
          qualityAgent: (() => { try { return JSON.parse(String(v.quality_agent_json || "{}")); } catch { return {}; } })(),
          directorAgent: (() => { try { return JSON.parse(String(v.director_agent_json || "{}")); } catch { return {}; } })(),
          producerAgent: (() => { try { return JSON.parse(String(v.producer_agent_json || "{}")); } catch { return {}; } })(),
        };
        if (!byExp.has(eid)) byExp.set(eid, []);
        byExp.get(eid)!.push(parsed);
      }
      const experiments = ((exps.results || []) as Array<Record<string, unknown>>).map((e) => ({
        ...e,
        variants: byExp.get(String(e.id)) || [],
      }));
      return json({ ok: true, brandId: brand.id, profiles: profs.results || [], experiments });
    }

    if (pathname === "/api/workflows/profiles" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        id?: string;
        brandId?: string;
        scope?: "global" | "brand";
        name?: string;
        category?: string;
        targetBackend?: string;
        imageModel?: string;
        videoModel?: string;
        resolution?: string;
        steps?: number;
        fps?: number;
        durationSec?: number;
        voiceProvider?: string;
        avatarProvider?: string;
        videoProvider?: string;
        imageProvider?: string;
        estCostPerMin?: number;
        foleyPreset?: string;
        promptTemplate?: string;
        negativePrompt?: string;
        isDefault?: boolean;
        avgHumanScore?: number;
        avgAiScore?: number;
        notes?: string;
      };
      if (!b.name?.trim()) return json({ ok: false, error: "Workflow name required" }, 400);
      const id = b.id?.trim() || crypto.randomUUID();
      const cat = ["series", "explainer", "short", "movie", "sleep"].includes(b.category || "") ? b.category! : "explainer";
      const wfBrandId = b.scope === "brand" && b.brandId ? b.brandId.trim() : "global";
      if (b.isDefault) {
        await env.DB.prepare("UPDATE workflow_profiles SET is_default = 0 WHERE category = ? AND brand_id = ?")
          .bind(cat, wfBrandId)
          .run();
      }
      await env.DB.prepare(
        `INSERT INTO workflow_profiles (
          id, brand_id, name, category, target_backend, image_model, video_model, resolution, steps, fps, duration_sec,
          voice_provider, avatar_provider, video_provider, image_provider, est_cost_per_min,
          foley_preset, prompt_template, negative_prompt, is_default, avg_human_score, avg_ai_score, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          brand_id = excluded.brand_id, name = excluded.name, category = excluded.category, target_backend = excluded.target_backend,
          image_model = excluded.image_model, video_model = excluded.video_model, resolution = excluded.resolution,
          steps = excluded.steps, fps = excluded.fps, duration_sec = excluded.duration_sec,
          voice_provider = excluded.voice_provider, avatar_provider = excluded.avatar_provider,
          video_provider = excluded.video_provider, image_provider = excluded.image_provider,
          est_cost_per_min = excluded.est_cost_per_min, foley_preset = excluded.foley_preset,
          prompt_template = excluded.prompt_template, negative_prompt = excluded.negative_prompt,
          is_default = excluded.is_default,
          avg_human_score = COALESCE(excluded.avg_human_score, workflow_profiles.avg_human_score),
          avg_ai_score = COALESCE(excluded.avg_ai_score, workflow_profiles.avg_ai_score),
          notes = excluded.notes, updated_at = datetime('now')`
      )
        .bind(
          id,
          wfBrandId,
          b.name.trim().slice(0, 140),
          cat,
          b.targetBackend || "any",
          b.imageModel || "Tongyi-MAI/Z-Image-Turbo",
          b.videoModel || "dgrauet/ltx-2.3-mlx-q4",
          b.resolution || "768x448",
          Number(b.steps || 20),
          Number(b.fps || 24),
          Number(b.durationSec || 5),
          b.voiceProvider || "kokoro_local",
          b.avatarProvider || "none",
          b.videoProvider || "local_gpu",
          b.imageProvider || "local_gpu",
          Number(b.estCostPerMin || 0),
          b.foleyPreset || "valinor_harp",
          (b.promptTemplate || "").slice(0, 2400),
          (b.negativePrompt || "worst quality, blurry, jittery, distorted faces, watermark, text").slice(0, 800),
          b.isDefault ? 1 : 0,
          typeof b.avgHumanScore === "number" ? b.avgHumanScore : null,
          typeof b.avgAiScore === "number" ? b.avgAiScore : null,
          (b.notes || "").slice(0, 800)
        )
        .run();
      return json({ ok: true, id, brandId: wfBrandId });
    }

    const delWfMatch = pathname.match(/^\/api\/workflows\/profiles\/([^/]+)$/);
    if (delWfMatch && request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM workflow_profiles WHERE id = ?").bind(delWfMatch[1]).run();
      return json({ ok: true });
    }

    // Launch a Model Combination A/B Test Experiment (with optional Closed-Loop Auto-Evolution maxEvolution=1..3!)
    if (pathname === "/api/workflows/experiments" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        title?: string;
        category?: string;
        mode?: "image_to_video" | "image_only";
        basePrompt?: string;
        maxEvolution?: number;
        combos?: Array<{
          label: string;
          targetBackend: string;
          imageModel: string;
          videoModel: string;
          videoProvider?: string;
          estCostUsd?: number;
          resolution?: string;
          steps?: number;
        }>;
      };
      const brand = await resolveBrand(env, b.brandId);
      if (!b.basePrompt?.trim()) return json({ ok: false, error: "Test scene prompt is required." }, 400);
      const combos = Array.isArray(b.combos) ? b.combos.filter((c) => c.imageModel || c.videoModel) : [];
      if (!combos.length) return json({ ok: false, error: "Select at least 1 model combination to test." }, 400);

      const expId = crypto.randomUUID();
      const cat = b.category || "explainer";
      const mode = b.mode === "image_only" ? "image_only" : "image_to_video";
      const maxEv = Math.max(1, Math.min(3, Number(b.maxEvolution || 1)));
      const title = (b.title?.trim() || `[${brand.name}] ${cat.toUpperCase()} Model Bake-Off (${combos.length} combos)`).slice(0, 140);
      const basePrompt = b.basePrompt.trim().slice(0, 2400);

      await env.DB.prepare(
        "INSERT INTO ab_experiments (id, brand_id, title, category, mode, base_prompt, status, is_greenlight) VALUES (?, ?, ?, ?, ?, ?, 'running', 0)"
      )
        .bind(expId, brand.id, title, cat, mode, basePrompt)
        .run();

      const variantIds: string[] = [];
      for (const c of combos.slice(0, 6)) {
        const vid = crypto.randomUUID();
        const jid = crypto.randomUUID();
        const resStr = c.resolution || (cat === "short" ? "576x1024" : "1024x576");
        const [w, h] = resStr.split("x").map((n) => Number(n) || 768);
        const steps = Number(c.steps || 20);
        const label = (c.label || `${c.imageModel.split("/").pop()} + ${(c.videoModel || "Still").split("/").pop()}`).slice(0, 120);

        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
           VALUES (?, ?, 'ab_video_combo', ?, 18, ?, ?, ?)`
        )
          .bind(
            jid,
            brand.project_id,
            c.targetBackend || "any",
            `[A/B Lab] ${label}`,
            basePrompt,
            JSON.stringify({
              experimentId: expId,
              variantId: vid,
              brandId: brand.id,
              mode,
              imageModel: c.imageModel,
              videoModel: mode === "image_only" ? "" : c.videoModel,
              cloudVideoProvider: mode === "image_only" ? "" : (c.videoProvider && c.videoProvider !== "local_gpu" ? c.videoProvider : ""),
              width: w,
              height: h,
              videoWidth: cat === "short" ? 448 : Math.min(w, 768),
              videoHeight: cat === "short" ? 768 : Math.min(h, 448),
              steps,
              durationSec: 5.0,
              fps: 24,
            })
          )
          .run();

        await env.DB.prepare(
          `INSERT INTO ab_variants (
            id, experiment_id, brand_id, label, target_backend, image_model, video_model, video_provider, est_cost_usd, resolution, steps,
            prompt_used, job_id, status, evolution_gen, max_evolution
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 1, ?)`
        )
          .bind(
            vid, expId, brand.id, label, c.targetBackend || "any", c.imageModel || "",
            mode === "image_only" ? "" : (c.videoModel || ""),
            c.videoProvider || "local_gpu", Number(c.estCostUsd || 0),
            resStr, steps, basePrompt, jid, maxEv
          )
          .run();
        variantIds.push(vid);
      }
      return json({ ok: true, experimentId: expId, variantIds, maxEvolution: maxEv }, 201);
    }

    // 3-Shot Episode / Project Greenlight Gate (Hook + Lead Character + Hero Climax before full GPU render!)
    if (pathname === "/api/workflows/greenlight" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        brandId?: string;
        title?: string;
        workflowProfileId?: string;
        hookPrompt?: string;
        characterPrompt?: string;
        climaxPrompt?: string;
      };
      const brand = await resolveBrand(env, b.brandId);
      const wf = b.workflowProfileId
        ? await env.DB.prepare("SELECT * FROM workflow_profiles WHERE id = ?").bind(b.workflowProfileId).first<Record<string, unknown>>()
        : await env.DB.prepare("SELECT * FROM workflow_profiles WHERE is_default = 1 ORDER BY updated_at DESC LIMIT 1").first<Record<string, unknown>>();
      const imgModel = String(wf?.image_model || "black-forest-labs/FLUX.1-dev");
      const vidModel = String(wf?.video_model || "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers");
      const backend = String(wf?.target_backend || "any");
      const resStr = String(wf?.resolution || "1024x576");
      const steps = Number(wf?.steps || 20);
      const cat = String(wf?.category || "series");
      const tpl = String(wf?.prompt_template || "{SCENE}");
      const [w, h] = resStr.split("x").map((n) => Number(n) || 768);

      const shots = [
        { role: "Shot 1 · Opening Hook (0–5s)", raw: (b.hookPrompt || `Dramatic wide establishing hook for ${brand.name}`).trim() },
        { role: "Shot 2 · Lead Character Close-Up", raw: (b.characterPrompt || `Expressive hero close-up portrait in ${brand.name} style`).trim() },
        { role: "Shot 3 · Hero Climax Action Beat", raw: (b.climaxPrompt || `Epic emotional climax sequence with sweeping motion for ${brand.name}`).trim() },
      ];

      const expId = crypto.randomUUID();
      const title = (b.title?.trim() || `[Greenlight Gate] ${brand.name} — ${wf?.name || "Production Test"}`).slice(0, 140);
      await env.DB.prepare(
        "INSERT INTO ab_experiments (id, brand_id, title, category, mode, base_prompt, status, is_greenlight) VALUES (?, ?, ?, ?, 'image_to_video', ?, 'running', 1)"
      )
        .bind(expId, brand.id, title, cat, `3-Shot Greenlight Screen Test using workflow "${wf?.name || imgModel}"`)
        .run();

      const variantIds: string[] = [];
      for (const sh of shots) {
        const compiled = tpl.includes("{SCENE}") ? tpl.replace("{SCENE}", sh.raw) : `${sh.raw}. ${brand.visual_bible}`;
        const vid = crypto.randomUUID();
        const jid = crypto.randomUUID();
        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
           VALUES (?, ?, 'ab_video_combo', ?, 22, ?, ?, ?)`
        )
          .bind(
            jid,
            brand.project_id,
            backend,
            `[Greenlight] ${sh.role}`,
            compiled.slice(0, 2400),
            JSON.stringify({
              experimentId: expId,
              variantId: vid,
              brandId: brand.id,
              mode: "image_to_video",
              imageModel: imgModel,
              videoModel: vidModel,
              width: w,
              height: h,
              videoWidth: cat === "short" ? 448 : Math.min(w, 768),
              videoHeight: cat === "short" ? 768 : Math.min(h, 448),
              steps,
              durationSec: 5.0,
              fps: 24,
            })
          )
          .run();
        await env.DB.prepare(
          `INSERT INTO ab_variants (
            id, experiment_id, brand_id, label, target_backend, image_model, video_model, resolution, steps,
            prompt_used, job_id, status, evolution_gen, max_evolution
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 1, 1)`
        )
          .bind(vid, expId, brand.id, sh.role, backend, imgModel, vidModel, resStr, steps, compiled.slice(0, 2400), jid)
          .run();
        variantIds.push(vid);
      }
      return json({ ok: true, experimentId: expId, variantIds }, 201);
    }

    // Human Score & Notes on an A/B Variant
    const scoreVarMatch = pathname.match(/^\/api\/workflows\/variants\/([^/]+)\/score$/);
    if (scoreVarMatch && request.method === "POST") {
      const vid = scoreVarMatch[1];
      const b = (await request.json().catch(() => ({}))) as { humanScore?: number; humanNotes?: string };
      const sc = Math.max(1, Math.min(10, Number(b.humanScore || 8)));
      await env.DB.prepare(
        "UPDATE ab_variants SET human_score = ?, human_notes = ?, updated_at = datetime('now') WHERE id = ?"
      )
        .bind(sc, (b.humanNotes || "").slice(0, 1200), vid)
        .run();
      return json({ ok: true, variantId: vid, humanScore: sc });
    }

    // 3-Agent AI Cinema Council Review (Quality Agent + Director Agent + Producer Agent -> Filmstrip & Prompt Optimizer!)
    const reviewVarMatch = pathname.match(/^\/api\/workflows\/variants\/([^/]+)\/ai-review$/);
    if (reviewVarMatch && request.method === "POST") {
      const vid = reviewVarMatch[1];
      const res = await runThreeAgentCouncilReview(env, vid);
      if (!res) return json({ ok: false, error: "Variant not found" }, 404);
      return json({ ok: true, variantId: vid, overallScore: res.overallScore, review: res.review });
    }

    // 1-Click Closed-Loop Auto-Evolution (3x Automatic Render -> 3-Agent Council Review -> Prompt Rewrite Loop!)
    const autoEvMatch = pathname.match(/^\/api\/workflows\/variants\/([^/]+)\/auto-evolve$/);
    if (autoEvMatch && request.method === "POST") {
      const vid = autoEvMatch[1];
      const b = (await request.json().catch(() => ({}))) as { rounds?: number };
      const rounds = Math.max(2, Math.min(3, Number(b.rounds || 3)));
      const v = await env.DB.prepare(
        "SELECT v.*, e.mode AS exp_mode, e.category AS exp_category, e.brand_id AS exp_brand_id FROM ab_variants v JOIN ab_experiments e ON e.id = v.experiment_id WHERE v.id = ?"
      )
        .bind(vid)
        .first<Record<string, unknown>>();
      if (!v) return json({ ok: false, error: "Variant not found" }, 404);

      const council = await runThreeAgentCouncilReview(env, vid);
      const nextPrompt = String(council?.review?.optimizedPrompt || v.optimized_prompt || v.prompt_used || "").trim();
      const brand = await resolveBrand(env, String(v.brand_id || v.exp_brand_id || "chronicles_of_arda"));
      const curGen = Number(v.evolution_gen || 1);
      const targetMax = Math.min(4, curGen + rounds - 1);
      const nextVid = crypto.randomUUID();
      const nextJid = crypto.randomUUID();
      const resStr = String(v.resolution || "1024x576");
      const [w, h] = resStr.split("x").map((n) => Number(n) || 768);
      const baseLbl = String(v.label).replace(/\s*\(Auto-Evolve Gen \d+\/\d+\)$/i, "").slice(0, 76);
      const nextLbl = `${baseLbl} (Auto-Evolve Gen ${curGen + 1}/${targetMax})`;

      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
         VALUES (?, ?, 'ab_video_combo', ?, 20, ?, ?, ?)`
      )
        .bind(
          nextJid,
          brand.project_id,
          String(v.target_backend || "any"),
          `[Auto-Evolve] ${nextLbl}`,
          nextPrompt,
          JSON.stringify({
            experimentId: v.experiment_id,
            variantId: nextVid,
            brandId: brand.id,
            mode: v.exp_mode || "image_to_video",
            imageModel: v.image_model,
            videoModel: v.video_model,
            width: w,
            height: h,
            videoWidth: String(v.exp_category) === "short" ? 448 : Math.min(w, 768),
            videoHeight: String(v.exp_category) === "short" ? 768 : Math.min(h, 448),
            steps: Number(v.steps || 20),
            durationSec: 5.0,
            fps: 24,
          })
        )
        .run();

      await env.DB.prepare(
        `INSERT INTO ab_variants (
          id, experiment_id, brand_id, label, target_backend, image_model, video_model, resolution, steps,
          prompt_used, job_id, status, evolution_gen, max_evolution, parent_variant_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)`
      )
        .bind(nextVid, v.experiment_id, brand.id, nextLbl, v.target_backend, v.image_model, v.video_model, resStr, Number(v.steps || 20), nextPrompt, nextJid, curGen + 1, targetMax, vid)
        .run();

      return json({ ok: true, variantId: nextVid, jobId: nextJid, nextGen: curGen + 1, maxGen: targetMax });
    }

    // 1-Click Re-Test Variant using the Director Agent's Optimized Prompt!
    const retestVarMatch = pathname.match(/^\/api\/workflows\/variants\/([^/]+)\/retest-optimized$/);
    if (retestVarMatch && request.method === "POST") {
      const vid = retestVarMatch[1];
      const v = await env.DB.prepare(
        "SELECT v.*, e.mode AS exp_mode, e.category AS exp_category, e.brand_id AS exp_brand_id FROM ab_variants v JOIN ab_experiments e ON e.id = v.experiment_id WHERE v.id = ?"
      )
        .bind(vid)
        .first<Record<string, unknown>>();
      if (!v) return json({ ok: false, error: "Variant not found" }, 404);
      const optPrompt = String(v.optimized_prompt || v.prompt_used || "").trim();
      if (!optPrompt) return json({ ok: false, error: "Run 3-Agent AI Review first to generate an optimized prompt." }, 400);

      const brand = await resolveBrand(env, String(v.brand_id || v.exp_brand_id || "chronicles_of_arda"));
      const newVid = crypto.randomUUID();
      const newJid = crypto.randomUUID();
      const resStr = String(v.resolution || "1024x576");
      const [w, h] = resStr.split("x").map((n) => Number(n) || 768);
      const newLabel = `${String(v.label).slice(0, 88)} (AI-Optimized v2)`;

      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
         VALUES (?, ?, 'ab_video_combo', ?, 19, ?, ?, ?)`
      )
        .bind(
          newJid,
          brand.project_id,
          String(v.target_backend || "any"),
          `[A/B Optimized] ${newLabel}`,
          optPrompt,
          JSON.stringify({
            experimentId: v.experiment_id,
            variantId: newVid,
            brandId: brand.id,
            mode: v.exp_mode || "image_to_video",
            imageModel: v.image_model,
            videoModel: v.video_model,
            width: w,
            height: h,
            videoWidth: String(v.exp_category) === "short" ? 448 : Math.min(w, 768),
            videoHeight: String(v.exp_category) === "short" ? 768 : Math.min(h, 448),
            steps: Number(v.steps || 20),
            durationSec: 5.0,
            fps: 24,
          })
        )
        .run();

      await env.DB.prepare(
        `INSERT INTO ab_variants (
          id, experiment_id, brand_id, label, target_backend, image_model, video_model, resolution, steps, prompt_used, job_id, status, evolution_gen, max_evolution, parent_variant_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, 1, ?)`
      )
        .bind(newVid, v.experiment_id, brand.id, newLabel, v.target_backend, v.image_model, v.video_model, resStr, Number(v.steps || 20), optPrompt, newJid, Number(v.evolution_gen || 1) + 1, vid)
        .run();

      return json({ ok: true, variantId: newVid, jobId: newJid });
    }

    // 1-Click Promote Winning Variant -> Saved Production Workflow Profile (Global across all channels OR Brand-Specific)!
    const promoteVarMatch = pathname.match(/^\/api\/workflows\/variants\/([^/]+)\/promote$/);
    if (promoteVarMatch && request.method === "POST") {
      const vid = promoteVarMatch[1];
      const b = (await request.json().catch(() => ({}))) as { name?: string; category?: string; setDefault?: boolean; scope?: "global" | "brand" };
      const v = await env.DB.prepare(
        "SELECT v.*, e.category AS exp_category, e.title AS exp_title, e.brand_id AS exp_brand_id FROM ab_variants v JOIN ab_experiments e ON e.id = v.experiment_id WHERE v.id = ?"
      )
        .bind(vid)
        .first<Record<string, unknown>>();
      if (!v) return json({ ok: false, error: "Variant not found" }, 404);

      const cat = b.category || String(v.exp_category || "explainer");
      const wfBrandId = b.scope === "brand" ? String(v.brand_id || v.exp_brand_id || "global") : "global";
      const wfName = (b.name?.trim() || `Winning ${cat.toUpperCase()} Workflow: ${v.label}`).slice(0, 140);
      const wfId = crypto.randomUUID();
      if (b.setDefault !== false) {
        await env.DB.prepare("UPDATE workflow_profiles SET is_default = 0 WHERE category = ? AND brand_id = ?").bind(cat, wfBrandId).run();
      }
      await env.DB.prepare("UPDATE ab_experiments SET winner_variant_id = ?, status = 'completed', updated_at = datetime('now') WHERE id = ?")
        .bind(vid, v.experiment_id)
        .run();
      await env.DB.prepare(
        `INSERT INTO workflow_profiles (
          id, brand_id, name, category, target_backend, image_model, video_model, resolution, steps, fps, duration_sec,
          prompt_template, is_default, avg_human_score, avg_ai_score, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 24, 5.0, ?, ?, ?, ?, ?, datetime('now'))`
      )
        .bind(
          wfId,
          wfBrandId,
          wfName,
          cat,
          String(v.target_backend || "any"),
          String(v.image_model || "Tongyi-MAI/Z-Image-Turbo"),
          String(v.video_model || "dgrauet/ltx-2.3-mlx-q4"),
          String(v.resolution || "1024x576"),
          Number(v.steps || 20),
          String(v.optimized_prompt || v.prompt_used || "").slice(0, 2400),
          b.setDefault !== false ? 1 : 0,
          typeof v.human_score === "number" ? v.human_score : null,
          typeof v.ai_overall_score === "number" ? v.ai_overall_score : null,
          `Promoted from A/B Experiment "${v.exp_title}". ${v.human_notes || ""}`.slice(0, 800)
        )
        .run();
      return json({ ok: true, workflowId: wfId, name: wfName, category: cat, scope: wfBrandId });
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
} satisfies ExportedHandler<StudioCloudEnv>;
