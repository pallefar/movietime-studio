import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";

export interface WorkflowPreset {
  id: string;
  name: string;
  tagline: string;
  builtin?: boolean;
  useCppMotionGuide: boolean;
  useComfyUiPro: boolean;
  comfyWorkflowId?: string;
  targetEngine: string;
  productionFormat: string;
  defaultDurationSec: number;
  captionStyle: "cinema" | "viral_yellow" | "tolkien_gold" | "bold_box";
  negativePrompt: string;
  cfg: number;
  controlWeight: number;
  previewR2Key?: string;
  previewVideoR2Key?: string;
  motionClass?: string;
  createdAt: string;
}

const BUILTIN_PRESETS: WorkflowPreset[] = [
  {
    id: "preset-epic-cpp-ltx23-v2v",
    name: "Epic Cinema · C++ 3D + LTX-2.3 Union V2V",
    tagline: "Best for Silmarillion & feature movie scenes on MacBook M5 Max or RTX 3090",
    builtin: true,
    useCppMotionGuide: true,
    useComfyUiPro: true,
    comfyWorkflowId: "cpp_v2v_ltx23_union",
    targetEngine: "local_mlx_ltx23",
    productionFormat: "feature_movie_scene",
    defaultDurationSec: 20,
    captionStyle: "tolkien_gold",
    negativePrompt: "wings, blurry, morphing, extra limbs, text, watermark, greybox shapes",
    cfg: 3.5,
    controlWeight: 0.85,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_04.png",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
    createdAt: "2026-12-14T00:00:00.000Z",
  },
  {
    id: "preset-canon-comfy-pulid",
    name: "Canon Character Lock · ComfyUI Pro + Negative CFG",
    tagline: "Strict character face/armor continuity & anatomical exclusions (e.g. wingless dragons)",
    builtin: true,
    useCppMotionGuide: false,
    useComfyUiPro: true,
    comfyWorkflowId: "character_sheet_pulid",
    targetEngine: "rtx3090_ltx",
    productionFormat: "series_episode",
    defaultDurationSec: 30,
    captionStyle: "cinema",
    negativePrompt: "wings, feathered wings, bat wings, deformed hands, duplicate weapons, text",
    cfg: 4.5,
    controlWeight: 0.9,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/glaurung.jpg",
    motionClass: "mt-anim-orbit",
    createdAt: "2026-12-14T00:00:00.000Z",
  },
  {
    id: "preset-viral-short-20s",
    name: "Viral 20s Short / Reel · C++ 3D + CapCut Pop",
    tagline: "6 hard-cut hook shots + 9:16 safe-zone + bold yellow viral captions",
    builtin: true,
    useCppMotionGuide: true,
    useComfyUiPro: false,
    targetEngine: "happywan_higgsfield",
    productionFormat: "viral_short",
    defaultDurationSec: 20,
    captionStyle: "viral_yellow",
    negativePrompt: "black bars, text overlays, blurry, morphing",
    cfg: 3.0,
    controlWeight: 0.8,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_Morgoth_yaS.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-snap",
    createdAt: "2026-12-14T00:00:00.000Z",
  },
  {
    id: "preset-rtx3090-h3-explainer",
    name: "RTX 3090 Cinema Explainer · FLUX + MiniMax-H3",
    tagline: "24GB CUDA plates + MiniMax-H3 native SFX + 8:1 auto-ducked narration",
    builtin: true,
    useCppMotionGuide: true,
    useComfyUiPro: true,
    comfyWorkflowId: "4k_upscale_rife",
    targetEngine: "rtx3090_h3",
    productionFormat: "explainer_sequence",
    defaultDurationSec: 35,
    captionStyle: "cinema",
    negativePrompt: "text, watermarks, low-res, artifacts",
    cfg: 3.5,
    controlWeight: 0.85,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/doc1_galadriel_A.jpg",
    motionClass: "mt-anim-crane",
    createdAt: "2026-12-14T00:00:00.000Z",
  },
];

const PRESETS_FILE = path.join(DATA_ROOT, "workflow_presets.json");
const ACTIVE_PRESET_FILE = path.join(DATA_ROOT, "active_workflow_preset.json");

function loadActivePresetId(): string {
  if (!fs.existsSync(ACTIVE_PRESET_FILE)) return BUILTIN_PRESETS[0].id;
  try {
    const parsed = JSON.parse(fs.readFileSync(ACTIVE_PRESET_FILE, "utf-8")) as { activePresetId?: string };
    return parsed.activePresetId || BUILTIN_PRESETS[0].id;
  } catch {
    return BUILTIN_PRESETS[0].id;
  }
}

function saveActivePresetId(presetId: string): void {
  fs.mkdirSync(path.dirname(ACTIVE_PRESET_FILE), { recursive: true });
  fs.writeFileSync(
    ACTIVE_PRESET_FILE,
    JSON.stringify({ activePresetId: presetId, updatedAt: new Date().toISOString() }, null, 2),
    "utf-8"
  );
}

function loadCustomPresets(): WorkflowPreset[] {
  if (!fs.existsSync(PRESETS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(PRESETS_FILE, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getAllPresetsWithActive() {
  const presets = [...loadCustomPresets(), ...BUILTIN_PRESETS];
  const savedActive = loadActivePresetId();
  const activePreset = presets.find((p) => p.id === savedActive) || presets[0];
  return {
    presets,
    activePresetId: activePreset?.id || BUILTIN_PRESETS[0].id,
    activePreset,
  };
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    ...getAllPresetsWithActive(),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "save" | "delete" | "set_active";
      preset?: WorkflowPreset;
      id?: string;
      presetId?: string;
      setActive?: boolean;
    };
    const custom = loadCustomPresets();
    if (body.action === "set_active" && body.presetId) {
      saveActivePresetId(body.presetId);
      return NextResponse.json({ ok: true, ...getAllPresetsWithActive() });
    }
    if (body.action === "save" && body.preset) {
      const entry: WorkflowPreset = {
        ...body.preset,
        id: body.preset.id || `preset-custom-${Date.now()}`,
        builtin: false,
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...custom.filter((p) => p.id !== entry.id)];
      fs.mkdirSync(path.dirname(PRESETS_FILE), { recursive: true });
      fs.writeFileSync(PRESETS_FILE, JSON.stringify(next, null, 2), "utf-8");
      if (body.setActive !== false) {
        saveActivePresetId(entry.id);
      }
      return NextResponse.json({ ok: true, preset: entry, ...getAllPresetsWithActive() });
    }
    if (body.action === "delete" && body.id) {
      const next = custom.filter((p) => p.id !== body.id);
      fs.writeFileSync(PRESETS_FILE, JSON.stringify(next, null, 2), "utf-8");
      return NextResponse.json({ ok: true, ...getAllPresetsWithActive() });
    }
    return NextResponse.json({ ok: false, error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
