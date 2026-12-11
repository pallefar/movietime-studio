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

    // 1. Health probe (public, non-sensitive)
    if (pathname === "/api/health") {
      return json({ ok: true, service: "movietime-studio-cloud", r2: "movietime-studio-media" });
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
        "SELECT id, email, password_hash, role FROM admin_users WHERE email = ?"
      )
        .bind(email)
        .first<{ id: string; email: string; password_hash: string; role: string }>();

      const valid = user ? await verifyPassword(password, user.password_hash) : false;
      if (!user || !valid) {
        return json({ ok: false, error: "Invalid admin email or password." }, 401);
      }
      const cookie = await createSessionCookie(user.email, user.role, sessionSecret, isHttps);
      return json({ ok: true, email: user.email, role: user.role }, 200, { "Set-Cookie": cookie });
    }

    if (pathname === "/api/auth/logout" && request.method === "POST") {
      return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(isHttps) });
    }

    // Check caller auth (Admin Cookie OR Worker Bearer Token)
    const adminSession = await readAdminSession(request, sessionSecret);
    const isWorkerAuth = await verifyWorkerBearer(request, env.WORKER_API_TOKEN);

    if (pathname === "/api/auth/me") {
      if (!adminSession) return json({ ok: false, authenticated: false }, 401);
      return json({ ok: true, authenticated: true, email: adminSession.email, role: adminSession.role });
    }

    // 3. Browser UI Root (requires Admin Session -> redirects to /login)
    if (pathname === "/" && request.method === "GET") {
      if (!adminSession) return Response.redirect(`${url.origin}/login`, 302);
      return new Response(renderStudioDashboardHtml(adminSession.email), {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    // All remaining /api/* routes require EITHER Admin Session OR valid Worker Bearer Token
    if (!adminSession && !isWorkerAuth) {
      return json({ ok: false, error: "Unauthorized — sign in or provide Worker Bearer token." }, 401);
    }

    // 4. Admin-only password update
    if (pathname === "/api/auth/change-password" && request.method === "POST") {
      if (!adminSession) return json({ ok: false, error: "Admin login required" }, 403);
      const body = (await request.json().catch(() => ({}))) as {
        currentPassword?: string;
        newPassword?: string;
      };
      if (!body.currentPassword || !body.newPassword || body.newPassword.length < 10) {
        return json({ ok: false, error: "New password must be at least 10 characters." }, 400);
      }
      const user = await env.DB.prepare(
        "SELECT id, password_hash FROM admin_users WHERE email = ?"
      )
        .bind(adminSession.email)
        .first<{ id: string; password_hash: string }>();
      if (!user || !(await verifyPassword(body.currentPassword, user.password_hash))) {
        return json({ ok: false, error: "Current password is incorrect." }, 401);
      }
      const newHash = await hashPassword(body.newPassword);
      await env.DB.prepare(
        "UPDATE admin_users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?"
      )
        .bind(newHash, user.id)
        .run();
      return json({ ok: true });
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
          JSON.stringify({ mlxReady: Boolean(w.mlxReady), cudaAvailable: Boolean(w.cudaAvailable) })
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
      const [projects, episodes, workers, jobs, media, comp] = await Promise.all([
        env.DB.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all(),
        env.DB.prepare("SELECT * FROM episodes ORDER BY episode_number ASC").all(),
        env.DB.prepare("SELECT * FROM gpu_workers ORDER BY last_seen_at DESC").all(),
        env.DB.prepare("SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 40").all(),
        env.DB.prepare("SELECT * FROM media_assets ORDER BY created_at DESC LIMIT 200").all(),
        env.DB.prepare("SELECT version, updated_at FROM companion_releases WHERE id = 'latest'").first<{
          version: string;
          updated_at: string;
        }>(),
      ]);
      return json({
        ok: true,
        projects: projects.results,
        episodes: episodes.results,
        workers: workers.results,
        jobs: jobs.results,
        media: media.results,
        companionVersion: comp?.version || "1.5.0",
      });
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
      if (!["image", "video", "explainer", "ffmpeg_assemble"].includes(jobType)) {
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

    return json({ ok: false, error: "Not found" }, 404);
  },
} satisfies ExportedHandler<StudioCloudEnv>;
