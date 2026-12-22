#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = '/Users/karstenhome/Downloads/movie time';
const CLOUD_DIR = path.join(ROOT, 'studio-cloud');
const WRANGLER = path.join(CLOUD_DIR, 'node_modules/.bin/wrangler');
const CLOUD_BASE = process.env.CLOUD_STUDIO_URL || 'https://studio.chroniclesofarda.com';
const SECRETS_PATH = path.join(ROOT, 'companion-gpu-worker/companion_secrets.json');
const PROJECT_GUIDES = path.join(ROOT, 'data/projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides');

const ASSETS = [
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4'),
    r2Key: 'showdowns/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung-60s/turin-glaurung-60s-rtx3090-master.mp4'),
    r2Key: 'showdowns/turin-glaurung-60s/turin-glaurung-60s-rtx3090-master.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung-60s/turin-glaurung-60s-guide.mp4'),
    r2Key: 'showdowns/turin-glaurung-60s/turin-glaurung-60s-guide.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung-60s/turin-glaurung-60s-depth.mp4'),
    r2Key: 'showdowns/turin-glaurung-60s/turin-glaurung-60s-depth.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung-60s/final_60s_qa.jpg'),
    r2Key: 'showdowns/turin-glaurung-60s/final_60s_qa.jpg',
    contentType: 'image/jpeg',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung/turin-glaurung-final-ai-20s.mp4'),
    r2Key: 'showdowns/turin-glaurung/turin-glaurung-final-ai-20s.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung/turin-glaurung-guide-v2.mp4'),
    r2Key: 'showdowns/turin-glaurung/turin-glaurung-guide-v2.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung/turin-glaurung-depth.mp4'),
    r2Key: 'showdowns/turin-glaurung/turin-glaurung-depth.mp4',
    contentType: 'video/mp4',
  },
  {
    localPath: path.join(PROJECT_GUIDES, 'turin-glaurung/final_ai_6f_qa.jpg'),
    r2Key: 'showdowns/turin-glaurung/final_ai_6f_qa.jpg',
    contentType: 'image/jpeg',
  },
];

function uploadToR2(asset) {
  if (!fs.existsSync(asset.localPath)) {
    throw new Error(`Missing local asset: ${asset.localPath}`);
  }
  const sizeMb = (fs.statSync(asset.localPath).size / (1024 * 1024)).toFixed(2);
  console.log(`Uploading ${path.basename(asset.localPath)} (${sizeMb} MB) -> r2://movietime-studio-media/${asset.r2Key}`);
  execFileSync(
    WRANGLER,
    [
      'r2',
      'object',
      'put',
      `movietime-studio-media/${asset.r2Key}`,
      '--file',
      asset.localPath,
      '--content-type',
      asset.contentType,
      '--remote',
    ],
    { cwd: CLOUD_DIR, stdio: 'inherit' },
  );
}

function loadWorkerToken() {
  const raw = JSON.parse(fs.readFileSync(SECRETS_PATH, 'utf8'));
  const tok = String(raw.worker_token || '').trim();
  if (!tok) throw new Error('worker_token missing in companion_secrets.json');
  return tok;
}

async function upsertShowdown(token, payload) {
  const res = await fetch(`${CLOUD_BASE}/api/showdowns`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`POST /api/showdowns failed for ${payload.id}: ${res.status} ${text}`);
  }
  console.log(`Upserted ${payload.id} -> ${res.status} ${text}`);
}

async function main() {
  for (const a of ASSETS) {
    uploadToR2(a);
  }
  const token = loadWorkerToken();

  const showdown60s = {
    id: 'showdown-turin-glaurung-60s',
    title: 'Turin vs. Glaurung (60s Dual-GPU Showdown — Mac M5 Max vs. Windows RTX 3090)',
    concept: 'Full 12-shot x 5s (60s) Dual-GPU confrontation driven by 2100-frame C++ 3D motion & depth guidance, shared 60s cinema foley + dialogue score.',
    imageModel: 'FLUX.1 / Z-Image-Turbo Keyframe Lock',
    keyframes: [
      { shotId: 'qa-60s', prompt: '12-shot 60s contact sheet QA', url: '/api/r2/object/showdowns/turin-glaurung-60s/final_60s_qa.jpg' },
    ],
    comparisonUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4',
    engines: {
      mac_m5_max: {
        label: 'Variant A · MacBook M5 Max (LTX-2.3 MLX Q4)',
        model: 'ltx-2.3-mlx-q4',
        totalWallSec: 60,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4',
        shots: [],
      },
      win_rtx3090: {
        label: 'Variant B · Windows RTX 3090 (ComfyUI Wan 2.1 + C++ Guide)',
        model: 'comfyui-wan-2.1',
        totalWallSec: 60,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-rtx3090-master.mp4',
        shots: [],
      },
      cpp_guide: {
        label: 'Variant C · C++ 3D Motion Guide (12-Shot 2100f Master)',
        model: 'cpp-sdl2-motion-v2',
        totalWallSec: 60,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-guide.mp4',
        shots: [],
      },
      cpp_depth: {
        label: 'Variant D · C++ 16-bit Depth Pass (ControlNet Reference)',
        model: 'cpp-depth-pass',
        totalWallSec: 60,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-depth.mp4',
        shots: [],
      },
      variants: [
        {
          id: 'mac-m5-max-60s',
          label: 'Variant A · MacBook M5 Max (Z-Image Q4 + LTX-2.3 MLX · 60s)',
          engine: 'Local MLX Native',
          model: 'ltx-2.3-mlx-q4',
          hasNativeAudio: true,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4',
          notes: '12x5s MLX renders + synchronized 60s dragon roar & dialogue audio track',
        },
        {
          id: 'win-rtx3090-60s',
          label: 'Variant B · Windows RTX 3090 (ComfyUI + C++ Guide · 60s)',
          engine: 'Windows ComfyUI RTX 3090',
          model: 'comfyui-wan-2.1',
          hasNativeAudio: true,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-rtx3090-master.mp4',
          notes: 'RTX 3090 ComfyUI CUDA pipeline synced with 60s cinema dialogue & foley',
        },
        {
          id: 'cpp-guide-60s',
          label: 'Variant C · C++ 3D Motion Guide (60s Reference)',
          engine: 'C++ SDL2 OpenGL Renderer',
          model: 'cpp-motion-guide',
          hasNativeAudio: false,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-guide.mp4',
          notes: 'Deterministic 3D camera choreography & blocking pass (2100 frames)',
        },
        {
          id: 'cpp-depth-60s',
          label: 'Variant D · C++ Depth Conditioning Pass (60s)',
          engine: 'C++ Depth Pass',
          model: 'cpp-depth-controlnet',
          hasNativeAudio: false,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung-60s/turin-glaurung-60s-depth.mp4',
          notes: 'Depth-map conditioning stream for ControlNet / V2V lock',
        },
      ],
    },
  };

  const showdown20s = {
    id: 'showdown-turin-glaurung-full',
    title: 'Turin vs. Glaurung (20s C++ V2V Prototype Showdown)',
    concept: 'Early 20-second C++ motion-guided video-to-video confrontation comparing AI Final Master vs. C++ Geometry Guide vs. Depth Pass.',
    imageModel: 'Z-Image-Turbo Keyframe Lock',
    keyframes: [
      { shotId: 'qa-20s', prompt: '6-shot 20s contact sheet QA', url: '/api/r2/object/showdowns/turin-glaurung/final_ai_6f_qa.jpg' },
    ],
    comparisonUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-final-ai-20s.mp4',
    engines: {
      ai_v2v_20s: {
        label: 'Variant A · AI V2V Final Master (20s + Audio)',
        model: 'ltx-2.3-mlx-q4-v2v',
        totalWallSec: 20,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-final-ai-20s.mp4',
        shots: [],
      },
      cpp_guide_20s: {
        label: 'Variant B · C++ 3D Motion Guide v2 (20s)',
        model: 'cpp-sdl2-motion-v2',
        totalWallSec: 20,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-guide-v2.mp4',
        shots: [],
      },
      cpp_depth_20s: {
        label: 'Variant C · C++ Depth Pass (20s)',
        model: 'cpp-depth-pass',
        totalWallSec: 20,
        outputUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-depth.mp4',
        shots: [],
      },
      variants: [
        {
          id: 'ai-v2v-20s',
          label: 'Variant A · AI V2V Final Master (20s w/ Audio)',
          engine: 'Local MLX V2V',
          model: 'ltx-2.3-mlx-q4',
          hasNativeAudio: true,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-final-ai-20s.mp4',
          notes: '20s C++ V2V master render with dialogue & ambient Dragon foley',
        },
        {
          id: 'cpp-guide-20s',
          label: 'Variant B · C++ 3D Motion Guide v2 (20s)',
          engine: 'C++ SDL2 Motion Kit',
          model: 'cpp-guide-v2',
          hasNativeAudio: false,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-guide-v2.mp4',
          notes: 'Clean 3D trajectory & character blocking guide pass',
        },
        {
          id: 'cpp-depth-20s',
          label: 'Variant C · C++ Depth Pass (20s)',
          engine: 'C++ Depth Pass',
          model: 'cpp-depth',
          hasNativeAudio: false,
          outputUrl: '/api/r2/object/showdowns/turin-glaurung/turin-glaurung-depth.mp4',
          notes: 'Grayscale depth buffer for structural preservation',
        },
      ],
    },
  };

  await upsertShowdown(token, showdown60s);
  await upsertShowdown(token, showdown20s);
  console.log('Done syncing all Showdown assets & metadata to Cloud Studio!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
