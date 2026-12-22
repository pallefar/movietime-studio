import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getSettings } from "@/lib/db";
import type { CppMotionGuideProject, LlmProviderId } from "@/lib/cpp-motion-guide";

export const runtime = "nodejs";
export const maxDuration = 120;

interface DirectorRequest {
  action: "generate_shot_list" | "generate_cpp_scene" | "revise_cpp_scene";
  provider?: LlmProviderId;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  project: CppMotionGuideProject;
  instruction?: string;
  bookExcerpt?: string;
}

const SCENE_HPP_REFERENCE = `
C++17 Scene API (engine/scene.hpp + engine/film.hpp):
- Metres, Y up, right-handed coordinates.
- Struct V { double x, y, z; } with +, -, *, dot, cross, len, unit, mix(V,V,t).
- Constants: pi, X{1,0,0}, Y{0,1,0}, Z{0,0,1}, O{0,0,0}.
- Helpers: sat(x), smooth(a,b,x), mix(a,b,t), noise(unsigned).
- Rotations: rx(rad), ry(rad), rz(rad). Frame{V origin, Basis b}; f.at(p, r).
- Groups: GROUND, SET, PROP, LEAD, SECOND, CROWD, FX, BACKDROP.
- Scene methods:
  s.camera(V cam, V look, double lensMm, double rollRad = 0);
  s.box(Frame t, V pos, V whd, uint32_t hexCol, Basis r = {}, V top = {1,1,1}, double shear = 0);
  s.ball(Frame t, V pos, V radiiXYZ, uint32_t hexCol, Basis r = {}, int n = 10);
  s.tube(V a, V b, double rA, double rB, uint32_t hexCol, int n = 8, double flat = 1);
  s.beam(Frame f, V a, V b, double rA, double rB, uint32_t hexCol, int n = 8, double flat = 1);
  s.high = {r,g,b}; s.low = {r,g,b}; s.sun = {x,y,z}; s.farFog = 80.0;
- Beat& t has: t.shot (0-based), t.u (0..1 within current shot), t.seconds (global seconds), t.frame (global frame).
- Must define:
  #include "film.hpp"
  void stage(Scene& s, Beat& t) { ... }
  const Film film{24, { {"ShotName1", frames1, stage}, ... }};
- Keep it clean, self-contained C++17, zero extra #includes, whole frames matching the shot list exactly.
`;

async function callLlmText(opts: {
  provider: LlmProviderId;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ text: string; provider: string; model: string }> {
  const { provider, apiKey, baseUrl, systemPrompt, userPrompt } = opts;

  if (provider === "gemini") {
    const key = apiKey || process.env.GEMINI_API_KEY || "";
    if (!key) throw new Error("Missing Gemini API key. Set GEMINI_API_KEY or paste your key in AI Director.");
    const model = opts.model || "gemini-2.5-flash";
    const ai = new GoogleGenAI({ apiKey: key });
    const res = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: { systemInstruction: systemPrompt, temperature: 0.4 },
    });
    return { text: res.text || "", provider: "gemini", model };
  }

  if (provider === "anthropic") {
    const key = apiKey || process.env.ANTHROPIC_API_KEY || "";
    if (!key) throw new Error("Missing Anthropic API key.");
    const model = opts.model || "claude-sonnet-4-20250514";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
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
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Anthropic HTTP ${res.status}`);
    const text = (data?.content || []).map((c: { text?: string }) => c.text || "").join("\n");
    return { text, provider: "anthropic", model };
  }

  // OpenAI, OpenRouter, or local Ollama (OpenAI-compatible /chat/completions)
  const defaultUrls: Record<string, string> = {
    openai: "https://api.openai.com/v1",
    openrouter: "https://openrouter.ai/api/v1",
    ollama: "http://127.0.0.1:11434/v1",
  };
  const defaultModels: Record<string, string> = {
    openai: "gpt-4o",
    openrouter: "anthropic/claude-sonnet-4",
    ollama: "qwen2.5-coder:14b",
  };
  const endpoint = `${(baseUrl || process.env.LLM_API_BASE_URL || defaultUrls[provider]).replace(/\/+$/, "")}/chat/completions`;
  const model = opts.model || process.env.LLM_MODEL || defaultModels[provider];
  const key =
    apiKey ||
    process.env.LLM_API_KEY ||
    (provider === "openai" ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY) ||
    (provider === "ollama" ? "ollama" : "");
  if (!key && provider !== "ollama") {
    throw new Error(`Missing API key for ${provider}. Paste your key in the AI Director panel.`);
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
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
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `${provider} HTTP ${res.status}`);
  const text = data?.choices?.[0]?.message?.content || "";
  return { text, provider, model };
}

function extractCodeBlock(text: string): string {
  const m = text.match(/```(?:cpp|c\+\+|json)?\s*\n([\s\S]*?)```/i);
  return (m ? m[1] : text).trim();
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as DirectorRequest;
    const settings = await getSettings();
    const provider: LlmProviderId = body.provider || "gemini";
    const apiKey =
      (body.apiKey || "").trim() ||
      (provider === "gemini"
        ? ((settings as unknown as { geminiApiKey?: string; apiKeys?: { gemini?: string } }).geminiApiKey ||
            (settings as unknown as { apiKeys?: { gemini?: string } }).apiKeys?.gemini ||
            process.env.GEMINI_API_KEY ||
            "")
        : "");

    if (body.action === "generate_shot_list") {
      const p = body.project;
      const fps = p.fps || 24;
      const totalFrames = Math.round((p.targetDurationSec || 20) * fps);
      const sys = `You are an elite film director and cinematographer using the C++ 3D Motion Guide workflow (Chase AI / WHITEOUT). Return ONLY valid JSON matching the exact schema requested—no markdown prose outside JSON.`;
      const user = `Create a cinematic whole-frame shot list + narration/dialogue + reference sheets for:
Title: ${p.title}
Format: ${p.productionFormat || "series_episode"}
Book Source: ${p.bookSource}
Idea: ${p.idea}
${body.bookExcerpt ? `Book Excerpt:\n${body.bookExcerpt.slice(0, 3500)}\n` : ""}
Location/Weather: ${p.locationWeather}
Subjects & Scale: ${p.subjectsScale}
Exact Duration: ${p.targetDurationSec}s at ${fps} fps = EXACTLY ${totalFrames} total frames.
Director Note: ${body.instruction || "Balance kinetic action, dramatic scale, and crisp spoken dialogue/narration."}

Return ONLY JSON:
{
  "colorKey": "...",
  "continuityRules": "...",
  "visualStyle": "...",
  "audioDesign": "...",
  "shots": [
    {
      "shotNumber": 1,
      "name": "ShortCamelOrTitle",
      "frames": 72,
      "lensMm": 35,
      "cameraPosition": "...",
      "cameraMove": "...",
      "action": "...",
      "viewerLearns": "...",
      "sfxCue": "...",
      "dialogue": [
        { "id": "d1", "speaker": "Narrator", "role": "narrator", "text": "..." }
      ]
    }
  ],
  "references": [
    { "id": "ref-1", "tag": "@image1", "kind": "character_sheet", "title": "...", "usedInShots": "Shots 1-6", "prompt": "..." }
  ]
}
CRITICAL: Sum of all shots[].frames MUST EQUAL EXACTLY ${totalFrames}.`;

      const llm = await callLlmText({
        provider,
        apiKey,
        baseUrl: body.baseUrl,
        model: body.model,
        systemPrompt: sys,
        userPrompt: user,
      });
      const parsed = JSON.parse(extractCodeBlock(llm.text));
      const updated: CppMotionGuideProject = {
        ...p,
        colorKey: parsed.colorKey || p.colorKey,
        continuityRules: parsed.continuityRules || p.continuityRules,
        visualStyle: parsed.visualStyle || p.visualStyle,
        audioDesign: parsed.audioDesign || p.audioDesign,
        shots: Array.isArray(parsed.shots) && parsed.shots.length ? parsed.shots : p.shots,
        references:
          Array.isArray(parsed.references) && parsed.references.length
            ? parsed.references
            : p.references,
        updatedAt: new Date().toISOString(),
      };
      return NextResponse.json({ ok: true, project: updated, llm: { provider: llm.provider, model: llm.model } });
    }

    if (body.action === "generate_cpp_scene" || body.action === "revise_cpp_scene") {
      const p = body.project;
      const fps = p.fps || 24;
      const shotsSummary = p.shots
        .map(
          (s) =>
            `Shot ${s.shotNumber} "${s.name}": ${s.frames} frames, ${s.lensMm}mm, ${s.cameraMove} (${s.cameraPosition}). Action: ${s.action}`
        )
        .join("\n");
      const sys = `You are a C++17 graphics programmer and 3D film pre-visualization director. Output ONLY valid, compilable C++17 code for film.cpp (no explanation text). ${SCENE_HPP_REFERENCE}`;
      const user =
        body.action === "generate_cpp_scene"
          ? `Write a complete, expressive, visually clear C++17 film.cpp for:
Title: ${p.title}
Location: ${p.locationWeather}
Subjects & Scale: ${p.subjectsScale}
Color Key: ${p.colorKey}
FPS: ${fps}
Shots (EXACT frame counts required in const Film film{${fps}, {...}};):
${shotsSummary}

Extra Director Notes: ${body.instruction || "Use clear silhouettes, articulated limbs/weapons, atmospheric sky & fog, and expressive camera moves."}`
          : `Revise the existing film.cpp according to this director note while keeping all shot boundaries and compilable C++17 intact.

Director Revision Note:
${body.instruction || "Improve camera framing and silhouette clarity."}

Existing film.cpp:
\`\`\`cpp
${p.cppCode}
\`\`\``;

      const llm = await callLlmText({
        provider,
        apiKey,
        baseUrl: body.baseUrl,
        model: body.model,
        systemPrompt: sys,
        userPrompt: user,
      });
      const cppCode = extractCodeBlock(llm.text);
      if (!cppCode.includes("const Film film")) {
        throw new Error("LLM output did not contain a valid `const Film film{...};` definition.");
      }
      return NextResponse.json({
        ok: true,
        cppCode,
        project: { ...p, cppCode, updatedAt: new Date().toISOString() },
        llm: { provider: llm.provider, model: llm.model },
      });
    }

    return NextResponse.json({ ok: false, error: `Unknown AI Director action: ${body.action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
