import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { loadActiveProjectLoras } from "@/lib/lora-store";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";
export const maxDuration = 120;

const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");
const COMFY_DIR = path.join(WORKSPACE_ROOT, "local_engines", "comfyui");
const COMFY_URL = (process.env.COMFYUI_URL || "http://127.0.0.1:8188").replace(/\/+$/, "");

export interface ComfyWorkflowPreset {
  id: string;
  name: string;
  category: "video_v2v" | "character" | "shot_fix" | "upscale";
  description: string;
  recommendedHost: "Mac M5 Max (MLX) + RTX 3090" | "Windows RTX 3090 (CUDA)" | "Any";
  defaults: {
    cfg: number;
    steps: number;
    controlWeight: number;
    denoise: number;
    negativePrompt: string;
  };
  nodesSummary: string[];
  workflowJson: Record<string, unknown>;
}

const PRO_WORKFLOWS: ComfyWorkflowPreset[] = [
  {
    id: "cpp_v2v_ltx23_union",
    name: "C++ 3D Video-to-Video (LTX-2.3 IC-LoRA Union Control)",
    category: "video_v2v",
    description:
      "Takes your C++ 3D Motion Guide MP4 (Canny/Depth) + character reference sheets to render motion-locked AI cinema.",
    recommendedHost: "Mac M5 Max (MLX) + RTX 3090",
    defaults: {
      cfg: 3.5,
      steps: 20,
      controlWeight: 0.85,
      denoise: 0.92,
      negativePrompt: "wings, blurry, morphing, extra limbs, text, watermark, greybox shapes, flat shading",
    },
    nodesSummary: [
      "LoadVideo (C++ Motion Guide MP4)",
      "CannyEdge / DepthAnything Preprocessor",
      "LoadImage (Character & Location Sheets)",
      "LTX-2.3 Checkpoint + Union-Control IC-LoRA",
      "KSampler (Euler Ancestral / CFG)",
      "VHS_VideoCombine (1080p 24fps H.264)",
    ],
    workflowJson: {
      "1": { class_type: "VHS_LoadVideo", inputs: { video: "{{CONTROL_VIDEO}}", force_rate: 24 } },
      "2": { class_type: "CannyEdgePreprocessor", inputs: { image: ["1", 0], low_threshold: 80, high_threshold: 200 } },
      "3": { class_type: "CLIPTextEncode", inputs: { text: "{{PROMPT}}" } },
      "4": { class_type: "CLIPTextEncode", inputs: { text: "{{NEGATIVE_PROMPT}}" } },
      "5": {
        class_type: "LTXICLoRAGuide",
        inputs: {
          lora_name: "ltx-2.3-22b-ic-lora-union-control-ref0.5.safetensors",
          strength: "{{CONTROL_WEIGHT}}",
          control_video: ["2", 0],
        },
      },
      "6": {
        class_type: "KSampler",
        inputs: {
          seed: "{{SEED}}",
          steps: "{{STEPS}}",
          cfg: "{{CFG}}",
          denoise: "{{DENOISE}}",
          positive: ["3", 0],
          negative: ["4", 0],
        },
      },
    },
  },
  {
    id: "character_sheet_pulid",
    name: "Character Continuity Sheet (FLUX + PuLID + Negative Prompt)",
    category: "character",
    description:
      "Locks character identity & strict canon anatomy (e.g. strictly wingless Glaurung, consistent Túrin face/armor) with real CFG negative prompts.",
    recommendedHost: "Windows RTX 3090 (CUDA)",
    defaults: {
      cfg: 4.5,
      steps: 28,
      controlWeight: 0.9,
      denoise: 1.0,
      negativePrompt: "wings, feathered wings, bat wings, deformed hands, duplicate weapons, text, watermark",
    },
    nodesSummary: [
      "UNETLoader (FLUX.1-dev FP8)",
      "PuLID / IPAdapter FaceID Lock",
      "CLIPTextEncode (Positive + Negative CFG)",
      "KSampler (28 steps)",
      "SaveImage (1024x576 Continuity Sheet)",
    ],
    workflowJson: {
      "1": { class_type: "CLIPTextEncode", inputs: { text: "{{PROMPT}}" } },
      "2": { class_type: "CLIPTextEncode", inputs: { text: "{{NEGATIVE_PROMPT}}" } },
      "3": {
        class_type: "KSampler",
        inputs: { seed: "{{SEED}}", steps: "{{STEPS}}", cfg: "{{CFG}}", denoise: "{{DENOISE}}" },
      },
    },
  },
  {
    id: "first_last_frame_fix",
    name: "Single-Shot First/Last Frame Reveal Fix (WHITEOUT Method)",
    category: "shot_fix",
    description:
      "Fixes one weak reveal shot without regenerating the entire film by locking both the opening frame and closing reveal frame.",
    recommendedHost: "Mac M5 Max (MLX) + RTX 3090",
    defaults: {
      cfg: 3.0,
      steps: 24,
      controlWeight: 0.95,
      denoise: 0.85,
      negativePrompt: "cut, jump cut, flicker, morphing foreground, text, watermark",
    },
    nodesSummary: [
      "LoadImage (Opening Frame)",
      "LoadImage (Closing Reveal Frame)",
      "LTX / Wan First-Last Frame Conditioning",
      "KSampler + Temporal Consistency",
      "VHS_VideoCombine (24fps MP4)",
    ],
    workflowJson: {
      "1": { class_type: "LoadImage", inputs: { image: "{{START_FRAME}}" } },
      "2": { class_type: "LoadImage", inputs: { image: "{{END_FRAME}}" } },
      "3": {
        class_type: "KSampler",
        inputs: { seed: "{{SEED}}", steps: "{{STEPS}}", cfg: "{{CFG}}", denoise: "{{DENOISE}}" },
      },
    },
  },
  {
    id: "4k_upscale_rife",
    name: "4K Cinema Upscale + RIFE Smooth Motion Master",
    category: "upscale",
    description:
      "Upscales an approved 20s or full-episode cut cleanly to 4K with RealESRGAN + optional RIFE motion smoothing without changing the performance.",
    recommendedHost: "Any",
    defaults: {
      cfg: 1.0,
      steps: 1,
      controlWeight: 1.0,
      denoise: 0.2,
      negativePrompt: "oversharpened, plastic skin, halos",
    },
    nodesSummary: [
      "VHS_LoadVideo (Approved Master MP4)",
      "UpscaleModelLoader (4x-UltraSharp / RealESRGAN)",
      "RIFE VFI (Optional 24->48fps)",
      "VHS_VideoCombine (4K ProRes / H.264)",
    ],
    workflowJson: {
      "1": { class_type: "VHS_LoadVideo", inputs: { video: "{{CONTROL_VIDEO}}" } },
      "2": { class_type: "ImageUpscaleWithModel", inputs: { model: "4x-UltraSharp.pth", image: ["1", 0] } },
    },
  },
];

async function checkComfyStatus() {
  const installed = fs.existsSync(path.join(COMFY_DIR, "main.py"));
  let running = false;
  let systemStats: unknown = null;
  try {
    const res = await fetch(`${COMFY_URL}/system_stats`, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      running = true;
      systemStats = await res.json();
    }
  } catch {
    running = false;
  }
  return { installed, running, comfyUrl: COMFY_URL, comfyDir: COMFY_DIR, systemStats };
}

function loadAbTests(projectId: string) {
  const p = path.join(DATA_ROOT, "projects", projectId, "ab_tests.json");
  if (!fs.existsSync(p)) return [];
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch {
    return [];
  }
}

function scanProjectAssets(projectId: string) {
  const controlVideos: Array<{ label: string; relPath: string }> = [];
  const characterRefs: Array<{ label: string; relPath: string }> = [];
  if (!projectId) return { controlVideos, characterRefs };

  const mgDir = path.join(DATA_ROOT, "projects", projectId, "motion_guides");
  if (fs.existsSync(mgDir)) {
    const walkVids = (dir: string, depth: number) => {
      if (depth > 2) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name.startsWith(".") || e.name.startsWith("_")) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walkVids(full, depth + 1);
        else if (e.isFile() && /\.(mp4|mov|webm)$/i.test(e.name) && fs.statSync(full).size > 20_000) {
          const relPath = path.relative(DATA_ROOT, full).split(path.sep).join("/");
          controlVideos.push({ label: `${path.basename(dir)}/${e.name}`, relPath });
        }
      }
    };
    walkVids(mgDir, 0);
    controlVideos.sort((a, b) => {
      const aDepth = /depth|guide|wire/i.test(a.relPath) ? 0 : 1;
      const bDepth = /depth|guide|wire/i.test(b.relPath) ? 0 : 1;
      return aDepth - bDepth || a.label.localeCompare(b.label);
    });
  }

  for (const sub of ["characters", "continuity"]) {
    const subDir = path.join(DATA_ROOT, "projects", projectId, sub);
    if (!fs.existsSync(subDir)) continue;
    const walkImgs = (dir: string, depth: number) => {
      if (depth > 2) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name.startsWith(".")) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walkImgs(full, depth + 1);
        else if (e.isFile() && /\.(png|jpe?g|webp)$/i.test(e.name)) {
          const relPath = path.relative(DATA_ROOT, full).split(path.sep).join("/");
          characterRefs.push({ label: `${path.basename(dir)}/${e.name}`, relPath });
        }
      }
    };
    walkImgs(subDir, 0);
  }

  return {
    controlVideos: controlVideos.slice(0, 40),
    characterRefs: characterRefs.slice(0, 40),
  };
}

function readActivePresetSummary() {
  const activeFile = path.join(DATA_ROOT, "active_workflow_preset.json");
  const customFile = path.join(DATA_ROOT, "workflow_presets.json");
  let activeId = "preset-epic-cpp-ltx23-v2v";
  try {
    if (fs.existsSync(activeFile)) {
      const p = JSON.parse(fs.readFileSync(activeFile, "utf-8")) as { activePresetId?: string };
      if (p.activePresetId) activeId = p.activePresetId;
    }
    if (fs.existsSync(customFile)) {
      const list = JSON.parse(fs.readFileSync(customFile, "utf-8")) as Array<Record<string, unknown>>;
      const found = Array.isArray(list) ? list.find((x) => x.id === activeId) : undefined;
      if (found) return found;
    }
  } catch {
    // ignore
  }
  return {
    id: activeId,
    name: activeId,
    negativePrompt: "wings, blurry, morphing, extra limbs, text, watermark, greybox shapes",
    cfg: 3.5,
    controlWeight: 0.85,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId") || "";
  const status = await checkComfyStatus();
  const assets = scanProjectAssets(projectId);
  const activeLoras = projectId ? loadActiveProjectLoras(projectId).filter((l) => l.enabled) : [];
  return NextResponse.json({
    ok: true,
    status,
    workflows: PRO_WORKFLOWS,
    controlVideos: assets.controlVideos,
    characterRefs: assets.characterRefs,
    activePreset: readActivePresetSummary(),
    activeLoras,
    abTests: projectId ? loadAbTests(projectId) : [],
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "start" | "queue_workflow" | "save_ab_test";
      projectId?: string;
      workflowId?: string;
      params?: {
        prompt?: string;
        negativePrompt?: string;
        cfg?: number;
        steps?: number;
        controlWeight?: number;
        denoise?: number;
        seed?: number;
        controlVideo?: string;
        characterRef?: string;
      };
      abEntry?: {
        id: string;
        shotLabel: string;
        variantA: { label: string; engine: string; notes: string; score: number };
        variantB: { label: string; engine: string; notes: string; score: number };
        winner: "A" | "B" | "pending";
        createdAt: string;
      };
    };

    if (body.action === "start") {
      if (!fs.existsSync(path.join(COMFY_DIR, "main.py"))) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "ComfyUI is not installed in local_engines/comfyui yet. Run `git clone https://github.com/comfyanonymous/ComfyUI local_engines/comfyui` (or scripts/setup_windows_comfyui.bat on Windows).",
          },
          { status: 400 }
        );
      }
      const py =
        fs.existsSync(path.join(COMFY_DIR, ".venv", "bin", "python"))
          ? path.join(COMFY_DIR, ".venv", "bin", "python")
          : "python3";
      const child = spawn(py, ["main.py", "--listen", "127.0.0.1", "--port", "8188", "--enable-cors-header", "*"], {
        cwd: COMFY_DIR,
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return NextResponse.json({ ok: true, message: "Starting ComfyUI server on http://127.0.0.1:8188..." });
    }

    if (body.action === "queue_workflow") {
      const wf = PRO_WORKFLOWS.find((w) => w.id === body.workflowId) || PRO_WORKFLOWS[0];
      const p = body.params || {};
      const filledStr = JSON.stringify(wf.workflowJson)
        .replaceAll("{{PROMPT}}", (p.prompt || "").replace(/"/g, '\\"'))
        .replaceAll("{{NEGATIVE_PROMPT}}", (p.negativePrompt || wf.defaults.negativePrompt).replace(/"/g, '\\"'))
        .replaceAll('"{{CFG}}"', String(p.cfg ?? wf.defaults.cfg))
        .replaceAll('"{{STEPS}}"', String(p.steps ?? wf.defaults.steps))
        .replaceAll('"{{CONTROL_WEIGHT}}"', String(p.controlWeight ?? wf.defaults.controlWeight))
        .replaceAll('"{{DENOISE}}"', String(p.denoise ?? wf.defaults.denoise))
        .replaceAll('"{{SEED}}"', String(p.seed ?? 42))
        .replaceAll("{{CONTROL_VIDEO}}", (p.controlVideo || "").replace(/"/g, '\\"'))
        .replaceAll("{{START_FRAME}}", (p.characterRef || "").replace(/"/g, '\\"'))
        .replaceAll("{{END_FRAME}}", (p.characterRef || "").replace(/"/g, '\\"'));
      const promptGraph = JSON.parse(filledStr) as Record<string, Record<string, unknown>>;

      const activeLoras = body.projectId ? loadActiveProjectLoras(body.projectId).filter((l) => l.enabled) : [];
      if (activeLoras.length) {
        let prevRef: [string, number] | string = ["MODEL_BASE", 0];
        let prevClipRef: [string, number] | string = ["CLIP_BASE", 1];
        activeLoras.forEach((lora, idx) => {
          const nodeId = String(90 + idx);
          promptGraph[nodeId] = {
            class_type: "LoraLoader",
            inputs: {
              lora_name: lora.filename,
              strength_model: lora.weight,
              strength_clip: lora.clipWeight ?? lora.weight,
              model: prevRef,
              clip: prevClipRef,
            },
          };
          prevRef = [nodeId, 0];
          prevClipRef = [nodeId, 1];
        });
      }

      const st = await checkComfyStatus();
      if (!st.running) {
        return NextResponse.json({
          ok: true,
          queuedToComfy: false,
          promptGraph,
          message:
            "ComfyUI server (:8188) is not running yet—compiled workflow JSON is ready to import or start ComfyUI and run.",
        });
      }

      const res = await fetch(`${COMFY_URL}/prompt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptGraph }),
      });
      const data = await res.json();
      return NextResponse.json({ ok: res.ok, queuedToComfy: res.ok, comfyResponse: data, promptGraph });
    }

    if (body.action === "save_ab_test" && body.projectId && body.abEntry) {
      const list = loadAbTests(body.projectId);
      const next = [body.abEntry, ...list.filter((x: { id: string }) => x.id !== body.abEntry?.id)].slice(0, 30);
      const p = path.join(DATA_ROOT, "projects", body.projectId, "ab_tests.json");
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, JSON.stringify(next, null, 2), "utf-8");
      return NextResponse.json({ ok: true, abTests: next });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
