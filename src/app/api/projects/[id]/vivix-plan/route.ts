import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  getSettings,
  listCharacters,
  listEpisodes,
  listLocations,
  listScenes,
  listShots,
} from "@/lib/db";
import { resolveMediaPath } from "@/lib/paths";
import {
  estimateVivixShotCost,
  fetchVivixStatus,
  type VivixCostEstimate,
} from "@/lib/providers/vivix-provider";
import type { VivixConditioningMode, VivixModelId } from "@/lib/types";

interface PlannedShotRow {
  shotId: string;
  sceneNumber: number;
  shotNumber: number;
  shotType: string;
  durationSec: number;
  keyframesReady: number;
  refPlatesReady: number;
  flow: VivixCostEstimate["mode"];
  segments: number[];
  ledger: "W" | "A";
  credits: number;
  usd: number;
}

function collectLocalCharPlates(projectId: string): Array<{ file: string; stem: string }> {
  const root = path.join(process.cwd(), "data", "projects", projectId, "characters");
  const out: Array<{ file: string; stem: string }> = [];
  if (!fs.existsSync(root)) return out;
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(png|jpe?g|webp)$/i.test(ent.name)) {
        out.push({ file: full, stem: ent.name.toLowerCase().replace(/[^a-z0-9]+/g, " ") });
      }
    }
  };
  walk(root);
  return out;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const url = new URL(req.url);

    // Return live pilot runner log if requested
    if (url.searchParams.get("runLog") === "1") {
      const logPath = path.join(
        process.cwd(),
        "data",
        "projects",
        projectId,
        "_vivix_pilot_run.log"
      );
      const log = fs.existsSync(logPath)
        ? fs.readFileSync(logPath, "utf-8").slice(-8000)
        : "";
      return NextResponse.json({ ok: true, log });
    }

    const settings = await getSettings();
    const episodes = await listEpisodes(projectId);
    const episodeId = url.searchParams.get("episodeId") || episodes[0]?.id || "";
    const episode = episodes.find((e) => e.id === episodeId) || episodes[0];
    if (!episode) {
      return NextResponse.json({ error: "No episode found" }, { status: 404 });
    }

    const model = (url.searchParams.get("model") ||
      settings.vivix?.videoModel ||
      "vivix-w1.2") as VivixModelId;
    const resolution = (url.searchParams.get("resolution") ||
      settings.vivix?.resolution ||
      "1080p") as "720p" | "1080p" | "1440p";
    const modeParam = (url.searchParams.get("mode") ||
      settings.vivix?.conditioningMode ||
      "auto") as VivixConditioningMode;
    const aspect = url.searchParams.get("aspect") === "9:16" ? "9:16" : "16:9";
    const useA1 = url.searchParams.get("useA1") !== "0";

    const [scenes, shots, characters, locations] = await Promise.all([
      listScenes(projectId, episode.id),
      listShots(projectId, episode.id),
      listCharacters(projectId),
      listLocations(projectId),
    ]);

    const scMap = new Map(scenes.map((s) => [s.id, s]));
    const chMap = new Map(characters.map((c) => [c.id, c]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const localCharPlates = collectLocalCharPlates(projectId);

    const rows: PlannedShotRow[] = [];
    const flowCounts: Record<string, number> = {};
    let totalWCredits = 0;
    let totalACredits = 0;
    let totalWUsd = 0;
    let totalAUsd = 0;
    let totalVivixClips = 0;
    let totalLtxBeats = 0;
    let totalDurSec = 0;

    for (const sh of shots) {
      const sc = scMap.get(sh.sceneId);
      if (!sc || /CHAPTER CUT-OVER/i.test(sc.heading || "")) continue;

      const kfsReady = (sh.keyframes || []).filter((k) => {
        if (!k.imagePath) return false;
        const abs = resolveMediaPath(k.imagePath);
        return fs.existsSync(abs);
      }).length;

      const refSet = new Set<string>();
      for (const cid of sh.characterIds || []) {
        const c = chMap.get(cid);
        const rel =
          c?.referenceImages?.front ||
          c?.referenceImages?.threeQuarter ||
          c?.referenceImages?.fullBody;
        if (rel) {
          const abs = resolveMediaPath(rel);
          if (fs.existsSync(abs)) refSet.add(abs);
        }
        if (c?.name) {
          const tok = c.name
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .split(/[^a-z0-9]+/)[0];
          if (tok && tok.length >= 4) {
            const hit = localCharPlates.find((lp) => lp.stem.includes(tok));
            if (hit) refSet.add(hit.file);
          }
        }
      }
      if (refSet.size < 3 && localCharPlates.length > 0) {
        const hay = `${sh.actionPrompt || ""} ${(sh.dialogue || [])
          .map((d) => d.text)
          .join(" ")}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        for (const lp of localCharPlates) {
          const tok = lp.stem.trim().split(" ")[0];
          if (tok && tok.length >= 4 && hay.includes(tok)) {
            refSet.add(lp.file);
            if (refSet.size >= 4) break;
          }
        }
      }
      const loc = sc.locationId ? locMap.get(sc.locationId) : undefined;
      if (loc?.referenceImage) {
        const abs = resolveMediaPath(loc.referenceImage);
        if (fs.existsSync(abs)) refSet.add(abs);
      }

      const hasCharSpeech = (sh.dialogue || []).some(
        (d) => d.characterName && d.characterName !== "Narrator" && d.audioPath
      );
      const isCloseOrMed = /close|medium|over-the-shoulder/i.test(sh.shotType || "");
      const dur = Math.max(5, Number(sh.durationSec || 8));

      let flow: VivixCostEstimate["mode"];
      if (modeParam === "auto") {
        if (useA1 && hasCharSpeech && isCloseOrMed && (kfsReady > 0 || refSet.size > 0)) {
          flow = "avatar_a1";
        } else if (kfsReady >= 2) {
          flow = "first_last_frame";
        } else if (kfsReady === 1) {
          flow = "first_frame";
        } else if (refSet.size > 0) {
          flow = "multimodal_refs";
        } else {
          flow = "text_only";
        }
      } else {
        flow = modeParam;
      }

      const est = estimateVivixShotCost({
        model,
        resolution,
        durationSec: dur,
        mode: flow,
        refImageCount: refSet.size,
      });

      flowCounts[flow] = (flowCounts[flow] || 0) + 1;
      if (est.ledger === "W") {
        totalWCredits += est.totalCredits;
        totalWUsd += est.totalUsd;
      } else {
        totalACredits += est.totalCredits;
        totalAUsd += est.totalUsd;
      }
      totalVivixClips += est.segments.length;
      totalLtxBeats += dur <= 5.2 ? 1 : Math.max(2, Math.ceil(dur / 4.7));
      totalDurSec += dur;

      rows.push({
        shotId: sh.id,
        sceneNumber: sc.sceneNumber,
        shotNumber: sh.shotNumber,
        shotType: sh.shotType,
        durationSec: Number(dur.toFixed(1)),
        keyframesReady: kfsReady,
        refPlatesReady: refSet.size,
        flow,
        segments: est.segments,
        ledger: est.ledger,
        credits: est.totalCredits,
        usd: est.totalUsd,
      });
    }

    const vivixKey =
      settings.vivix?.apiKey?.trim() || process.env.VIVIX_API_KEY?.trim() || "";
    let balance = null;
    if (vivixKey) {
      try {
        const st = await fetchVivixStatus(
          vivixKey,
          settings.vivix?.baseUrl || "https://api.vivix.ai"
        );
        balance = st.balance;
      } catch {
        // non-fatal
      }
    }

    return NextResponse.json({
      ok: true,
      episode: {
        id: episode.id,
        episodeNumber: episode.episodeNumber,
        title: episode.title,
      },
      config: { model, resolution, aspect, mode: modeParam, useA1 },
      balance,
      summary: {
        shotCount: rows.length,
        totalDurationMin: Number((totalDurSec / 60).toFixed(1)),
        vivixClipCount: totalVivixClips,
        ltxBeatEquivalent: totalLtxBeats,
        cutReductionFactor: Number(
          (totalLtxBeats / Math.max(1, totalVivixClips)).toFixed(2)
        ),
        flowCounts,
        estWCredits: Number(totalWCredits.toFixed(1)),
        estWUsd: Number(totalWUsd.toFixed(2)),
        estACredits: Number(totalACredits.toFixed(1)),
        estAUsd: Number(totalAUsd.toFixed(2)),
      },
      shots: rows,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to plan Vivix flow" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const body = (await req.json()) as {
      episodeNumber: number;
      shotsSpec?: string;
      model?: string;
      resolution?: string;
      aspect?: string;
      mode?: string;
      peMode?: string;
      audioMode?: string;
      maxCredits?: number;
      dryRun?: boolean;
    };

    const settings = await getSettings();
    const apiKey =
      settings.vivix?.apiKey?.trim() || process.env.VIVIX_API_KEY?.trim() || "";
    if (!apiKey) {
      return NextResponse.json(
        { error: "Vivix API key not configured." },
        { status: 400 }
      );
    }

    const logPath = path.join(
      process.cwd(),
      "data",
      "projects",
      projectId,
      "_vivix_pilot_run.log"
    );
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.writeFileSync(
      logPath,
      `[${new Date().toISOString()}] Launching Vivix Flow Runner (Episode ${body.episodeNumber}, shots=${
        body.shotsSpec || "all"
      }, model=${body.model || "vivix-w1.2"} @ ${body.resolution || "1080p"})...\n`,
      "utf-8"
    );

    const scriptPath = path.join(process.cwd(), "scripts", "vivix_batch_episode.mjs");
    const args = [
      scriptPath,
      "--episode",
      String(body.episodeNumber || 7),
      "--model",
      body.model || settings.vivix?.videoModel || "vivix-w1.2",
      "--res",
      body.resolution || settings.vivix?.resolution || "1080p",
      "--aspect",
      body.aspect || "16:9",
      "--mode",
      body.mode || settings.vivix?.conditioningMode || "auto",
      "--pe",
      body.peMode || settings.vivix?.peMode || "enhanced",
      "--audio-mode",
      body.audioMode || "replace",
      "--max-credits",
      String(body.maxCredits || settings.vivix?.maxCreditsPerRun || 5000),
    ];
    if (body.shotsSpec?.trim()) {
      args.push("--shots", body.shotsSpec.trim());
    }
    if (body.dryRun) {
      args.push("--dry-run");
    }

    const logFd = fs.openSync(logPath, "a");
    const child = spawn("node", args, {
      cwd: process.cwd(),
      env: { ...process.env, VIVIX_API_KEY: apiKey },
      detached: true,
      stdio: ["ignore", logFd, logFd],
    });
    child.unref();

    return NextResponse.json({
      ok: true,
      pid: child.pid,
      logPath,
      command: `node scripts/vivix_batch_episode.mjs ${args.slice(1).join(" ")}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start Vivix run" },
      { status: 500 }
    );
  }
}
