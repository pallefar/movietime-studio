import {
  clearSessionCookie,
  createSessionCookie,
  hashPassword,
  readAdminSession,
  verifyPassword,
  verifyWorkerBearer,
} from "./auth";
import { LOGIN_HTML, renderStudioDashboardHtml } from "./ui";

export interface StudioCloudEnv extends Env {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
  WORKER_API_TOKEN?: string;
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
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

    // 1b. PUBLIC Spotify & Apple Podcasts RSS 2.0 Feed + Zero-Egress R2 Audio Streaming
    if (pathname === "/podcast/feed.xml" && (request.method === "GET" || request.method === "HEAD")) {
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
      const itemsXml = (eps.results || [])
        .map((ep) => {
          const fname = ep.r2_key.split("/").pop() || `${ep.slug}.mp3`;
          const audioUrl = `${origin}/podcast/audio/${encodeURIComponent(fname)}`;
          const desc = `${ep.description}${ep.youtube_url ? `\n\nWatch the Illustrated Film on YouTube: ${ep.youtube_url}` : ""}\n\nExplore the Interactive Tolkien Atlas, 8-Language Academy & Free Art Book: https://chroniclesofarda.com`;
          return `    <item>
      <title>${xmlEsc(ep.title)}</title>
      <guid isPermaLink="false">chronicles-of-arda-${xmlEsc(ep.slug)}</guid>
      <link>${xmlEsc(ep.youtube_url || "https://chroniclesofarda.com")}</link>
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
    <title>Chronicles of Arda — Tolkien Lore, First Age &amp; The Silmarillion</title>
    <link>https://chroniclesofarda.com</link>
    <atom:link href="${origin}/podcast/feed.xml" rel="self" type="application/rss+xml" />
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
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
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
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    // All remaining /api/* routes require EITHER Admin Session OR valid Worker Bearer Token
    if (!adminSession && !isWorkerAuth) {
      return json({ ok: false, error: "Unauthorized — sign in or provide Worker Bearer token." }, 401);
    }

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
          JSON.stringify({
            mlxReady: Boolean(w.mlxReady),
            cudaAvailable: Boolean(w.cudaAvailable),
            studioConnected: Boolean(w.studioConnected),
            studioUrl: w.studioUrl ? String(w.studioUrl) : "",
            workerUrl: w.workerUrl ? String(w.workerUrl) : "",
            lanIp: w.lanIp ? String(w.lanIp) : "",
            ssdFreeGb: Number(w.ssdFreeGb || 0),
            models: Array.isArray(w.models) ? w.models : [],
          })
        )
        .run();

      return json({ ok: true, workerId, paused: Boolean(remotePaused) });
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

    // 7. Outbound Pull-Queue: Claim Next Job (Lease-Protected!)
    if (pathname === "/api/workers/claim" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        workerId?: string;
        workerName?: string;
        backend?: string;
        capabilities?: string[];
      };
      const workerId = String(body.workerId || body.workerName || "gpu_worker").slice(0, 80);
      const backend = String(body.backend || "nvidia_cuda");

      // Check if admin remotely paused this node
      const wRow = await env.DB.prepare("SELECT paused FROM gpu_workers WHERE worker_id = ?")
        .bind(workerId)
        .first<{ paused: number }>();
      if (wRow?.paused) {
        return json({ ok: true, job: null, paused: true });
      }

      // Reclaim any abandoned jobs whose 15-min lease expired (e.g. laptop closed lid!)
      await env.DB.prepare(
        `UPDATE render_jobs
         SET status = 'queued', claimed_by = NULL, claimed_at = NULL, lease_expires_at = NULL
         WHERE status = 'claimed' AND lease_expires_at < datetime('now')`
      ).run();

      const candidate = await env.DB.prepare(
        `SELECT * FROM render_jobs
         WHERE status = 'queued' AND (target_backend = 'any' OR target_backend = ?)
         ORDER BY priority DESC, created_at ASC
         LIMIT 1`
      )
        .bind(backend)
        .first<Record<string, unknown>>();

      if (!candidate) {
        return json({ ok: true, job: null });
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

      return json({
        ok: true,
        job: {
          ...candidate,
          params: JSON.parse(String(candidate.params_json || "{}")),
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

        // If this was a non-locked character_portrait job, attach the newly rendered portrait to that collection!
        const jobRow = await env.DB.prepare("SELECT job_type, params_json FROM render_jobs WHERE id = ?")
          .bind(body.jobId)
          .first<{ job_type: string; params_json: string }>();
        if (jobRow?.job_type === "character_portrait" && body.outputR2Key) {
          try {
            const p = JSON.parse(jobRow.params_json || "{}") as {
              characterSlug?: string;
              collection?: string;
              modelUsed?: string;
            };
            if (p.characterSlug && p.collection && p.collection !== "series_canon") {
              await env.DB.prepare(
                `UPDATE cast_profiles
                 SET r2_key = ?, model_used = COALESCE(?, model_used), updated_at = datetime('now')
                 WHERE character_slug = ? AND collection = ? AND locked = 0`
              )
                .bind(body.outputR2Key, p.modelUsed || null, p.characterSlug, p.collection)
                .run();
            }
          } catch {
            // ignore metadata parse error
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
      }
      return json({ ok: true, jobId: body.jobId });
    }

    // 9. Cloudflare R2 Streaming Upload (ZERO buffering — streams straight from Mac/Win/Browser into R2!)
    if (pathname === "/api/r2/upload" && request.method === "PUT") {
      const key = sanitizeR2Key(url.searchParams.get("key") || "");
      if (!key) return json({ ok: false, error: "Invalid or missing ?key=" }, 400);
      if (!request.body) return json({ ok: false, error: "Empty request body" }, 400);

      const contentType = request.headers.get("Content-Type") || "application/octet-stream";
      const title = (url.searchParams.get("title") || key.split("/").pop() || key).slice(0, 180);
      const projectId = url.searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";
      const episodeId = url.searchParams.get("episodeId") || null;

      const obj = await env.MEDIA.put(key, request.body, {
        httpMetadata: { contentType },
      });

      const sizeBytes = obj?.size || Number(request.headers.get("Content-Length") || 0);
      await env.DB.prepare(
        `INSERT INTO media_assets (id, project_id, episode_id, kind, title, r2_key, content_type, size_bytes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(r2_key) DO UPDATE SET
           title = excluded.title,
           content_type = excluded.content_type,
           size_bytes = excluded.size_bytes`
      )
        .bind(crypto.randomUUID(), projectId, episodeId, inferKind(contentType, key), title, key, contentType, sizeBytes)
        .run();

      return json({ ok: true, r2Key: key, sizeBytes, url: `/api/r2/object/${key}` });
    }

    // 10. Cloudflare R2 Streaming Read with HTTP Range (206 Partial Content for instant <video> scrubbing!)
    if (pathname.startsWith("/api/r2/object/") && (request.method === "GET" || request.method === "HEAD")) {
      const key = sanitizeR2Key(decodeURIComponent(pathname.slice("/api/r2/object/".length)));
      if (!key) return json({ ok: false, error: "Invalid R2 key" }, 400);

      const rangeHeader = request.headers.get("Range");
      const object = await env.MEDIA.get(key, rangeHeader ? { range: request.headers } : undefined);
      if (!object) return json({ ok: false, error: "Not found in R2" }, 404);

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("ETag", object.httpEtag);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Cache-Control", "private, max-age=3600");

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

    // 11. Dashboard Overview Data
    if (pathname === "/api/dashboard" && request.method === "GET") {
      const [projects, episodes, workers, jobs, media, comp, podcastEps, syndItems, castRows, linkRows, aiCfg, chatRows] =
        await Promise.all([
          env.DB.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all(),
          env.DB.prepare("SELECT * FROM episodes ORDER BY episode_number ASC").all(),
          env.DB.prepare("SELECT * FROM gpu_workers ORDER BY last_seen_at DESC").all(),
          env.DB.prepare("SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 60").all(),
          env.DB.prepare("SELECT * FROM media_assets ORDER BY created_at DESC LIMIT 200").all(),
          env.DB.prepare("SELECT version, updated_at FROM companion_releases WHERE id = 'latest'").first<{
            version: string;
            updated_at: string;
          }>(),
          env.DB.prepare("SELECT * FROM podcast_episodes ORDER BY episode_number DESC").all(),
          env.DB.prepare("SELECT * FROM syndication_queue ORDER BY created_at DESC LIMIT 60").all(),
          env.DB.prepare("SELECT * FROM cast_profiles ORDER BY collection ASC, name ASC").all(),
          env.DB.prepare("SELECT * FROM published_links ORDER BY category ASC, views DESC, title ASC LIMIT 200").all(),
          env.DB.prepare("SELECT provider, model, base_url, api_key FROM ai_settings WHERE id = 'default'").first<{
            provider: string;
            model: string;
            base_url: string;
            api_key: string;
          }>(),
          env.DB.prepare("SELECT * FROM ai_chat_messages ORDER BY created_at ASC LIMIT 50").all(),
        ]);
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
          mlxReady: Boolean(meta.mlxReady),
          cudaAvailable: Boolean(meta.cudaAvailable),
          studioConnected: Boolean(meta.studioConnected),
          studioUrl: String(meta.studioUrl || ""),
          workerUrl: String(meta.workerUrl || ""),
          ssdFreeGb: Number(meta.ssdFreeGb || 0),
        };
      });
      return json({
        ok: true,
        projects: projects.results,
        episodes: episodes.results,
        workers: parsedWorkers,
        jobs: jobs.results,
        media: media.results,
        podcastEpisodes: podcastEps.results,
        syndicationQueue: syndItems.results,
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
        podcastFeedUrl: `${url.origin}/podcast/feed.xml`,
        companionVersion: comp?.version || "2.1.0",
      });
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

    // 12. Enqueue New Pull-Queue Render Job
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
        !["image", "video", "explainer", "ffmpeg_assemble", "download_model", "select_model", "character_portrait"].includes(
          jobType
        )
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

    const jobActMatch = pathname.match(/^\/api\/jobs\/([^/]+)\/(cancel|retry)$/);
    if (jobActMatch && request.method === "POST") {
      const [, jobId, action] = jobActMatch;
      if (action === "cancel") {
        await env.DB.prepare("UPDATE render_jobs SET status = 'cancelled' WHERE id = ? AND status = 'queued'")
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

      return json({ ok: true });
    }

    // 15. Cast & Characters Studio (STRICT lock protecting Animated Series Canon!)
    if (pathname === "/api/cast/generate" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        collection?: string;
        characterSlug?: string;
        batchAll?: boolean;
        targetBackend?: string;
        promptOverride?: string;
        width?: number;
        height?: number;
        steps?: number;
      };
      const col = (b.collection || "explainer_hd").trim();
      if (col === "series_canon") {
        return json(
          {
            ok: false,
            error:
              "LOCKED: Animated Series Canon portraits stay strictly with The Silmarillion Illustrated Parts I–XII. Switch to 'Explainer & Documentary Cast' or 'Phase 3 Feature Film Cast' to regenerate with newer models.",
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
      const projId = "5c5af5a5-878c-466f-b648-4421502771f7";

      let targets: Array<Record<string, unknown>> = [];
      if (b.batchAll) {
        const rows = await env.DB.prepare(
          "SELECT * FROM cast_profiles WHERE collection = ? AND locked = 0 ORDER BY name ASC"
        )
          .bind(col)
          .all<Record<string, unknown>>();
        targets = rows.results || [];
      } else if (b.characterSlug) {
        const row = await env.DB.prepare(
          "SELECT * FROM cast_profiles WHERE character_slug = ? AND collection = ? AND locked = 0"
        )
          .bind(b.characterSlug, col)
          .first<Record<string, unknown>>();
        if (row) targets = [row];
      }

      if (!targets.length) {
        return json({ ok: false, error: "No editable cast profiles matched." }, 404);
      }

      const queuedIds: string[] = [];
      for (const c of targets) {
        const prompt = (
          (!b.batchAll && b.promptOverride?.trim()) ||
          String(c.prompt_dna || `65mm cinema character portrait of ${c.name}`)
        ).slice(0, 2800);
        if (!b.batchAll && b.promptOverride?.trim()) {
          await env.DB.prepare("UPDATE cast_profiles SET prompt_dna = ?, updated_at = datetime('now') WHERE id = ? AND locked = 0")
            .bind(prompt, c.id)
            .run();
        }
        const jid = crypto.randomUUID();
        await env.DB.prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
           VALUES (?, ?, 'character_portrait', ?, 15, ?, ?, ?)`
        )
          .bind(
            jid,
            projId,
            backend,
            `[${col === "explainer_hd" ? "Explainer Cast" : "Movie Cast"}] ${c.name}`,
            prompt,
            JSON.stringify({
              characterSlug: c.character_slug,
              characterName: c.name,
              collection: col,
              width: w,
              height: h,
              steps,
            })
          )
          .run();
        queuedIds.push(jid);
      }
      return json({ ok: true, queuedCount: queuedIds.length, jobIds: queuedIds, collection: col });
    }

    if (pathname === "/api/cast/new" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        name?: string;
        role?: string;
        collection?: string;
        promptDna?: string;
        wardrobe?: string;
      };
      const col = b.collection === "feature_movie" ? "feature_movie" : "explainer_hd";
      const name = (b.name || "").trim();
      if (!name) return json({ ok: false, error: "Character name required" }, 400);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
      const projId = "5c5af5a5-878c-466f-b648-4421502771f7";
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
          (b.promptDna || `Ultra-detailed 65mm cinematic portrait of ${name}, dramatic rim lighting, masterpiece realism, zero text.`).slice(0, 2400),
          (b.wardrobe || "").slice(0, 1000)
        )
        .run();
      return json({ ok: true, slug, collection: col });
    }

    // 16. Cloud Explainer & Documentary Dispatch (runs CPU engine on Companion -> streams 1080p MP4 to R2!)
    if (pathname === "/api/explainers/generate" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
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
      if (!b.title?.trim() || !b.script?.trim()) {
        return json({ ok: false, error: "Title and narration script are required." }, 400);
      }
      const jid = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json)
         VALUES (?, '5c5af5a5-878c-466f-b648-4421502771f7', 'explainer', ?, 12, ?, ?, ?)`
      )
        .bind(
          jid,
          b.targetBackend || "apple_mlx_mps",
          `[Explainer] ${b.title.trim().slice(0, 120)}`,
          b.script.trim().slice(0, 2800),
          JSON.stringify({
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

    // 17. Published Links, Channels & Shopify Stores Registry
    if (pathname === "/api/links" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as {
        category?: string;
        platform?: string;
        title?: string;
        url?: string;
        notes?: string;
      };
      if (!b.title?.trim() || !b.url?.trim()) {
        return json({ ok: false, error: "Title and URL are required." }, 400);
      }
      await env.DB.prepare(
        `INSERT INTO published_links (id, category, platform, title, url, status, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, 'live', ?, datetime('now'))
         ON CONFLICT(url) DO UPDATE SET
           category = excluded.category, platform = excluded.platform, title = excluded.title, notes = excluded.notes, updated_at = datetime('now')`
      )
        .bind(
          crypto.randomUUID(),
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
      const b = (await request.json().catch(() => ({}))) as { message?: string };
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
        "You are the Executive AI Film Director inside MovieTime Studio Cloud for Chronicles of Arda (Tolkien Legendarium). " +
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

      if (!replyText && cfg?.api_key && (cfg.provider === "openai" || cfg.provider === "custom_openai")) {
        try {
          const ep = (cfg.base_url || "https://api.openai.com/v1").replace(/\/+$/, "") + "/chat/completions";
          const res = await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.api_key}` },
            body: JSON.stringify({
              model: cfg.model || "gpt-4o",
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userMsg },
              ],
            }),
          });
          if (res.ok) {
            const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
            const raw = j.choices?.[0]?.message?.content || "";
            const p = JSON.parse(raw) as { reply?: string; actions?: Array<Record<string, unknown>> };
            replyText = p.reply || raw;
            actions = Array.isArray(p.actions) ? p.actions : [];
          } else {
            replyText = `OpenAI API returned HTTP ${res.status} — verify your API key/model in AI Provider Settings.`;
          }
        } catch (e) {
          replyText = `Could not reach OpenAI endpoint: ${String(e)}`;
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

    return json({ ok: false, error: "Not found" }, 404);
  },
} satisfies ExportedHandler<StudioCloudEnv>;
