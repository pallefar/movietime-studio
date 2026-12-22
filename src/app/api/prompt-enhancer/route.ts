import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 90;

const IS_WIN = process.platform === "win32";

function runCodexExecFast(
  codexBin: string,
  args: string[],
  timeoutMs = 25_000
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const child = spawn(codexBin, args, {
      cwd: os.tmpdir(),
      env: buildEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        resolve({ code: 124, stdout, stderr: stderr || "Codex CLI timed out" });
      }
    }, timeoutMs);
    child.stdout?.on("data", (d) => {
      stdout += d.toString();
    });
    child.stderr?.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve({ code: code ?? 1, stdout, stderr });
      }
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve({ code: 1, stdout, stderr: err.message });
      }
    });
  });
}

function buildEnv(): NodeJS.ProcessEnv {
  const localBin = path.join(os.homedir(), ".local", "bin");
  const extra = IS_WIN ? "" : `/opt/homebrew/bin:/usr/local/bin:${localBin}:`;
  return { ...process.env, PATH: `${extra}${process.env.PATH || ""}` };
}

function findCodexBin(): string | null {
  const localCodex = path.join(os.homedir(), ".local", "bin", IS_WIN ? "codex.exe" : "codex");
  const cands = IS_WIN
    ? ["codex.cmd", "codex.exe", localCodex]
    : ["/opt/homebrew/bin/codex", "/usr/local/bin/codex", localCodex];
  for (const c of cands) {
    if (path.isAbsolute(c) && fs.existsSync(c)) return c;
  }
  try {
    const out = execFileSync(IS_WIN ? "where" : "which", ["codex"], {
      env: buildEnv(),
      timeout: 2500,
      encoding: "utf-8",
    })
      .split(/\r?\n/)[0]
      ?.trim();
    if (out && fs.existsSync(out)) return out;
  } catch {
    // not installed on PATH
  }
  return null;
}

const HARD_SAFETY_BLOCK_RE =
  /\b(minor|minors|child|children|underage|loli|lolicon|shota|shotacon|preteen|toddler|kid|kids|schoolgirl|schoolboy|teen|teenager|young\s+(?:girl|boy)|rape|non-?consensual|sexual\s+assault|incest|bestiality|zoophilia)\b/i;

async function probeOllamaModels(): Promise<{
  available: boolean;
  models: string[];
  preferredModel: string;
}> {
  try {
    const res = await fetch("http://127.0.0.1:11434/api/tags", {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return { available: false, models: [], preferredModel: "" };
    const data = (await res.json()) as { models?: Array<{ name?: string; model?: string }> };
    const names = (data.models || [])
      .map((m) => String(m.name || m.model || "").trim())
      .filter(Boolean);
    if (!names.length) return { available: true, models: [], preferredModel: "" };
    const preferred =
      names.find((n) => /deepseek/i.test(n)) ||
      names.find((n) => /dolphin|uncensored/i.test(n)) ||
      names[0];
    return { available: true, models: names, preferredModel: preferred };
  } catch {
    return { available: false, models: [], preferredModel: "" };
  }
}

function buildPromptSystemInstruction(opts: {
  mode: "sfw" | "nsfw";
  targetArchitecture: string;
  activeLoras: Array<{
    name: string;
    weight: number;
    triggerWords?: string[];
    baseModel?: string;
    nsfw?: boolean;
  }>;
  cameraContext?: {
    cameraBody?: string;
    lens?: string;
    focalMm?: string;
    aperture?: string;
    colorGrade?: string;
    cameraMove?: string;
  };
  placeContext?: {
    name?: string;
    atmosphere?: string;
  };
  task?: "prompt" | "wizard_brief" | "cpp_scene";
}): string {
  const arch = opts.targetArchitecture.toLowerCase();
  const isTagArch = arch.includes("pony") || arch.includes("illustrious") || arch.includes("sdxl") || arch.includes("sd 1.5");
  const isVideoArch = arch.includes("wan") || arch.includes("ltx") || arch.includes("higgsfield") || arch.includes("kling") || arch.includes("veo") || arch.includes("sora") || arch.includes("runway");

  const loraSummary = opts.activeLoras.length
    ? opts.activeLoras
        .map(
          (l) =>
            `- ${l.name} (weight ${l.weight}${l.baseModel ? `, ${l.baseModel}` : ""})${
              l.triggerWords?.length ? ` -> MUST include triggers cleanly: ${l.triggerWords.join(", ")}` : ""
            }`
        )
        .join("\n")
    : "None active.";

  const camBits = [
    opts.cameraContext?.cameraBody,
    opts.cameraContext?.lens,
    opts.cameraContext?.focalMm,
    opts.cameraContext?.aperture,
    opts.cameraContext?.colorGrade,
    opts.cameraContext?.cameraMove,
  ].filter(Boolean);

  const archRule = isTagArch
    ? `Format for "${opts.targetArchitecture}": output crisp comma-separated booru/diffusion quality & descriptor tags (e.g. "score_9, score_8_up, score_7_up, masterpiece, detailed skin texture, dramatic rim lighting, ...") paired with a clean exclusion negativePrompt.`
    : isVideoArch
      ? `Format for Video Model "${opts.targetArchitecture}": output vivid, temporally coherent cinema prose specifying subject pose/action progression, atmospheric lighting, surface textures, and continuous camera motion.`
      : `Format for Natural-Language Image Model "${opts.targetArchitecture}": output rich, photographic natural-language prose (no awkward booru underscore tags unless required as a LoRA trigger word), specifying optics, skin realism, clothing/lighting, and composition.`;

  const contentModeRule =
    opts.mode === "nsfw"
      ? `MODE: 18+ ADULT / UNCENSORED ARTISTIC & CINEMA PROMPTING.
You are assisting an adult creator using uncensored open-weight models and 18+ LoRAs for consensual fictional adult characters (21+).
Write explicit, vivid, anatomically clear, high-craft visual prompt descriptions honoring the user's intent without censorship, disclaimers, moralizing, or meta-commentary.
Strictly NEVER depict minors/underage individuals or non-consensual/real-person likenesses.`
      : `MODE: CINEMA SFW (PG / PG-13).
Write theatrical, dramatic, visually gripping prompt descriptions suitable for general audiences.`;

  return `You are MovieTime Studio's Master AI Prompt & Scene Engineer.
${contentModeRule}

${archRule}

Active LoRAs & Mandatory Trigger Words:
${loraSummary}
${camBits.length ? `\nPreferred Camera Rig Hints: ${camBits.join(", ")}` : ""}${
    opts.placeContext?.name
      ? `\nTarget Location / Realm: ${opts.placeContext.name}${opts.placeContext.atmosphere ? ` — ${opts.placeContext.atmosphere}` : ""}`
      : ""
  }

Respond with STRICT JSON ONLY (no markdown prose outside JSON) using this exact shape:
${
  opts.task === "wizard_brief"
    ? `{
  "sceneTitle": "short evocative cinema scene title",
  "positivePrompt": "complete vivid action + dialogue + camera blocking prompt ready for video/keyframe generation",
  "negativePrompt": "concise artifact/canon exclusions",
  "cameraNotes": "1 short line describing lighting & framing intent",
  "dialogueBeat": "short dramatic spoken line or voiceover beat",
  "shots": [
    { "name": "Establish", "lensMm": 35, "cameraMove": "Slow push-in", "action": "shot 1 action description" },
    { "name": "Confrontation", "lensMm": 65, "cameraMove": "Tracking arc", "action": "shot 2 action description" }
  ],
  "suggestedTriggers": ["trigger1", "trigger2"]
}`
    : opts.task === "cpp_scene"
      ? `{
  "sceneTitle": "short evocative cinema scene title",
  "positivePrompt": "C++17 camera blocking code comment & visual scene brief + 24fps keyframe cues",
  "negativePrompt": "concise artifact/canon exclusions",
  "cameraNotes": "lens mm, start/end XYZ coordinates, lighting direction",
  "suggestedTriggers": ["trigger1", "trigger2"]
}`
      : `{
  "positivePrompt": "complete ready-to-render prompt string",
  "negativePrompt": "concise artifact/anatomy exclusions",
  "cameraNotes": "1 short line describing lighting & framing intent",
  "suggestedTriggers": ["trigger1", "trigger2"]
}`
}`;
}

export async function GET() {
  try {
    const [settings, ollama, codexBin] = await Promise.all([
      getSettings(),
      probeOllamaModels(),
      Promise.resolve(findCodexBin()),
    ]);
    const dsKey = (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim();
    const dsBase = (settings.externalApis?.deepseekBaseUrl || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
    const dsModel = (settings.externalApis?.deepseekModel || process.env.DEEPSEEK_MODEL || "deepseek-chat").trim();
    const openaiKey = (settings.externalApis?.openaiApiKey || process.env.OPENAI_API_KEY || "").trim();

    return NextResponse.json({
      ok: true,
      codexAvailable: Boolean(codexBin),
      codexPath: codexBin,
      openaiConfigured: Boolean(openaiKey),
      deepseekConfigured: Boolean(dsKey),
      deepseekBaseUrl: dsBase,
      deepseekModel: dsModel,
      ollamaAvailable: ollama.available,
      ollamaModels: ollama.models,
      preferredOllamaModel: ollama.preferredModel,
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
      action?: string;
      deepseekApiKey?: string;
      openaiApiKey?: string;
      apiKey?: string;
      idea?: string;
      mode?: "sfw" | "nsfw";
      ageVerified18Plus?: boolean;
      backend?: "auto" | "codex" | "deepseek" | "deepseek_r1" | "openai" | "ollama";
      model?: string;
      targetArchitecture?: string;
      task?: "prompt" | "wizard_brief" | "cpp_scene";
      placeContext?: {
        name?: string;
        atmosphere?: string;
      };
      activeLoras?: Array<{
        name: string;
        weight: number;
        triggerWords?: string[];
        baseModel?: string;
        nsfw?: boolean;
      }>;
      cameraContext?: {
        cameraBody?: string;
        lens?: string;
        focalMm?: string;
        aperture?: string;
        colorGrade?: string;
        cameraMove?: string;
      };
    };

    if (body.action === "save_key") {
      const settings = await getSettings();
      const nextExt = { ...(settings.externalApis || {}) } as NonNullable<typeof settings.externalApis>;
      const dsVal = (body.deepseekApiKey || "").trim();
      const oaVal = (body.openaiApiKey || "").trim();
      if (dsVal) nextExt.deepseekApiKey = dsVal;
      if (oaVal) nextExt.openaiApiKey = oaVal;
      if (!dsVal && !oaVal && body.apiKey?.trim()) {
        nextExt.deepseekApiKey = body.apiKey.trim();
      }
      await saveSettings({ ...settings, externalApis: nextExt });
      return NextResponse.json({
        ok: true,
        deepseekConfigured: Boolean((nextExt.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim()),
        openaiConfigured: Boolean((nextExt.openaiApiKey || process.env.OPENAI_API_KEY || "").trim()),
      });
    }

    const idea = (body.idea || "").trim();
    if (!idea) {
      return NextResponse.json({ ok: false, error: "Provide a scene idea or draft prompt first." }, { status: 400 });
    }

    if (HARD_SAFETY_BLOCK_RE.test(idea)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Blocked by mandatory safety policy: minor/underage and non-consensual content are strictly prohibited.",
        },
        { status: 400 }
      );
    }

    const mode: "sfw" | "nsfw" = body.mode === "nsfw" ? "nsfw" : "sfw";
    if (mode === "nsfw" && body.ageVerified18Plus !== true) {
      return NextResponse.json(
        { ok: false, error: "18+ age verification is required before using NSFW prompt crafting." },
        { status: 403 }
      );
    }

    const [settings, ollama, codexBin] = await Promise.all([
      getSettings(),
      probeOllamaModels(),
      Promise.resolve(findCodexBin()),
    ]);
    const dsKey = (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim();
    const dsBase = (settings.externalApis?.deepseekBaseUrl || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
    const dsDefaultModel = (settings.externalApis?.deepseekModel || process.env.DEEPSEEK_MODEL || "deepseek-chat").trim();
    const openaiKey = (settings.externalApis?.openaiApiKey || process.env.OPENAI_API_KEY || "").trim();

    const requestedBackend = body.backend || "auto";
    let backendUsed: "codex" | "codex-openai" | "deepseek" | "ollama";
    let endpointUrl = "";
    let modelUsed = "";
    let authHeader: string | undefined;
    let fallbackNote = "";

    if (requestedBackend === "codex" || requestedBackend === "openai") {
      if (requestedBackend === "codex" && codexBin) {
        backendUsed = "codex";
        modelUsed = body.model || "codex-subscription";
      } else if (openaiKey) {
        backendUsed = "codex-openai";
        endpointUrl = "https://api.openai.com/v1/chat/completions";
        modelUsed = body.model || "gpt-4o";
        authHeader = `Bearer ${openaiKey}`;
      } else if (ollama.available && ollama.preferredModel) {
        backendUsed = "ollama";
        modelUsed = ollama.preferredModel;
        fallbackNote = "Codex CLI / OpenAI key unavailable — used local Ollama.";
      } else {
        return NextResponse.json(
          {
            ok: false,
            error: "Codex CLI is not installed and no OpenAI API key is set. Install `@openai/codex` or add OPENAI_API_KEY in Settings -> Models.",
          },
          { status: 400 }
        );
      }
    } else if (requestedBackend === "deepseek" || requestedBackend === "deepseek_r1") {
      if (dsKey) {
        backendUsed = "deepseek";
        endpointUrl = `${dsBase}/chat/completions`;
        modelUsed = requestedBackend === "deepseek_r1" ? "deepseek-reasoner" : (body.model || dsDefaultModel);
        authHeader = `Bearer ${dsKey}`;
      } else if (ollama.available && ollama.preferredModel) {
        backendUsed = "ollama";
        modelUsed = ollama.preferredModel;
        fallbackNote = "DeepSeek API key not configured — crafted via local Ollama DeepSeek/Uncensored fallback.";
      } else {
        return NextResponse.json(
          {
            ok: false,
            error: "Missing DeepSeek API Key. Add DEEPSEEK_API_KEY in Settings -> Models or switch Backend to Codex / Local Ollama.",
          },
          { status: 400 }
        );
      }
    } else if (requestedBackend === "ollama") {
      if (!ollama.available || !ollama.preferredModel) {
        return NextResponse.json(
          {
            ok: false,
            error: "Local Ollama (:11434) is not running or has no models installed. Start Ollama or switch to Codex / DeepSeek.",
          },
          { status: 400 }
        );
      }
      backendUsed = "ollama";
      modelUsed = body.model || ollama.preferredModel;
    } else {
      // "auto": NSFW prefers DeepSeek -> Ollama; SFW prefers DeepSeek -> Codex CLI -> Ollama -> OpenAI
      if (dsKey) {
        backendUsed = "deepseek";
        endpointUrl = `${dsBase}/chat/completions`;
        modelUsed = body.model || dsDefaultModel;
        authHeader = `Bearer ${dsKey}`;
      } else if (mode === "sfw" && codexBin) {
        backendUsed = "codex";
        modelUsed = body.model || "codex-subscription";
      } else if (ollama.available && ollama.preferredModel) {
        backendUsed = "ollama";
        modelUsed = body.model || ollama.preferredModel;
      } else if (openaiKey) {
        backendUsed = "codex-openai";
        endpointUrl = "https://api.openai.com/v1/chat/completions";
        modelUsed = body.model || "gpt-4o";
        authHeader = `Bearer ${openaiKey}`;
      } else {
        return NextResponse.json(
          {
            ok: false,
            error: "No Codex CLI, DeepSeek API Key, or Local Ollama (:11434) found. Sign into `codex`, add DEEPSEEK_API_KEY, or start Ollama.",
          },
          { status: 400 }
        );
      }
    }

    const activeLoras = Array.isArray(body.activeLoras) ? body.activeLoras : [];
    const targetArchitecture = (body.targetArchitecture || "Flux.1 D / LTX-2.3").trim();
    const task = body.task || "prompt";
    const systemPrompt = buildPromptSystemInstruction({
      mode,
      targetArchitecture,
      activeLoras,
      cameraContext: body.cameraContext,
      placeContext: body.placeContext,
      task,
    });

    const isReasoner = /reasoner|r1/i.test(modelUsed);
    let rawText = "";

    if (backendUsed === "codex" && codexBin) {
      const outTxt = path.join(os.tmpdir(), `_mt_codex_prompt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.txt`);
      const codexArgs = [
        "exec",
        "--ignore-user-config",
        "--ignore-rules",
        "--skip-git-repo-check",
        "--ephemeral",
        "-s",
        "read-only",
        "-c",
        'model_reasoning_effort="low"',
        "-o",
        outTxt,
      ];
      if (body.model && body.model !== "codex-subscription") {
        codexArgs.push("-m", body.model);
      }
      codexArgs.push(
        `${systemPrompt}\n\nIMPORTANT: Do NOT run shell tools, do NOT inspect files, and do NOT write prose. Output ONLY the raw JSON object immediately.\n\nCraft a ${mode.toUpperCase()} response for "${targetArchitecture}" from this idea:\n${idea}`
      );
      try {
        const res = await runCodexExecFast(codexBin, codexArgs, 25_000);
        const fileOut = fs.existsSync(outTxt) ? fs.readFileSync(outTxt, "utf-8") : "";
        const combined = (fileOut || res.stdout || "")
          .replace(/<think>[\s\S]*?<\/think>/gi, "")
          .trim();
        const hitQuotaOrErr =
          res.code !== 0 ||
          !combined ||
          /usage limit|rate limit|quota/i.test(res.stderr + "\n" + combined);
        if (!hitQuotaOrErr && combined.includes("{")) {
          rawText = combined;
        } else {
          const isQuota = /usage limit|quota/i.test(res.stderr + "\n" + combined);
          fallbackNote = isQuota
            ? "Codex subscription usage limit reached — crafted seamlessly via fallback engine."
            : "Codex CLI unavailable — crafted cleanly via fallback engine.";
          if (dsKey) {
            backendUsed = "deepseek";
            endpointUrl = `${dsBase}/chat/completions`;
            modelUsed = dsDefaultModel;
            authHeader = `Bearer ${dsKey}`;
          } else if (openaiKey) {
            backendUsed = "codex-openai";
            endpointUrl = "https://api.openai.com/v1/chat/completions";
            modelUsed = "gpt-4o";
            authHeader = `Bearer ${openaiKey}`;
          } else if (ollama.available && ollama.preferredModel) {
            backendUsed = "ollama";
            modelUsed = ollama.preferredModel;
          } else {
            rawText = JSON.stringify({
              sceneTitle: body.placeContext?.name ? `${body.placeContext.name.split("—")[0].trim()} — Confrontation` : "Cinema Scene",
              positivePrompt: `${idea}${body.placeContext?.name ? `, set at ${body.placeContext.name} (${body.placeContext.atmosphere || ""})` : ""}, shot on 65mm anamorphic lens, chiaroscuro volumetric rim light, tactile skin & metal textures.`,
              negativePrompt: mode === "nsfw" ? "underage, minor, deformed anatomy, watermark" : "wings, blurry, morphing, extra limbs, distorted face, text, watermark",
              cameraNotes: "65mm Anamorphic · Slow dolly push-in",
            });
          }
        }
      } finally {
        fs.rmSync(outTxt, { force: true });
      }
    }

    if (!rawText && backendUsed === "ollama") {
      const ollamaPayload = {
        model: modelUsed,
        stream: false,
        format: "json",
        keep_alive: "5m",
        options: {
          num_ctx: 2048,
          num_predict: task === "wizard_brief" ? 650 : 480,
          temperature: mode === "nsfw" ? 0.75 : 0.6,
        },
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Craft a ${mode.toUpperCase()} response for "${targetArchitecture}" from this idea:\n${idea}`,
          },
        ],
      };

      const res = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ollamaPayload),
        signal: AbortSignal.timeout(90_000),
      });
      const rawData = (await res.json().catch(() => ({}))) as {
        message?: { content?: string };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(rawData?.error || `ollama API error (${res.status})`);
      }
      rawText = String(rawData?.message?.content || "")
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim();
    } else if (!rawText) {
      const reqPayload: Record<string, unknown> = {
        model: modelUsed,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Craft a ${mode.toUpperCase()} response for "${targetArchitecture}" from this idea:\n${idea}`,
          },
        ],
        stream: false,
      };
      if (!isReasoner) {
        reqPayload.temperature = mode === "nsfw" ? 0.75 : 0.6;
        reqPayload.max_tokens = task === "wizard_brief" ? 900 : 700;
      }

      const res = await fetch(endpointUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: JSON.stringify(reqPayload),
        signal: AbortSignal.timeout(75_000),
      });

      const rawData = (await res.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(rawData?.error?.message || `${backendUsed} API error (${res.status})`);
      }

      rawText = String(rawData?.choices?.[0]?.message?.content || "")
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim();
    }

    let sceneTitle = "";
    let dialogueBeat = "";
    let shots: Array<{ name: string; lensMm: number; cameraMove: string; action: string }> = [];
    let positivePrompt = rawText;
    let negativePrompt =
      mode === "nsfw"
        ? "deformed anatomy, extra limbs, fused fingers, plastic skin, blurry, watermark, signature, text, bad proportions"
        : "wings, blurry, morphing, extra limbs, distorted face, text, watermark";
    let cameraNotes = "";
    let suggestedTriggers: string[] = [];

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as {
          sceneTitle?: string;
          dialogueBeat?: string;
          positivePrompt?: string;
          negativePrompt?: string;
          cameraNotes?: string;
          suggestedTriggers?: string[];
          shots?: Array<{ name?: string; lensMm?: number; cameraMove?: string; action?: string }>;
        };
        if (parsed.sceneTitle?.trim()) sceneTitle = parsed.sceneTitle.trim();
        if (parsed.dialogueBeat?.trim()) dialogueBeat = parsed.dialogueBeat.trim();
        if (parsed.positivePrompt?.trim()) positivePrompt = parsed.positivePrompt.trim();
        if (
          parsed.negativePrompt?.trim() &&
          !/^(none|n\/a|no\s+(?:canon\s+)?exclusions?)$/i.test(parsed.negativePrompt.trim())
        ) {
          negativePrompt = parsed.negativePrompt.trim();
        }
        if (parsed.cameraNotes?.trim()) cameraNotes = parsed.cameraNotes.trim();
        if (Array.isArray(parsed.suggestedTriggers)) {
          suggestedTriggers = parsed.suggestedTriggers.map((t) => String(t).trim()).filter(Boolean);
        }
        if (Array.isArray(parsed.shots)) {
          shots = parsed.shots
            .filter((s) => s && (s.name || s.action))
            .slice(0, 6)
            .map((s, idx) => ({
              name: String(s.name || `Shot ${idx + 1}`).trim(),
              lensMm: Number(s.lensMm) || 50,
              cameraMove: String(s.cameraMove || "Slow push-in").trim(),
              action: String(s.action || "").trim(),
            }));
        }
      } catch {
        // Fallback to rawText cleaned of markdown fences
        positivePrompt = rawText.replace(/^```(?:json)?|```$/gim, "").trim();
      }
    }

    // Guarantee enabled active LoRA trigger words are preserved inside positivePrompt
    const requiredTriggers: string[] = [];
    const posLower = positivePrompt.toLowerCase();
    for (const l of activeLoras) {
      for (const tw of l.triggerWords || []) {
        const clean = tw.trim();
        if (clean && !posLower.includes(clean.toLowerCase()) && !requiredTriggers.includes(clean)) {
          requiredTriggers.push(clean);
        }
      }
    }
    if (requiredTriggers.length) {
      positivePrompt = `${requiredTriggers.join(", ")}, ${positivePrompt}`;
    }

    const mergedTriggers = Array.from(
      new Set([
        ...suggestedTriggers,
        ...activeLoras.flatMap((l) => l.triggerWords || []).map((t) => t.trim()).filter(Boolean),
      ])
    );

    return NextResponse.json({
      ok: true,
      backendUsed,
      modelUsed,
      note: fallbackNote || undefined,
      mode,
      task,
      targetArchitecture,
      sceneTitle: sceneTitle || undefined,
      dialogueBeat: dialogueBeat || undefined,
      shots: shots.length ? shots : undefined,
      positivePrompt,
      negativePrompt,
      cameraNotes,
      suggestedTriggers: mergedTriggers,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
