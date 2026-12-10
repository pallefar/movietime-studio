#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import pg from "pg";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data");
const STUDIO_URL = process.env.MOVIETIME_STUDIO_URL || "http://localhost:3100";
const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://movietime:movietime@localhost:5432/movietime";

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 5 });

// Ensure agent_jobs exists even if MCP connects before the web app's first request
await pool.query(`
  CREATE TABLE IF NOT EXISTS agent_jobs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    job_type TEXT NOT NULL,
    target_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    prompt TEXT NOT NULL DEFAULT '',
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    result_json JSONB,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`).catch(() => {});

function relMediaPath(absPath) {
  return path.relative(DATA_ROOT, absPath).split(path.sep).join("/");
}

function projectSubdir(projectId, sub) {
  const dir = path.join(DATA_ROOT, "projects", projectId, sub);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const server = new McpServer({
  name: "movietime-studio",
  version: "0.1.0",
});

// 1. list_projects
server.tool(
  "list_projects",
  "List all Book-to-Movie-Series projects in MovieTime Studio.",
  {},
  async () => {
    const res = await pool.query(
      "SELECT id, title, author, genre, aspect_ratio, stage, updated_at FROM projects ORDER BY updated_at DESC"
    );
    return {
      content: [{ type: "text", text: JSON.stringify(res.rows, null, 2) }],
    };
  }
);

// 2. get_project_bundle
server.tool(
  "get_project_bundle",
  "Fetch the complete project data (chapters, episodes, characters, locations, props, scenes, shots, and pending Antigravity jobs) for a MovieTime Studio project.",
  { projectId: z.string().describe("UUID of the project") },
  async ({ projectId }) => {
    const [project, chapters, episodes, characters, locations, props, scenes, shots, jobs] =
      await Promise.all([
        pool.query("SELECT * FROM projects WHERE id = $1", [projectId]),
        pool.query(
          "SELECT id, chapter_index, title, word_count, summary, key_entities_json, LEFT(content, 4000) AS content_excerpt FROM chapters WHERE project_id = $1 ORDER BY chapter_index ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM episodes WHERE project_id = $1 ORDER BY episode_number ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM characters WHERE project_id = $1 ORDER BY name ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM locations WHERE project_id = $1 ORDER BY name ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM props WHERE project_id = $1 ORDER BY name ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM scenes WHERE project_id = $1 ORDER BY scene_number ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM shots WHERE project_id = $1 ORDER BY shot_number ASC",
          [projectId]
        ),
        pool.query(
          "SELECT * FROM agent_jobs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 50",
          [projectId]
        ),
      ]);

    if (!project.rows[0]) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "Project not found" }) }],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              project: project.rows[0],
              chapters: chapters.rows,
              episodes: episodes.rows,
              characters: characters.rows,
              locations: locations.rows,
              props: props.rows,
              scenes: scenes.rows,
              shots: shots.rows,
              agentJobs: jobs.rows,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// 3. list_pending_jobs
server.tool(
  "list_pending_jobs",
  "List all pending generation jobs queued by the MovieTime Studio web app for Antigravity to fulfill.",
  {
    projectId: z
      .string()
      .optional()
      .describe("Optional projectId to filter jobs"),
  },
  async ({ projectId }) => {
    const res = projectId
      ? await pool.query(
          "SELECT * FROM agent_jobs WHERE project_id = $1 AND status IN ('pending', 'in_progress') ORDER BY created_at ASC",
          [projectId]
        )
      : await pool.query(
          "SELECT * FROM agent_jobs WHERE status IN ('pending', 'in_progress') ORDER BY created_at ASC"
        );
    return {
      content: [{ type: "text", text: JSON.stringify(res.rows, null, 2) }],
    };
  }
);

// 4. submit_series_bible
server.tool(
  "submit_series_bible",
  "Save an Antigravity-written Series Bible (logline, genre, visualStyleGuide, and Episodes with screenplays) directly into MovieTime Studio.",
  {
    projectId: z.string(),
    jobId: z.string().optional(),
    logline: z.string(),
    genre: z.string().optional(),
    visualStyleGuide: z
      .object({
        cinematography: z.string(),
        colorPalette: z.string(),
        lightingStyle: z.string(),
        lensAndFilm: z.string(),
        directorNotes: z.string(),
      })
      .optional(),
    episodes: z.array(
      z.object({
        episodeNumber: z.number(),
        title: z.string(),
        logline: z.string(),
        targetDurationSec: z.number().default(30),
        chapterIds: z.array(z.string()).default([]),
        screenplay: z.string(),
      })
    ),
  },
  async ({ projectId, jobId, logline, genre, visualStyleGuide, episodes }) => {
    await pool.query(
      `UPDATE projects SET
         logline = $2,
         genre = COALESCE($3, genre),
         visual_style_json = COALESCE($4::jsonb, visual_style_json),
         stage = 'bible',
         updated_at = NOW()
       WHERE id = $1`,
      [
        projectId,
        logline,
        genre ?? null,
        visualStyleGuide ? JSON.stringify(visualStyleGuide) : null,
      ]
    );

    await pool.query("DELETE FROM episodes WHERE project_id = $1", [projectId]);
    const inserted = [];
    for (const ep of episodes) {
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO episodes (id, project_id, episode_number, title, logline, target_duration_sec, chapter_ids_json, screenplay, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'draft')`,
        [
          id,
          projectId,
          ep.episodeNumber,
          ep.title,
          ep.logline,
          ep.targetDurationSec,
          JSON.stringify(ep.chapterIds),
          ep.screenplay,
        ]
      );
      inserted.push({ id, episodeNumber: ep.episodeNumber, title: ep.title });
    }

    if (jobId) {
      await pool.query(
        "UPDATE agent_jobs SET status = 'completed', result_json = $2::jsonb, updated_at = NOW() WHERE id = $1",
        [jobId, JSON.stringify({ episodesCreated: inserted.length })]
      );
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ ok: true, episodes: inserted }, null, 2),
        },
      ],
    };
  }
);

// 5. submit_continuity_bible
server.tool(
  "submit_continuity_bible",
  "Save Antigravity-generated Characters (with locked Prompt DNA, Wardrobe, Voice Profiles), Locations, and Props into the project's Full Continuity Bible.",
  {
    projectId: z.string(),
    jobId: z.string().optional(),
    characters: z.array(
      z.object({
        name: z.string(),
        role: z.string().default("Supporting"),
        bio: z.string().default(""),
        promptDna: z.string(),
        wardrobe: z.string().default(""),
        voiceId: z.string().default("Kore"),
        voiceTone: z.string().default("Cinematic, natural"),
      })
    ),
    locations: z
      .array(
        z.object({
          name: z.string(),
          description: z.string().default(""),
          promptDna: z.string(),
          lightingMood: z.string().default("Cinematic lighting"),
        })
      )
      .default([]),
    props: z
      .array(
        z.object({
          name: z.string(),
          description: z.string().default(""),
          promptDna: z.string(),
        })
      )
      .default([]),
  },
  async ({ projectId, jobId, characters, locations, props }) => {
    const charIds = [];
    for (const c of characters) {
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO characters (id, project_id, name, role, bio, prompt_dna, wardrobe, voice_profile_json, reference_images_json, locked)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'{}'::jsonb,TRUE)`,
        [
          id,
          projectId,
          c.name,
          c.role,
          c.bio,
          c.promptDna,
          c.wardrobe,
          JSON.stringify({
            voiceId: c.voiceId,
            tone: c.voiceTone,
            pace: "normal",
            pitch: "medium",
          }),
        ]
      );
      charIds.push({ id, name: c.name });
    }

    const locIds = [];
    for (const l of locations) {
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO locations (id, project_id, name, description, prompt_dna, lighting_mood, locked)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE)`,
        [id, projectId, l.name, l.description, l.promptDna, l.lightingMood]
      );
      locIds.push({ id, name: l.name });
    }

    const propIds = [];
    for (const p of props) {
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO props (id, project_id, name, description, prompt_dna, locked)
         VALUES ($1,$2,$3,$4,$5,TRUE)`,
        [id, projectId, p.name, p.description, p.promptDna]
      );
      propIds.push({ id, name: p.name });
    }

    await pool.query(
      "UPDATE projects SET stage = 'continuity', updated_at = NOW() WHERE id = $1",
      [projectId]
    );

    if (jobId) {
      await pool.query(
        "UPDATE agent_jobs SET status = 'completed', result_json = $2::jsonb, updated_at = NOW() WHERE id = $1",
        [
          jobId,
          JSON.stringify({
            characters: charIds.length,
            locations: locIds.length,
            props: propIds.length,
          }),
        ]
      );
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            { ok: true, characters: charIds, locations: locIds, props: propIds },
            null,
            2
          ),
        },
      ],
    };
  }
);

// 6. submit_storyboard
server.tool(
  "submit_storyboard",
  "Save Antigravity-written Scenes and numbered Shots for an episode into MovieTime Studio.",
  {
    projectId: z.string(),
    episodeId: z.string(),
    jobId: z.string().optional(),
    scenes: z.array(
      z.object({
        sceneNumber: z.number(),
        heading: z.string(),
        summary: z.string().default(""),
        locationId: z.string().optional(),
        mood: z.string().default("Cinematic"),
        musicCue: z.string().default(""),
        shots: z.array(
          z.object({
            shotType: z.string().default("Medium"),
            cameraMove: z.string().default("Static"),
            durationSec: z.number().default(4),
            actionPrompt: z.string(),
            compiledPrompt: z.string().optional(),
            characterIds: z.array(z.string()).default([]),
            propIds: z.array(z.string()).default([]),
            sfxPrompt: z.string().default(""),
            dialogue: z
              .array(
                z.object({
                  characterId: z.string().optional(),
                  characterName: z.string(),
                  text: z.string(),
                })
              )
              .default([]),
          })
        ),
      })
    ),
  },
  async ({ projectId, episodeId, jobId, scenes }) => {
    await pool.query("DELETE FROM scenes WHERE episode_id = $1", [episodeId]);
    let shotNum = 1;
    const createdShots = [];

    for (const sc of scenes) {
      const sceneId = crypto.randomUUID();
      await pool.query(
        `INSERT INTO scenes (id, episode_id, project_id, scene_number, heading, summary, location_id, mood, music_cue)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          sceneId,
          episodeId,
          projectId,
          sc.sceneNumber,
          sc.heading,
          sc.summary,
          sc.locationId ?? null,
          sc.mood,
          sc.musicCue,
        ]
      );

      for (const sh of sc.shots) {
        const shotId = crypto.randomUUID();
        const dialogueWithIds = sh.dialogue.map((d) => ({
          id: crypto.randomUUID(),
          ...d,
        }));
        await pool.query(
          `INSERT INTO shots (
            id, scene_id, episode_id, project_id, shot_number, shot_type, camera_move,
            duration_sec, action_prompt, compiled_prompt, character_ids_json, prop_ids_json,
            location_id, dialogue_json, sfx_prompt, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14::jsonb,$15,'storyboarded')`,
          [
            shotId,
            sceneId,
            episodeId,
            projectId,
            shotNum,
            sh.shotType,
            sh.cameraMove,
            sh.durationSec,
            sh.actionPrompt,
            sh.compiledPrompt || sh.actionPrompt,
            JSON.stringify(sh.characterIds),
            JSON.stringify(sh.propIds),
            sc.locationId ?? null,
            JSON.stringify(dialogueWithIds),
            sh.sfxPrompt,
          ]
        );
        createdShots.push({ id: shotId, shotNumber: shotNum });
        shotNum++;
      }
    }

    await pool.query(
      "UPDATE projects SET stage = 'storyboard', updated_at = NOW() WHERE id = $1",
      [projectId]
    );

    if (jobId) {
      await pool.query(
        "UPDATE agent_jobs SET status = 'completed', result_json = $2::jsonb, updated_at = NOW() WHERE id = $1",
        [jobId, JSON.stringify({ shotsCreated: createdShots.length })]
      );
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ ok: true, shots: createdShots }, null, 2),
        },
      ],
    };
  }
);

// 7. attach_generated_media
server.tool(
  "attach_generated_media",
  "Copy a media file generated by Antigravity (PNG image, MP4 video, or WAV/MP3 audio) into the MovieTime Studio project folder and attach it to a Character angle, Location, Prop, or Shot.",
  {
    projectId: z.string(),
    sourceAbsPath: z
      .string()
      .describe("Absolute path to the generated image, video, or audio file"),
    targetType: z.enum([
      "character_front",
      "character_threeQuarter",
      "character_profile",
      "character_expressions",
      "character_fullBody",
      "character_actionPose",
      "location_image",
      "prop_image",
      "shot_storyboard",
      "shot_video",
    ]),
    targetId: z.string().describe("UUID of the character, location, prop, or shot"),
    jobId: z.string().optional(),
  },
  async ({ projectId, sourceAbsPath, targetType, targetId, jobId }) => {
    if (!fs.existsSync(sourceAbsPath)) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `File not found: ${sourceAbsPath}` }),
          },
        ],
        isError: true,
      };
    }

    const ext = path.extname(sourceAbsPath) || ".png";
    const sub =
      targetType === "shot_video"
        ? "videos"
        : targetType === "shot_storyboard"
          ? "storyboards"
          : "continuity";
    const destAbs = path.join(
      projectSubdir(projectId, sub),
      `${targetType}_${targetId}_${Date.now()}${ext}`
    );
    fs.copyFileSync(sourceAbsPath, destAbs);
    const rel = relMediaPath(destAbs);

    if (targetType.startsWith("character_")) {
      const angle = targetType.replace("character_", "");
      await pool.query(
        `UPDATE characters
         SET reference_images_json = jsonb_set(COALESCE(reference_images_json, '{}'::jsonb), $2::text[], to_jsonb($3::text), true)
         WHERE id = $1`,
        [targetId, `{${angle}}`, rel]
      );
    } else if (targetType === "location_image") {
      await pool.query("UPDATE locations SET reference_image = $2 WHERE id = $1", [
        targetId,
        rel,
      ]);
    } else if (targetType === "prop_image") {
      await pool.query("UPDATE props SET reference_image = $2 WHERE id = $1", [
        targetId,
        rel,
      ]);
    } else if (targetType === "shot_storyboard") {
      await pool.query(
        "UPDATE shots SET storyboard_image_path = $2 WHERE id = $1",
        [targetId, rel]
      );
    } else if (targetType === "shot_video") {
      await pool.query(
        "UPDATE shots SET video_path = $2, proxy_path = $2, status = 'ready', error = NULL WHERE id = $1",
        [targetId, rel]
      );
    }

    if (jobId) {
      await pool.query(
        "UPDATE agent_jobs SET status = 'completed', result_json = $2::jsonb, updated_at = NOW() WHERE id = $1",
        [jobId, JSON.stringify({ mediaPath: rel })]
      );
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ ok: true, mediaPath: rel }, null, 2),
        },
      ],
    };
  }
);

// 8. mark_job_status
server.tool(
  "mark_job_status",
  "Update the status of a queued Antigravity job in MovieTime Studio.",
  {
    jobId: z.string(),
    status: z.enum(["pending", "in_progress", "completed", "failed"]),
    error: z.string().optional(),
  },
  async ({ jobId, status, error }) => {
    await pool.query(
      "UPDATE agent_jobs SET status = $2, error = $3, updated_at = NOW() WHERE id = $1",
      [jobId, status, error ?? null]
    );
    return {
      content: [{ type: "text", text: JSON.stringify({ ok: true, jobId, status }) }],
    };
  }
);

// 9. trigger_studio_action
server.tool(
  "trigger_studio_action",
  "Trigger MovieTime Studio's local FFmpeg/NLE actions (auto_assemble timeline or export_episode to MP4+SRT).",
  {
    projectId: z.string(),
    episodeId: z.string(),
    action: z.enum(["auto_assemble", "export_episode"]),
    resolution: z.enum(["720p", "1080p", "4k"]).default("1080p"),
  },
  async ({ projectId, episodeId, action, resolution }) => {
    const endpoint =
      action === "auto_assemble"
        ? `${STUDIO_URL}/api/projects/${projectId}/timeline`
        : `${STUDIO_URL}/api/projects/${projectId}/export`;
    const body =
      action === "auto_assemble"
        ? { action: "auto_assemble", episodeId }
        : { episodeId, resolution, burnSubtitles: false };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      isError: !res.ok,
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
