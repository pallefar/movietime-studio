import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getSettings } from "@/lib/db";

export async function POST() {
  try {
    const settings = await getSettings();
    const apiKey = settings.gemini.apiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Genie 4 Live World requires a paid-tier Gemini API key. Add it in MCP & Models Settings (or set GEMINI_API_KEY).",
        },
        { status: 400 }
      );
    }

    const serverAi = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interactions = (serverAi as any).interactions;
    if (!interactions?.create || !interactions?.authTokens?.create) {
      return NextResponse.json(
        {
          error:
            "Installed @google/genai SDK does not expose interactions.authTokens yet. Upgrade to @google/genai >= 3.5.0 when available on npm.",
        },
        { status: 501 }
      );
    }

    const interaction = await interactions.create(
      { model: "models/genie-4", api_version: "v1beta" },
      { timeout_ms: 30_000 }
    );

    try {
      const tokenResp = await interactions.authTokens.create(
        interaction.id,
        { api_version: "v1beta" },
        { timeout_ms: 30_000 }
      );
      return NextResponse.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
      });
    } catch (err) {
      await interactions
        .cancel(interaction.id, { api_version: "v1beta" }, { timeout_ms: 15_000 })
        .catch(() => {});
      throw err;
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to start Genie 4 Live World session",
      },
      { status: 500 }
    );
  }
}
