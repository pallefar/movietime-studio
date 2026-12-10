import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSettings } from "@/lib/db";

export async function GET() {
  const settings = await getSettings();
  const local = settings.localMedia || {
    mfluxBin: "/Users/te451223/.local/bin/mflux-generate",
    mfluxModel: "z-image-turbo",
    mfluxQuantize: 4 as const,
    ltxBin:
      "/Users/te451223/Downloads/movie time/local_engines/ltx-2-mlx/.venv/bin/ltx-2-mlx",
    ltxModelRepo: "dgrauet/ltx-2.3-mlx-q4",
    h3Bin: "/Users/te451223/Downloads/movie time/local_engines/h3c/h3",
    h3ModelDir: "/Users/te451223/Downloads/movie time/local_engines/MiniMax-H3",
  };

  const mfluxReady = Boolean(local.mfluxBin && fs.existsSync(local.mfluxBin));
  const ltxBinPath =
    local.ltxBin ||
    "/Users/te451223/Downloads/movie time/local_engines/mlx-video-venv/bin/mlx_video.ltx_2.generate";
  const ltxModelRepo = local.ltxModelRepo || "gajesh/LTX-2.3-mlx-q4";
  const ltxBinReady = Boolean(ltxBinPath && fs.existsSync(ltxBinPath));
  const hfRepoFolder = `models--${ltxModelRepo.replace(/\//g, "--")}`;
  const hfCacheDir = path.join(
    os.homedir(),
    ".cache",
    "huggingface",
    "hub",
    hfRepoFolder
  );
  const ltxWeightsReady = fs.existsSync(hfCacheDir);

  const h3BinReady = Boolean(local.h3Bin && fs.existsSync(local.h3Bin));
  let h3WeightsReady = false;
  if (local.h3ModelDir && fs.existsSync(local.h3ModelDir)) {
    try {
      const files = fs.readdirSync(local.h3ModelDir);
      h3WeightsReady = files.some(
        (f) => f.endsWith(".safetensors") || f.endsWith(".json")
      );
    } catch {
      h3WeightsReady = false;
    }
  }

  return NextResponse.json({
    ok: true,
    mfluxReady,
    mfluxModel: local.mfluxModel,
    mfluxQuantize: local.mfluxQuantize,
    ltxBinReady,
    ltxWeightsReady,
    ltxModelRepo,
    h3BinReady,
    h3WeightsReady,
    h3ModelDir: local.h3ModelDir,
    minimaxKeyReady: Boolean(
      settings.minimax?.apiKey?.trim() || process.env.MINIMAX_API_KEY?.trim()
    ),
    minimaxResolution: settings.minimax?.resolution || "768P",
    imageProvider: settings.capabilityMap.image.provider,
    videoProvider: settings.capabilityMap.video.provider,
  });
}
