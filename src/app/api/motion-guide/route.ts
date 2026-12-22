import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  CPP_PROMPT_TEMPLATES,
  compileMotionGuidedPrompt,
  type CppMotionGuideProject,
} from "@/lib/cpp-motion-guide";
import {
  checkCppToolchain,
  listCppFilms,
  loadCppFilm,
  renderCppFilm,
  renderSingleCppShot,
  saveCppFilm,
  stitchCppScenesToVideoEditor,
  syncCppFilmToVideoEditor,
} from "@/lib/cpp-motion-guide-server";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const [toolchain, films] = await Promise.all([
      checkCppToolchain(),
      Promise.resolve(listCppFilms()),
    ]);
    const activeFilm = slug ? loadCppFilm(slug) : films[0] || null;
    return NextResponse.json({
      ok: true,
      toolchain,
      films,
      activeFilm,
      templates: CPP_PROMPT_TEMPLATES,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action:
        | "save"
        | "render"
        | "render_shot"
        | "sync_to_editor"
        | "stitch_sequence"
        | "queue_final_generation";
      projectId: string;
      slug?: string;
      slugs?: string[];
      sequenceTitle?: string;
      project?: CppMotionGuideProject;
      includeWireframe?: boolean;
      includePerShot?: boolean;
      shotNumber?: number;
    };

    const { action, projectId } = body;
    if (!projectId) {
      return NextResponse.json({ ok: false, error: "projectId is required" }, { status: 400 });
    }

    if (action === "save") {
      if (!body.project) {
        return NextResponse.json({ ok: false, error: "project payload is required" }, { status: 400 });
      }
      const saved = saveCppFilm(body.project);
      return NextResponse.json({ ok: true, project: saved, films: listCppFilms() });
    }

    if (action === "render") {
      if (body.project) saveCppFilm(body.project);
      const slug = body.slug || body.project?.slug;
      if (!slug) {
        return NextResponse.json({ ok: false, error: "slug is required" }, { status: 400 });
      }
      const result = await renderCppFilm(projectId, slug, {
        includeWireframe: Boolean(body.includeWireframe),
        includePerShot: body.includePerShot !== false,
      });
      return NextResponse.json({
        ok: true,
        project: result.project,
        log: result.log,
        films: listCppFilms(),
      });
    }

    if (action === "render_shot") {
      if (body.project) saveCppFilm(body.project);
      const slug = body.slug || body.project?.slug;
      const shotNumber = Number(body.shotNumber || 1);
      if (!slug) {
        return NextResponse.json({ ok: false, error: "slug is required" }, { status: 400 });
      }
      const result = await renderSingleCppShot(projectId, slug, shotNumber);
      return NextResponse.json({
        ok: true,
        project: result.project,
        videoPath: result.videoPath,
        log: result.log,
      });
    }

    if (action === "sync_to_editor") {
      if (body.project) saveCppFilm(body.project);
      const slug = body.slug || body.project?.slug;
      if (!slug) {
        return NextResponse.json({ ok: false, error: "slug is required" }, { status: 400 });
      }
      const result = await syncCppFilmToVideoEditor(projectId, slug);
      return NextResponse.json({
        ok: true,
        project: result.project,
        episodeId: result.episodeId,
        bundle: result.bundle,
      });
    }

    if (action === "stitch_sequence") {
      const slugs = body.slugs || [];
      if (!slugs.length) {
        return NextResponse.json({ ok: false, error: "slugs array is required" }, { status: 400 });
      }
      const result = await stitchCppScenesToVideoEditor(
        projectId,
        slugs,
        body.sequenceTitle || "Full C++ Motion Guide Sequence"
      );
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "queue_final_generation") {
      const slug = body.slug || body.project?.slug;
      if (!slug) {
        return NextResponse.json({ ok: false, error: "slug is required" }, { status: 400 });
      }
      const film = body.project ? saveCppFilm(body.project) : loadCppFilm(slug);
      if (!film) {
        return NextResponse.json({ ok: false, error: `Film '${slug}' not found` }, { status: 404 });
      }
      const compiledPrompt = compileMotionGuidedPrompt(film);
      const manifestDir = path.join(DATA_ROOT, "projects", projectId, "motion_guides", film.slug);
      fs.mkdirSync(manifestDir, { recursive: true });
      const manifestPath = path.join(manifestDir, "generation_package.json");
      const pkg = {
        approvedAt: new Date().toISOString(),
        projectId,
        slug: film.slug,
        title: film.title,
        targetEngine: film.targetEngine,
        fps: film.fps,
        durationSec: film.lastRender?.durationSec || film.targetDurationSec,
        motionGuideVideo: film.lastRender?.fullVideoPath || null,
        wireframeVideo: film.lastRender?.wireVideoPath || null,
        references: film.references,
        shots: film.shots,
        compiledPrompt,
      };
      fs.writeFileSync(manifestPath, JSON.stringify(pkg, null, 2), "utf-8");

      // If Cloud Studio token is configured and target is local_mlx_ltx23 / rtx3090_*, optionally enqueue shots
      let cloudJobsEnqueued = 0;
      const cloudUrl = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
      const token = (process.env.WORKER_API_TOKEN || "").trim();
      if (
        token &&
        (film.targetEngine === "local_mlx_ltx23" ||
          film.targetEngine === "rtx3090_ltx" ||
          film.targetEngine === "rtx3090_h3")
      ) {
        const targetBackend =
          film.targetEngine === "local_mlx_ltx23" ? "apple_mlx_mps" : "nvidia_cuda";
        const imageModel =
          film.targetEngine === "local_mlx_ltx23"
            ? "Tongyi-MAI/Z-Image-Turbo"
            : "black-forest-labs/FLUX.1-dev";
        for (const sh of film.shots) {
          try {
            const res = await fetch(`${cloudUrl}/api/jobs`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                projectId,
                episodeId: film.linkedEpisodeId || `cpp-guide-${film.slug}`,
                jobType: "image",
                targetBackend,
                priority: 28,
                label: `C++ Motion Guide · ${film.title} · Sh${sh.shotNumber} ${sh.name}`,
                prompt: `${sh.action}, ${sh.lensMm}mm lens, ${film.visualStyle}`,
                params: { width: 1024, height: 576, steps: 8, modelOverride: imageModel },
              }),
            });
            if (res.ok) cloudJobsEnqueued++;
          } catch {
            // keep local package valid even if cloud is offline
          }
        }
      }

      return NextResponse.json({
        ok: true,
        manifestPath: path.posix.join(
          "projects",
          projectId,
          "motion_guides",
          film.slug,
          "generation_package.json"
        ),
        compiledPrompt,
        cloudJobsEnqueued,
      });
    }

    return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
