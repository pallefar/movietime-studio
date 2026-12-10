import path from "node:path";
import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import {
  createAgentJob,
  getProject,
  getProjectBundle,
  getSettings,
  listCharacters,
  upsertCharacter,
} from "@/lib/db";
import type { AgentJobType } from "@/lib/types";
import { getProjectSubdir, toRelativeMediaPath } from "@/lib/paths";
import {
  generateContinuityBible,
  generateEpisodeStoryboard,
  generateSeriesBible,
  produceEpisodeAssets,
  produceShotAssets,
} from "@/lib/pipeline";
import { routeImageGeneration } from "@/lib/providers/router";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      action:
        | "generate_bible"
        | "generate_continuity"
        | "generate_storyboard"
        | "produce_shot"
        | "produce_episode"
        | "regenerate_character_sheet"
        | "queue_for_antigravity";
      episodeId?: string;
      shotId?: string;
      characterId?: string;
      angle?:
        | "front"
        | "threeQuarter"
        | "profile"
        | "expressions"
        | "fullBody"
        | "actionPose";
      jobType?: AgentJobType;
      prompt?: string;
    };

    const settings = await getSettings();

    const queueJob = async (
      jobType: AgentJobType,
      prompt: string,
      targetId?: string,
      payload: Record<string, unknown> = {}
    ) => {
      const now = new Date().toISOString();
      await createAgentJob({
        id: uuidv4(),
        projectId: id,
        jobType,
        targetId,
        status: "pending",
        prompt,
        payload,
        createdAt: now,
        updatedAt: now,
      });
    };

    if (body.action === "queue_for_antigravity") {
      await queueJob(
        body.jobType || "generate_bible",
        body.prompt || `Process ${body.jobType || "current stage"} for "${project.title}"`,
        body.episodeId || body.shotId || body.characterId,
        { episodeId: body.episodeId, shotId: body.shotId, characterId: body.characterId }
      );
      return NextResponse.json(await getProjectBundle(id));
    }

    if (body.action === "generate_bible") {
      if (settings.capabilityMap.text.provider === "antigravity") {
        await queueJob(
          "generate_bible",
          `Read all ingested chapters for project "${project.title}" (${id}) via get_project_bundle, write a cinematic Series Bible + Episode screenplays, and save via submit_series_bible.`
        );
      } else {
        await generateSeriesBible(id);
      }
    } else if (body.action === "generate_continuity") {
      if (settings.capabilityMap.text.provider === "antigravity") {
        await queueJob(
          "generate_continuity",
          `Read project "${project.title}" (${id}) via get_project_bundle, create the Full Continuity Bible (Characters with Prompt DNA/Wardrobe/Voice, Locations, Props) via submit_continuity_bible, and generate visual reference sheets via attach_generated_media.`
        );
      } else {
        await generateContinuityBible(id);
      }
    } else if (body.action === "generate_storyboard") {
      if (!body.episodeId) {
        return NextResponse.json(
          { error: "episodeId is required" },
          { status: 400 }
        );
      }
      if (settings.capabilityMap.text.provider === "antigravity") {
        await queueJob(
          "generate_storyboard",
          `Read project "${project.title}" (${id}) episode ${body.episodeId}, break the screenplay into Scenes & Shots using locked Continuity DNA, save via submit_storyboard, and generate storyboard keyframe plates via attach_generated_media.`,
          body.episodeId,
          { episodeId: body.episodeId }
        );
      } else {
        await generateEpisodeStoryboard(id, body.episodeId);
      }
    } else if (body.action === "produce_shot") {
      if (!body.shotId) {
        return NextResponse.json(
          { error: "shotId is required" },
          { status: 400 }
        );
      }
      if (settings.capabilityMap.video.provider === "antigravity") {
        await queueJob(
          "produce_shot_video",
          `Produce video & audio assets for shot ${body.shotId} in project ${id} and attach via attach_generated_media.`,
          body.shotId,
          { shotId: body.shotId }
        );
      } else {
        await produceShotAssets(id, body.shotId);
      }
    } else if (body.action === "produce_episode") {
      if (!body.episodeId) {
        return NextResponse.json(
          { error: "episodeId is required" },
          { status: 400 }
        );
      }
      if (settings.capabilityMap.video.provider === "antigravity") {
        await queueJob(
          "produce_shot_video",
          `Produce all shot videos & dialogue audio for episode ${body.episodeId} in project ${id}, attach via attach_generated_media, then auto-assemble timeline via trigger_studio_action.`,
          body.episodeId,
          { episodeId: body.episodeId }
        );
      } else {
        await produceEpisodeAssets(id, body.episodeId);
      }
    } else if (body.action === "regenerate_character_sheet") {
      const chars = await listCharacters(id);
      const char = chars.find((c) => c.id === body.characterId);
      if (!char) {
        return NextResponse.json(
          { error: "Character not found" },
          { status: 404 }
        );
      }
      const angle = body.angle || "front";
      const contDir = getProjectSubdir(id, "continuity");
      const res = await routeImageGeneration({
        prompt: `${project.visualStyleGuide.cinematography}. Character turnaround sheet ${angle.toUpperCase()}: ${char.promptDna}. Wardrobe: ${char.wardrobe}.`,
        outputAbsPath: path.join(contDir, `char_${char.id}_${angle}_${Date.now()}.svg`),
        aspectRatio: "16:9",
        label: `${char.name} · ${angle.toUpperCase()}`,
        subtitle: char.promptDna,
      });
      await upsertCharacter({
        ...char,
        referenceImages: {
          ...char.referenceImages,
          [angle]: toRelativeMediaPath(res.absPath),
        },
      });
    } else {
      return NextResponse.json(
        { error: "Unknown pipeline action" },
        { status: 400 }
      );
    }

    return NextResponse.json(await getProjectBundle(id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pipeline step failed" },
      { status: 500 }
    );
  }
}
