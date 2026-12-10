import fs from "node:fs";
import path from "node:path";
import { generateMockVideoClip, generateMockVoiceWav } from "../ffmpeg";
import type {
  ImageGenRequest,
  MediaGenResult,
  TtsGenRequest,
  VideoGenRequest,
} from "./types";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function hashHue(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) % 360;
  }
  return Math.abs(h);
}

/**
 * Generates a crisp, cinema-styled SVG plate (Character Turnaround, Location Art,
 * Prop Plate, or Storyboard Frame) for offline Studio Simulation mode.
 */
export async function mockGenerateImage(req: ImageGenRequest): Promise<MediaGenResult> {
  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });
  const svgPath = req.outputAbsPath.endsWith(".svg")
    ? req.outputAbsPath
    : req.outputAbsPath.replace(/\.[^.]+$/, ".svg");

  const hue = hashHue(req.label || req.prompt);
  const accent = req.accentColor || `hsl(${hue}, 72%, 55%)`;
  const bg1 = `hsl(${(hue + 210) % 360}, 32%, 11%)`;
  const bg2 = `hsl(${(hue + 250) % 360}, 38%, 18%)`;
  const title = escapeXml((req.label || "CINEMATIC PLATE").slice(0, 48));
  const subtitle = escapeXml((req.subtitle || req.prompt).slice(0, 96));

  const w = req.aspectRatio === "9:16" ? 540 : 960;
  const h = req.aspectRatio === "9:16" ? 960 : req.aspectRatio === "2.39:1" ? 402 : 540;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  <!-- Rule of thirds guides -->
  <g stroke="rgba(255,255,255,0.08)" stroke-width="1">
    <line x1="${w / 3}" y1="0" x2="${w / 3}" y2="${h}"/>
    <line x1="${(2 * w) / 3}" y1="0" x2="${(2 * w) / 3}" y2="${h}"/>
    <line x1="0" y1="${h / 3}" x2="${w}" y2="${h / 3}"/>
    <line x1="0" y1="${(2 * h) / 3}" x2="${w}" y2="${(2 * h) / 3}"/>
  </g>
  <!-- Stylized silhouette / visual anchor -->
  <circle cx="${w / 2}" cy="${h * 0.4}" r="${Math.min(w, h) * 0.14}" fill="rgba(255,255,255,0.07)" stroke="${accent}" stroke-width="2"/>
  <path d="M ${w * 0.34} ${h * 0.72} Q ${w / 2} ${h * 0.5} ${w * 0.66} ${h * 0.72}" fill="rgba(255,255,255,0.06)" stroke="${accent}" stroke-width="1.5"/>
  <!-- Letterbox / Slate HUD -->
  <rect x="24" y="20" width="152" height="24" rx="4" fill="rgba(0,0,0,0.55)" stroke="rgba(255,255,255,0.16)"/>
  <text x="36" y="36" fill="${accent}" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11" font-weight="700">STUDIO PLATE · ${req.aspectRatio}</text>
  <rect x="0" y="${h - 92}" width="${w}" height="92" fill="rgba(6,8,13,0.76)"/>
  <text x="28" y="${h - 56}" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700">${title}</text>
  <text x="28" y="${h - 28}" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="13">${subtitle}</text>
</svg>`;

  fs.writeFileSync(svgPath, svg, "utf8");
  return { absPath: svgPath, providerUsed: "mock:studio-plate" };
}

export async function mockGenerateVideo(req: VideoGenRequest): Promise<MediaGenResult> {
  const hueShift = ((req.shotIndex || 1) * 47 + hashHue(req.prompt)) % 360;
  await generateMockVideoClip({
    outputAbsPath: req.outputAbsPath,
    durationSec: req.durationSec,
    aspectRatio: req.aspectRatio,
    hueShift,
    storyboardImageAbsPath: req.storyboardImageAbsPath,
    referenceImageAbsPaths: req.referenceImageAbsPaths,
    dialogueAudioAbsPaths: req.dialogueAudioAbsPaths,
    prompt: req.prompt,
    cameraMove: req.cameraMove,
  });
  return {
    absPath: req.outputAbsPath,
    providerUsed: "hybrid:ffmpeg-cinema",
    durationSec: req.durationSec,
  };
}

export async function mockGenerateSpeech(req: TtsGenRequest): Promise<MediaGenResult> {
  const words = Math.max(2, req.text.trim().split(/\s+/).length);
  const durationSec = Math.max(1.2, Math.min(90, Number((words * 0.42).toFixed(2))));
  const pitchHz = 150 + (hashHue(req.voiceId || "Kore") % 120);
  await generateMockVoiceWav({
    outputAbsPath: req.outputAbsPath,
    durationSec,
    pitchHz,
    text: req.text,
    voiceId: req.voiceId,
  });
  return {
    absPath: req.outputAbsPath,
    providerUsed: "hybrid:macos-voice",
    durationSec,
  };
}
