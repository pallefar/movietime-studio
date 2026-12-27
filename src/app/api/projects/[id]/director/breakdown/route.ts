import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema } from "@/lib/db";
import type { CameraMove, ShotType } from "@/lib/types";

const requestSchema = z
  .object({
    title: z.string().max(120).trim().min(1),
    script: z.string().max(30000).trim().min(1),
  })
  .strict();

function framing(prompt: string, first: boolean): ShotType {
  if (/\bextreme[ -]close[ -]?up\b/i.test(prompt)) return "Extreme Close-Up";
  if (/\bclose[ -]?up\b/i.test(prompt)) return "Close-Up";
  if (/\bover[ -]the[ -]shoulder\b/i.test(prompt)) return "Over-the-Shoulder";
  if (/\b(aerial|overhead|bird's eye)\b/i.test(prompt)) return "Aerial";
  if (/\b(wide|establishing)\b/i.test(prompt)) return "Wide";
  if (/\btracking\b/i.test(prompt)) return "Tracking";
  if (/\bmedium\b/i.test(prompt)) return "Medium";
  return first ? "Wide" : "Medium";
}

function movement(prompt: string): CameraMove {
  if (/\b(push|dolly)[ -]in\b/i.test(prompt)) return "Push In";
  if (/\b(pull|dolly)[ -](out|back)\b/i.test(prompt)) return "Pull Out";
  if (/\bpan(ning)?\b/i.test(prompt)) return "Slow Pan";
  if (/\b(handheld|hand-held)\b/i.test(prompt)) return "Handheld";
  if (/\bcrane\b/i.test(prompt)) return "Crane";
  if (/\b(track|tracking|dolly)\b/i.test(prompt)) return "Dolly Track";
  return "Static";
}

function parseScenes(script: string) {
  type Draft = {
    heading: string;
    shots: { prompt: string; duration: number }[];
  };
  const scenes: Draft[] = [];
  let count = 0;
  let total = 0;
  for (const [index, raw] of script.split(/\r\n?|\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const heading = line.replace(/^#+/, "").trim();
      if (!heading)
        return { error: `Enter a scene heading on line ${index + 1}.` };
      if (scenes.at(-1)?.shots.length === 0)
        return { error: "Each scene needs a shot." };
      scenes.push({ heading, shots: [] });
      continue;
    }

    const prefix = line.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))s(?:\s+|$)/i);
    const duration = prefix ? Number(prefix[1]) : 4;
    if (duration < 1 || duration > 30) {
      return {
        error: `Use a duration between 1s and 30s on line ${index + 1}.`,
      };
    }
    const prompt = line.slice(prefix?.[0].length ?? 0);
    if (!prompt)
      return { error: `Enter a shot description on line ${index + 1}.` };
    if (++count > 100) return { error: "Use up to 100 shots per episode." };
    if (!scenes.length) scenes.push({ heading: "Scene 1", shots: [] });
    scenes[scenes.length - 1].shots.push({ duration, prompt });
    total += duration;
  }
  if (!count || !scenes.at(-1)?.shots.length)
    return { error: "Each scene needs a shot." };
  return { scenes, total };
}

function words(value: string) {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const input = requestSchema.safeParse(await req.json().catch(() => null));
  if (!input.success || /\0/.test(input.data.title + input.data.script)) {
    return NextResponse.json(
      {
        error:
          "Provide a title up to 120 characters and a shot list up to 30,000 characters.",
      },
      { status: 400 },
    );
  }
  const { title, script } = input.data;
  const draft = parseScenes(script);
  if (!draft.scenes)
    return NextResponse.json({ error: draft.error }, { status: 400 });

  const pool = await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize episode number allocation for concurrent additions to this project.
    const project = await client.query(
      "SELECT id FROM projects WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!project.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }
    const episode = randomUUID();
    await client.query(
      `INSERT INTO episodes (id, project_id, title, screenplay, target_duration_sec, episode_number)
       SELECT $1, $2, $3, $4, $5, COALESCE(MAX(episode_number), 0) + 1
       FROM episodes WHERE project_id = $2`,
      [episode, id, title, script, Math.round(draft.total)],
    );
    const cast = await client.query<{ id: string; name: string }>(
      "SELECT id, name FROM characters WHERE project_id=$1 ORDER BY id",
      [id],
    );
    const names = cast.rows.map((actor) => ({
      id: actor.id,
      name: words(actor.name),
    }));
    let number = 0;
    for (const [index, scene] of draft.scenes.entries()) {
      const sceneId = randomUUID();
      await client.query(
        `INSERT INTO scenes (id, episode_id, project_id, scene_number, heading)
         VALUES ($1, $2, $3, $4, $5)`,
        [sceneId, episode, id, index + 1, scene.heading],
      );
      for (const [i, { prompt, duration }] of scene.shots.entries()) {
        const text = ` ${words(prompt)} `;
        const actors = names
          .filter(({ name }) => name && text.includes(` ${name} `))
          .map(({ id }) => id);
        await client.query(
          `INSERT INTO shots (id, scene_id, episode_id, project_id, shot_number, shot_type,
             camera_move, duration_sec, action_prompt, compiled_prompt, character_ids_json)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10::jsonb)`,
          [
            randomUUID(),
            sceneId,
            episode,
            id,
            ++number,
            framing(prompt, i === 0),
            movement(prompt),
            duration,
            prompt,
            JSON.stringify(actors),
          ],
        );
      }
    }
    await client.query("UPDATE projects SET updated_at=NOW() WHERE id=$1", [
      id,
    ]);
    await client.query("COMMIT");
    return NextResponse.json({ episode }, { status: 201 });
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not save this episode." },
      { status: 500 },
    );
  } finally {
    client.release();
  }
}
