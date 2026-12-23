import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { findTool, runTool } from "@/lib/local-tools";
import { getProjectBundle, getSettings } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";
export const maxDuration = 180;

const execFileAsync = promisify(execFile);
const IS_WIN = process.platform === "win32";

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

function listProjectMedia(projectId: string): Array<{ label: string; relPath: string; kind: "video" | "image" }> {
  const base = path.join(DATA_ROOT, "projects", projectId);
  if (!fs.existsSync(base)) return [];
  const raw: Array<{ label: string; relPath: string; kind: "video" | "image"; rank: number }> = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || raw.length > 260) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "vision_cache") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        const rel = path.relative(DATA_ROOT, full).split(path.sep).join("/");
        if (ext === ".mp4" || ext === ".mov" || ext === ".webm") {
          const size = fs.statSync(full).size;
          if (size < 20_000) continue;
          const rank = /master/i.test(entry.name)
            ? 0
            : /final|guide/i.test(entry.name)
              ? 1
              : /youtube_release|explainers|exports/i.test(rel)
                ? 2
                : 3;
          raw.push({
            label: `${path.basename(dir)}/${entry.name}`,
            relPath: rel,
            kind: "video",
            rank,
          });
        } else if ((ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".webp") && fs.statSync(full).size > 5000) {
          raw.push({
            label: `${path.basename(dir)}/${entry.name}`,
            relPath: rel,
            kind: "image",
            rank: 4,
          });
        }
      }
    }
  };
  walk(base, 0);
  return raw
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label))
    .slice(0, 80)
    .map(({ label, relPath, kind }) => ({ label, relPath, kind }));
}

/**
 * Video Vision Plugin: extracts a 6-frame visual filmstrip JPG + ffprobe telemetry
 * so any multimodal LLM (Codex, Gemini, GPT-4o, Claude) can literally SEE the video.
 */
async function extractVideoFilmstrip(
  projectId: string,
  relMediaPath: string
): Promise<{ filmstripAbs: string; filmstripRel: string; telemetry: string }> {
  const absMedia = path.resolve(DATA_ROOT, relMediaPath);
  if (!absMedia.startsWith(path.resolve(DATA_ROOT)) || !fs.existsSync(absMedia)) {
    throw new Error(`Media file not found: ${relMediaPath}`);
  }

  const ext = path.extname(absMedia).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    const stat = fs.statSync(absMedia);
    return {
      filmstripAbs: absMedia,
      filmstripRel: relMediaPath,
      telemetry: `Image file: ${path.basename(absMedia)} (${Math.round(stat.size / 1024)} KB)`,
    };
  }

  // Probe video metadata
  let telemetry = `Video: ${path.basename(absMedia)}`;
  let durationSec = 5.0;
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-show_format", "-show_streams", "-of", "json", absMedia],
      { env: buildEnv(), timeout: 15_000 }
    );
    const info = JSON.parse(stdout);
    const vStream = (info.streams || []).find((s: { codec_type?: string }) => s.codec_type === "video");
    const aStream = (info.streams || []).find((s: { codec_type?: string }) => s.codec_type === "audio");
    durationSec = Number(info.format?.duration || vStream?.duration || 5.0);
    telemetry = [
      `Video: ${path.basename(absMedia)}`,
      `Resolution: ${vStream?.width || "?"}x${vStream?.height || "?"}`,
      `FPS: ${vStream?.r_frame_rate || "?"}`,
      `Duration: ${durationSec.toFixed(2)}s`,
      `Audio: ${aStream ? `${aStream.codec_name} ${aStream.sample_rate}Hz` : "silent (no audio track)"}`,
    ].join(" | ");
  } catch {
    // keep default telemetry
  }

  const cacheDir = path.join(DATA_ROOT, "projects", projectId, "vision_cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const safeName = path.basename(absMedia, ext).replace(/[^a-zA-Z0-9_-]+/g, "_");
  const filmstripAbs = path.join(cacheDir, `${safeName}_6f_strip.jpg`);
  const filmstripRel = path.posix.join("projects", projectId, "vision_cache", `${safeName}_6f_strip.jpg`);

  // Extract 6 evenly spaced frames across the FULL video duration into a 3x2 contact sheet (1440x540)
  const fpsFilter = `fps=${Math.max(0.004, 6 / Math.max(durationSec, 1)).toFixed(4)},scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2,tile=3x2`;
  await execFileAsync(
    "ffmpeg",
    ["-y", "-i", absMedia, "-vf", fpsFilter, "-frames:v", "1", "-q:v", "3", filmstripAbs],
    { env: buildEnv(), timeout: 30_000 }
  );

  return { filmstripAbs, filmstripRel, telemetry };
}

/** Asks the Claude or Antigravity CLI, which use the signed-in plan instead of an API key. */
async function askSubscriptionCli(
  provider: "claude_cli" | "gemini_cli",
  prompt: string,
  model?: string,
  imageAbs?: string
): Promise<string> {
  const isClaude = provider === "claude_cli";
  const name = isClaude ? "Claude" : "Antigravity";
  const bin = findTool(isClaude ? "claude" : "agy");
  if (!bin) throw new Error(`The ${name} CLI is not installed on this computer. See the Control Room for how to set it up.`);
  if (imageAbs && !isClaude) throw new Error("Video checks here work with Claude or Codex. Switch the provider and send again.");

  // The assistant works in a folder that holds only the picture it should look at.
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "studio-ask-")));
  try {
    let text = prompt;
    if (imageAbs) {
      const file = `filmstrip${path.extname(imageAbs)}`;
      fs.copyFileSync(imageAbs, path.join(cwd, file));
      text += `\n\nThe attached filmstrip is the file ${path.join(cwd, file)}. Read it before you answer.`;
    }
    const args = isClaude
      ? ["-p", text, "--no-session-persistence", "--tools", imageAbs ? "Read" : ""]
      : ["-p", text, "--print-timeout", "150s"];
    if (model) args.push("--model", model);
    const r = await runTool(bin, args, 160_000, cwd);
    if (r.timedOut) throw new Error(`${name} did not answer in time.`);
    if (r.code !== 0 || !r.stdout.trim()) {
      throw new Error((r.stderr || r.stdout).trim().slice(-400) || `${name} ended without an answer.`);
    }
    return r.stdout.trim();
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "";
    const [codexBin, settings] = await Promise.all([Promise.resolve(findCodexBin()), getSettings()]);
    const media = projectId ? listProjectMedia(projectId) : [];
    const deepseekConfigured = Boolean((settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim());
    return NextResponse.json({
      ok: true,
      codexAvailable: Boolean(codexBin),
      codexPath: codexBin,
      claudeAvailable: Boolean(findTool("claude")),
      antigravityAvailable: Boolean(findTool("agy")),
      deepseekConfigured,
      media,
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
      projectId: string;
      activeStage?: string;
      selectedEpisodeId?: string;
      provider: "codex" | "claude_cli" | "gemini_cli" | "gemini" | "openai" | "deepseek" | "openrouter" | "anthropic" | "ollama";
      apiKey?: string;
      model?: string;
      message: string;
      history?: Array<{ role: "user" | "assistant"; text: string }>;
      inspectMediaPath?: string;
    };

    const bundle = body.projectId ? await getProjectBundle(body.projectId) : null;
    const settings = await getSettings();

    let visionInfo: { filmstripAbs: string; filmstripRel: string; telemetry: string } | null = null;
    if (body.inspectMediaPath && body.projectId) {
      visionInfo = await extractVideoFilmstrip(body.projectId, body.inspectMediaPath);
    }

    let activePresetLine = "";
    try {
      const apPath = path.join(DATA_ROOT, "active_workflow_preset.json");
      if (fs.existsSync(apPath)) {
        const ap = JSON.parse(fs.readFileSync(apPath, "utf-8")) as { activePresetId?: string };
        if (ap.activePresetId) activePresetLine = `Active Workflow Preset: ${ap.activePresetId}`;
      }
    } catch {}

    let showdownLine = "";
    try {
      const sdPath = path.join(DATA_ROOT, "projects", body.projectId, "showdowns.json");
      if (fs.existsSync(sdPath)) {
        const runs = JSON.parse(fs.readFileSync(sdPath, "utf-8")) as Array<{
          title?: string;
          winnerVariantId?: string;
          variants?: Array<{ id: string; label: string }>;
        }>;
        const latest = runs[0];
        if (latest?.title) {
          const w = latest.variants?.find((v) => v.id === latest.winnerVariantId);
          showdownLine = `Latest Showdown: ${latest.title}${w ? ` (Winner: ${w.label})` : ""}`;
        }
      }
    } catch {}

    const projectSummary = bundle
      ? [
          `Project: ${bundle.project.title} (${bundle.project.aspectRatio}, ${bundle.episodes.length} episodes, ${bundle.characters.length} characters, ${bundle.shots.length} shots)`,
          `Active Stage: ${body.activeStage || "unknown"}`,
          `Active Episode: ${bundle.episodes.find((e) => e.id === body.selectedEpisodeId)?.title || bundle.episodes[0]?.title || "none"}`,
          `Cast sample: ${bundle.characters.slice(0, 8).map((c) => c.name).join(", ")}`,
          activePresetLine,
          showdownLine,
        ]
          .filter(Boolean)
          .join("\n")
      : "No project loaded.";

    const systemPrompt = `You are the MovieTime Studio AI Director & QA Assistant embedded in the sidebar.
Your job:
1. Help the user direct, edit, and perfect every clip, storyboard, C++ 3D motion guide, ComfyUI workflow, and timeline cut.
2. When a video filmstrip or image is attached via the Video Vision Plugin, inspect all 6 frames carefully (character continuity, anatomical/canon accuracy like wingless Glaurung, framing, lighting, pacing, artifacts) and give specific, actionable fixes.
3. Proactively ask 1–2 concise clarifying questions whenever creative decisions (pacing, lens, voice tone, visual style) could make the scene even better.
4. Keep replies clear, structured, and concise.

Workspace Context:
${projectSummary}
${visionInfo ? `\n[VIDEO VISION PLUGIN ATTACHED]\n${visionInfo.telemetry}\nThe attached image is a 3x2 (6-frame) chronological filmstrip extracted from the video.` : ""}`;

    const convoHistory = (body.history || [])
      .slice(-6)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
      .join("\n\n");
    const fullUserPrompt = `${convoHistory ? `Recent conversation:\n${convoHistory}\n\n` : ""}User request:\n${body.message}`;

    const provider = body.provider || "codex";
    let reply = "";
    let usedModel = body.model || "";

    if (provider === "codex") {
      const codexBin = findCodexBin();
      if (!codexBin) {
        throw new Error(
          "Codex CLI not found on this machine. Install `@openai/codex` and sign in with `codex login`, or switch provider to Gemini / OpenAI / OpenRouter."
        );
      }
      const outTxt = path.join(DATA_ROOT, `_codex_reply_${Date.now()}.txt`);
      const args = ["exec", "--skip-git-repo-check", "-o", outTxt];
      if (body.model) args.push("-m", body.model);
      if (visionInfo?.filmstripAbs) args.push("-i", visionInfo.filmstripAbs);
      args.push(`${systemPrompt}\n\n${fullUserPrompt}`);

      try {
        const { stdout } = await execFileAsync(codexBin, args, {
          cwd: DATA_ROOT,
          env: buildEnv(),
          timeout: 120_000,
        });
        reply = fs.existsSync(outTxt)
          ? fs.readFileSync(outTxt, "utf-8").trim()
          : stdout.trim();
        usedModel = body.model || "codex-subscription";
      } finally {
        fs.rmSync(outTxt, { force: true });
      }
    } else if (provider === "claude_cli" || provider === "gemini_cli") {
      reply = await askSubscriptionCli(provider, `${systemPrompt}\n\n${fullUserPrompt}`, body.model, visionInfo?.filmstripAbs);
      usedModel = body.model || "subscription";
    } else if (provider === "gemini") {
      const key =
        (body.apiKey || "").trim() ||
        settings.gemini?.apiKey ||
        (settings as unknown as { geminiApiKey?: string; apiKeys?: { gemini?: string } }).geminiApiKey ||
        (settings as unknown as { apiKeys?: { gemini?: string } }).apiKeys?.gemini ||
        process.env.GEMINI_API_KEY ||
        "";
      if (!key) throw new Error("Missing Gemini API key. Paste a key or switch to your Codex Subscription.");
      usedModel = body.model || "gemini-2.5-flash";
      const ai = new GoogleGenAI({ apiKey: key });
      const parts: Array<Record<string, unknown>> = [{ text: fullUserPrompt }];
      if (visionInfo?.filmstripAbs) {
        parts.push({
          inlineData: {
            mimeType: "image/jpeg",
            data: fs.readFileSync(visionInfo.filmstripAbs).toString("base64"),
          },
        });
      }
      const res = await ai.models.generateContent({
        model: usedModel,
        contents: [{ role: "user", parts }],
        config: { systemInstruction: systemPrompt, temperature: 0.4 },
      });
      reply = res.text || "";
    } else if (provider === "anthropic") {
      const key = (body.apiKey || "").trim() || process.env.ANTHROPIC_API_KEY || "";
      if (!key) throw new Error("Missing Anthropic API key.");
      usedModel = body.model || "claude-sonnet-4-20250514";
      const content: Array<Record<string, unknown>> = [{ type: "text", text: fullUserPrompt }];
      if (visionInfo?.filmstripAbs) {
        content.push({
          type: "image",
          source: {
            type: "base64",
            media_type: "image/jpeg",
            data: fs.readFileSync(visionInfo.filmstripAbs).toString("base64"),
          },
        });
      }
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: usedModel,
          max_tokens: 4096,
          system: systemPrompt,
          messages: [{ role: "user", content }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `Anthropic HTTP ${res.status}`);
      reply = (data?.content || []).map((c: { text?: string }) => c.text || "").join("\n");
    } else if (provider === "deepseek") {
      const dsBase = (settings.externalApis?.deepseekBaseUrl || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
      const key =
        (body.apiKey || "").trim() ||
        (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim();
      if (!key) {
        throw new Error("Missing DeepSeek API key. Add DEEPSEEK_API_KEY in Settings -> Models or paste it in the sidebar.");
      }
      usedModel =
        (body.model || "").trim() ||
        (settings.externalApis?.deepseekModel || process.env.DEEPSEEK_MODEL || "deepseek-chat").trim();
      const reqPayload: Record<string, unknown> = {
        model: usedModel,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: fullUserPrompt },
        ],
        stream: false,
      };
      if (!/reasoner|r1/i.test(usedModel)) {
        reqPayload.temperature = 0.5;
      }
      const res = await fetch(`${dsBase}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(reqPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `DeepSeek HTTP ${res.status}`);
      reply = String(data?.choices?.[0]?.message?.content || "")
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim();
    } else {
      const urls: Record<string, string> = {
        openai: "https://api.openai.com/v1",
        openrouter: "https://openrouter.ai/api/v1",
        ollama: "http://127.0.0.1:11434/v1",
      };
      const models: Record<string, string> = {
        openai: "gpt-4o",
        openrouter: "anthropic/claude-sonnet-4",
        ollama: "qwen2.5-coder:14b",
      };
      usedModel = body.model || models[provider];
      const key =
        (body.apiKey || "").trim() ||
        (provider === "openai" ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY) ||
        (provider === "ollama" ? "ollama" : "");
      if (!key && provider !== "ollama") throw new Error(`Missing API key for ${provider}.`);

      const userContent: Array<Record<string, unknown>> = [{ type: "text", text: fullUserPrompt }];
      if (visionInfo?.filmstripAbs && provider !== "ollama") {
        userContent.push({
          type: "image_url",
          image_url: {
            url: `data:image/jpeg;base64,${fs.readFileSync(visionInfo.filmstripAbs).toString("base64")}`,
          },
        });
      }

      const res = await fetch(`${urls[provider]}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify({
          model: usedModel,
          temperature: 0.4,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `${provider} HTTP ${res.status}`);
      reply = data?.choices?.[0]?.message?.content || "";
    }

    return NextResponse.json({
      ok: true,
      reply,
      provider,
      model: usedModel,
      filmstripRelPath: visionInfo?.filmstripRel || null,
      telemetry: visionInfo?.telemetry || null,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
