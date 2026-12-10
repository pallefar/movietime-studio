import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import type { StudioSettings } from "../types";
import type {
  ImageGenRequest,
  MediaGenResult,
  TextGenRequest,
  TtsGenRequest,
  VideoGenRequest,
} from "./types";

function createClient(settings: StudioSettings): GoogleGenAI {
  const apiKey = settings.gemini.apiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Gemini API key is not configured. Add it in Studio Settings or switch capabilities to MCP / Mock mode."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export async function geminiGenerateText(
  settings: StudioSettings,
  req: TextGenRequest
): Promise<string> {
  const ai = createClient(settings);
  const response = await ai.models.generateContent({
    model: settings.gemini.textModel || "gemini-4-neon",
    contents: req.userPrompt,
    config: {
      systemInstruction: req.systemPrompt,
      responseMimeType: req.jsonMode ? "application/json" : "text/plain",
    },
  });
  return response.text || "";
}

export async function geminiGenerateImage(
  settings: StudioSettings,
  req: ImageGenRequest
): Promise<MediaGenResult> {
  const ai = createClient(settings);
  const model = settings.gemini.imageModel || "imagen-3.0-generate-002";
  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });

  const aspect = req.aspectRatio === "9:16" ? "9:16" : "16:9";
  const res = await ai.models.generateImages({
    model,
    prompt: req.prompt,
    config: {
      numberOfImages: 1,
      aspectRatio: aspect,
      outputMimeType: "image/png",
    },
  });

  const imgBytes = res.generatedImages?.[0]?.image?.imageBytes;
  if (!imgBytes) {
    throw new Error(`Gemini image model (${model}) returned no image bytes.`);
  }
  const pngPath = req.outputAbsPath.replace(/\.svg$/i, ".png");
  fs.writeFileSync(pngPath, Buffer.from(imgBytes, "base64"));
  return { absPath: pngPath, providerUsed: `gemini:${model}` };
}

export async function geminiGenerateVideo(
  settings: StudioSettings,
  req: VideoGenRequest
): Promise<MediaGenResult> {
  const ai = createClient(settings);
  const model = settings.gemini.videoModel || "veo-3.0-generate-001";
  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });

  const aspect = req.aspectRatio === "9:16" ? "9:16" : "16:9";

  // Pass storyboard keyframe or locked character/location photorealistic JPG/PNG as Veo image-to-video seed
  let imageParam: { imageBytes: string; mimeType: string } | undefined;
  const rasterSeed = [
    req.storyboardImageAbsPath,
    ...(req.referenceImageAbsPaths || []),
  ].find(
    (p): p is string =>
      Boolean(p) && fs.existsSync(p!) && /\.(png|jpe?g|webp)$/i.test(p!)
  );
  if (rasterSeed) {
    const ext = path.extname(rasterSeed).toLowerCase();
    imageParam = {
      imageBytes: fs.readFileSync(rasterSeed).toString("base64"),
      mimeType: ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg",
    };
  }

  let operation = await ai.models.generateVideos({
    model,
    prompt: req.prompt,
    image: imageParam,
    config: {
      aspectRatio: aspect,
      numberOfVideos: 1,
    },
  });

  // Poll until complete (up to 5 minutes)
  const started = Date.now();
  while (!operation.done) {
    if (Date.now() - started > 5 * 60 * 1000) {
      throw new Error(`Video generation timed out after 5 minutes (${model}).`);
    }
    await new Promise((r) => setTimeout(r, 8000));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const videoFile = operation.response?.generatedVideos?.[0]?.video;
  if (!videoFile) {
    throw new Error(`Gemini/Veo (${model}) completed without returning a video.`);
  }

  if (videoFile.videoBytes) {
    fs.writeFileSync(req.outputAbsPath, Buffer.from(videoFile.videoBytes, "base64"));
  } else if (videoFile.uri) {
    const apiKey = settings.gemini.apiKey || process.env.GEMINI_API_KEY || "";
    const sep = videoFile.uri.includes("?") ? "&" : "?";
    const resp = await fetch(`${videoFile.uri}${sep}key=${encodeURIComponent(apiKey)}`);
    if (!resp.ok) throw new Error(`Failed to download Veo video: ${resp.status}`);
    fs.writeFileSync(req.outputAbsPath, Buffer.from(await resp.arrayBuffer()));
  } else {
    throw new Error("Veo response had neither videoBytes nor download URI.");
  }

  return { absPath: req.outputAbsPath, providerUsed: `gemini:${model}` };
}

export async function geminiGenerateSpeech(
  settings: StudioSettings,
  req: TtsGenRequest
): Promise<MediaGenResult> {
  const ai = createClient(settings);
  const model = settings.gemini.ttsModel || "gemini-2.5-flash-preview-tts";
  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: req.text }] }],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: req.voiceId || "Kore" },
        },
      },
    },
  });

  const part = response.candidates?.[0]?.content?.parts?.[0];
  const audioBase64 = part?.inlineData?.data;
  if (!audioBase64) {
    throw new Error(`Gemini TTS (${model}) returned no audio data.`);
  }
  fs.writeFileSync(req.outputAbsPath, Buffer.from(audioBase64, "base64"));
  return { absPath: req.outputAbsPath, providerUsed: `gemini:${model}` };
}
