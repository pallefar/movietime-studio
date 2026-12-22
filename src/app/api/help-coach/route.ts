import { NextResponse } from "next/server";
import { getSettings } from "@/lib/db";
import { resolveProviderReadiness } from "@/lib/external-api-runner";
import {
  buildCoachPlan,
  type CoachAssetMode,
  type CoachOutputPreference,
  type CoachPlan,
  deleteCoachRun,
  findCoachCodexBin,
  getCoachRun,
  HARD_SAFETY_BLOCK_RE,
  listCoachRuns,
  probeCompanionHealth,
  probeOllamaStatus,
  SafetyBlockError,
  startCoachAgentRun,
  startCoachExecution,
} from "@/lib/help-coach-engine";
import { listInstalledModels, loadActiveProjectLoras } from "@/lib/lora-store";
import { STUDIO_TOOLS_MCP } from "@/lib/studio-tools";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "default";
    const runId = searchParams.get("runId") || "";

    const [settings, companion, ollama] = await Promise.all([
      getSettings(),
      probeCompanionHealth(),
      probeOllamaStatus(),
    ]);
    const readiness = await resolveProviderReadiness(settings);
    const installed = listInstalledModels();
    const activeLoras = loadActiveProjectLoras(projectId);

    const dsConfigured = Boolean(
      (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim()
    );

    const readinessBooleans: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(readiness)) {
      readinessBooleans[k] = Boolean(v?.configured);
    }

    return NextResponse.json({
      ok: true,
      readiness: readinessBooleans,
      companion,
      ollama,
      codexAvailable: Boolean(findCoachCodexBin()),
      deepseekConfigured: dsConfigured,
      installedLorasCount: installed.length,
      activeLorasCount: activeLoras.filter((l) => l.enabled).length,
      mcpServer: {
        endpoint: "/api/mcp",
        toolsCount: STUDIO_TOOLS_MCP.length,
      },
      runs: listCoachRuns(projectId),
      run: runId ? getCoachRun(projectId, runId) : null,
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
      action: "plan" | "execute" | "agent_run" | "delete_run";
      projectId?: string;
      userGoal?: string;
      backend?: "auto" | "codex" | "deepseek" | "deepseek_r1" | "openai" | "ollama";
      assetMode?: CoachAssetMode;
      outputPreference?: CoachOutputPreference;
      durationSec?: number;
      ageVerified18Plus?: boolean;
      nsfwRequested?: boolean;
      plan?: CoachPlan;
      runId?: string;
    };

    const projectId = body.projectId || "default";

    if (body.action === "plan") {
      try {
        const plan = await buildCoachPlan({
          projectId,
          userGoal: body.userGoal || "",
          assetMode: body.assetMode,
          outputPreference: body.outputPreference,
          durationSec: body.durationSec,
          ageVerified18Plus: body.ageVerified18Plus,
          nsfwRequested: body.nsfwRequested,
        });
        return NextResponse.json({
          ok: true,
          plan,
          requiresAgeVerification: Boolean(plan.requiresAgeVerification),
        });
      } catch (err) {
        if (err instanceof SafetyBlockError) {
          return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
        }
        throw err;
      }
    }

    if (body.action === "execute") {
      const plan = body.plan;
      if (!plan) {
        return NextResponse.json({ ok: false, error: "Execution requires a valid CoachPlan." }, { status: 400 });
      }
      if (
        HARD_SAFETY_BLOCK_RE.test(plan.userGoal || "") ||
        HARD_SAFETY_BLOCK_RE.test(plan.positivePrompt || "")
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "Blocked by mandatory safety policy: minor/underage and non-consensual content are strictly prohibited.",
          },
          { status: 400 }
        );
      }
      if (plan.isNsfw && body.ageVerified18Plus !== true) {
        return NextResponse.json(
          { ok: false, error: "18+ age verification is required before executing NSFW workflows." },
          { status: 403 }
        );
      }
      const run = startCoachExecution({
        projectId,
        plan,
        ageVerified18Plus: body.ageVerified18Plus === true,
      });
      return NextResponse.json({ ok: true, run });
    }

    if (body.action === "agent_run") {
      try {
        const run = await startCoachAgentRun({
          projectId,
          userGoal: body.userGoal || "",
          backend: body.backend || "auto",
          ageVerified18Plus: body.ageVerified18Plus === true,
          nsfwRequested: body.nsfwRequested,
        });
        return NextResponse.json({ ok: true, run });
      } catch (err) {
        if (err instanceof SafetyBlockError) {
          return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
        }
        const msg = err instanceof Error ? err.message : String(err);
        if (/age verification/i.test(msg)) {
          return NextResponse.json({ ok: false, error: msg }, { status: 403 });
        }
        throw err;
      }
    }

    if (body.action === "delete_run" && body.runId) {
      const runs = deleteCoachRun(projectId, body.runId);
      return NextResponse.json({ ok: true, runs });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
