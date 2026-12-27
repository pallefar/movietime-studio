import { getSettings } from "../db";
import type { McpServerConfig, ProviderTarget, StudioSettings } from "../types";
import {
  geminiGenerateImage,
  geminiGenerateSpeech,
  geminiGenerateText,
  geminiGenerateVideo,
} from "./gemini-provider";
import {
  localH3GenerateVideo,
  localLtxGenerateVideo,
  localMlxGenerateImage,
} from "./local-mlx-provider";
import { invokeMcpTool, materializeMcpMediaOutput } from "./mcp-client";
import { minimaxH3GenerateVideo } from "./minimax-h3-provider";
import { VivixApiError, vivixGenerateVideo } from "./vivix-provider";
import {
  mockGenerateImage,
  mockGenerateSpeech,
  mockGenerateVideo,
} from "./mock-provider";
import type {
  ImageGenRequest,
  MediaGenResult,
  TextGenRequest,
  TtsGenRequest,
  VideoGenRequest,
} from "./types";

function resolveMcpServer(
  servers: McpServerConfig[],
  target: ProviderTarget
): { server: McpServerConfig; toolName: string } {
  const server = servers.find((s) => s.id === target.mcpServerId && s.enabled);
  if (!server) {
    throw new Error(
      `Configured MCP server (${target.mcpServerId || "none"}) was not found or is disabled.`
    );
  }
  if (!target.mcpToolName) {
    throw new Error(`No MCP tool mapped on server "${server.name}".`);
  }
  return { server, toolName: target.mcpToolName };
}

export async function routeTextGeneration(
  req: TextGenRequest
): Promise<{ text: string; providerUsed: string } | null> {
  const settings = await getSettings();
  const target = settings.capabilityMap.text;

  if (target.provider === "mock" || target.provider === "antigravity") {
    return null; // Caller uses deterministic local book-to-script builder or queues for Antigravity
  }

  if (target.provider === "mcp") {
    const { server, toolName } = resolveMcpServer(settings.mcpServers, target);
    const res = await invokeMcpTool(server, toolName, {
      systemPrompt: req.systemPrompt,
      prompt: req.userPrompt,
      jsonMode: Boolean(req.jsonMode),
    });
    return { text: res.text || "", providerUsed: `mcp:${server.name}/${toolName}` };
  }

  const text = await geminiGenerateText(settings, req);
  return { text, providerUsed: `gemini:${settings.gemini.textModel}` };
}

export async function routeImageGeneration(
  req: ImageGenRequest
): Promise<MediaGenResult> {
  const settings = await getSettings();
  const target = settings.capabilityMap.image;
  const hasGeminiKey = Boolean(
    settings.gemini.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim()
  );

  if (target.provider === "local_mlx") {
    return localMlxGenerateImage(settings, req);
  }

  if (
    target.provider === "mock" ||
    (target.provider === "antigravity" && !hasGeminiKey)
  ) {
    return mockGenerateImage(req);
  }

  if (target.provider === "mcp") {
    const { server, toolName } = resolveMcpServer(settings.mcpServers, target);
    const res = await invokeMcpTool(server, toolName, {
      prompt: req.prompt,
      aspectRatio: req.aspectRatio,
      referenceImages: req.referenceImageAbsPaths || [],
    });
    const absPath = await materializeMcpMediaOutput(res, req.outputAbsPath);
    return { absPath, providerUsed: `mcp:${server.name}/${toolName}` };
  }

  return geminiGenerateImage(settings, req);
}

export async function routeVideoGeneration(
  req: VideoGenRequest,
  approvedSettings?: StudioSettings
): Promise<MediaGenResult> {
  // An approved take must use the exact provider configuration checked at submission.
  const settings = approvedSettings ?? (await getSettings());
  const target = settings.capabilityMap.video;
  const hasGeminiKey = Boolean(
    settings.gemini.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim()
  );

  if (target.provider === "local_ltx") {
    return localLtxGenerateVideo(settings, req);
  }

  if (target.provider === "local_h3") {
    return localH3GenerateVideo(settings, req);
  }

  if (target.provider === "minimax_h3") {
    return minimaxH3GenerateVideo(settings, req);
  }

  if (target.provider === "vivix_w1" || target.provider === "vivix_a1") {
    try {
      return await vivixGenerateVideo(settings, req, {
        forceA1: target.provider === "vivix_a1",
      });
    } catch (err) {
      const canFallback =
        settings.vivix?.fallbackToLocalLtx &&
        err instanceof VivixApiError &&
        (err.code === 10004 || err.code === 10005 || err.code === 30001 || err.code === 30009);
      if (canFallback) {
        return localLtxGenerateVideo(settings, req);
      }
      throw err;
    }
  }

  if (
    target.provider === "mock" ||
    (target.provider === "antigravity" && !hasGeminiKey)
  ) {
    return mockGenerateVideo(req);
  }

  if (target.provider === "mcp") {
    const { server, toolName } = resolveMcpServer(settings.mcpServers, target);
    const res = await invokeMcpTool(server, toolName, {
      prompt: req.prompt,
      durationSec: req.durationSec,
      aspectRatio: req.aspectRatio,
      referenceImages: req.referenceImageAbsPaths || [],
      storyboardImage: req.storyboardImageAbsPath,
      keyframeImages: req.keyframeImageAbsPaths || [],
      motionControl: req.motionControl,
    });
    const absPath = await materializeMcpMediaOutput(res, req.outputAbsPath);
    return { absPath, providerUsed: `mcp:${server.name}/${toolName}` };
  }

  return geminiGenerateVideo(settings, req);
}

export async function routeSpeechGeneration(
  req: TtsGenRequest
): Promise<MediaGenResult> {
  const settings = await getSettings();
  const target = settings.capabilityMap.tts;
  const hasGeminiKey = Boolean(
    settings.gemini.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim()
  );

  if (
    target.provider === "mock" ||
    (target.provider === "antigravity" && !hasGeminiKey)
  ) {
    return mockGenerateSpeech(req);
  }

  if (target.provider === "mcp") {
    const { server, toolName } = resolveMcpServer(settings.mcpServers, target);
    const res = await invokeMcpTool(server, toolName, {
      text: req.text,
      voiceId: req.voiceId,
      tone: req.tone || "cinematic",
    });
    const absPath = await materializeMcpMediaOutput(res, req.outputAbsPath);
    return { absPath, providerUsed: `mcp:${server.name}/${toolName}` };
  }

  return geminiGenerateSpeech(settings, req);
}
