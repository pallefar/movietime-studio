import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { compileShotContinuity } from "@/lib/continuity";
import {
  clearEpisodeScenes,
  getProject,
  getProjectBundle,
  listChapters,
  listCharacters,
  listEpisodes,
  listLocations,
  listProps,
  upsertEpisode,
  upsertScene,
  upsertShot,
} from "@/lib/db";
import type { CameraMove, DialogueLine, Shot, ShotType } from "@/lib/types";

const SHOT_CYCLE: ShotType[] = ["Wide", "Medium", "Close-Up", "Tracking", "Over-the-Shoulder"];
const MOVE_CYCLE: CameraMove[] = ["Slow Pan", "Push In", "Dolly Track", "Crane", "Pull Out"];

export type ExpansionPacingMode = "unabridged" | "feature" | "summary";

function cleanProse(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/**
 * Splits a full book chapter into sequential cinematic beats with ZERO dropped text
 * in "unabridged" mode (~75-100 words per shot ≈ 30-42s spoken), or scaled beats
 * for "feature" (~16 beats/chapter) and "summary" (3 beats/chapter).
 */
function splitChapterIntoBeats(
  content: string,
  mode: ExpansionPacingMode,
  customBeatsPerChapter?: number
): string[] {
  const clean = cleanProse(content);
  const paragraphs = clean
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 25);

  if (paragraphs.length === 0) {
    return clean ? [clean] : [];
  }

  if (mode === "summary") {
    const maxBeats = Math.max(2, Math.min(8, customBeatsPerChapter || 3));
    const targetBeats = Math.max(2, Math.min(maxBeats, Math.ceil(paragraphs.length / 2)));
    const perBeat = Math.max(1, Math.ceil(paragraphs.length / targetBeats));
    const beats: string[] = [];
    for (let i = 0; i < paragraphs.length; i += perBeat) {
      const chunk = paragraphs.slice(i, i + perBeat).join(" ");
      const sentences = chunk.split(/(?<=[.!?])\s+/).filter(Boolean);
      const picked = sentences.slice(0, 2).join(" ");
      beats.push(picked.length > 260 ? `${picked.slice(0, 257)}...` : picked);
    }
    return beats.slice(0, maxBeats);
  }

  // Target words per shot: ~85 words (~35 seconds of natural cinema narration/dialogue)
  const targetWordsPerShot = mode === "unabridged" ? 85 : 110;
  const maxWordsPerShot = mode === "unabridged" ? 115 : 140;

  // Walk through 100% of sentences across all paragraphs
  const allSentences: string[] = [];
  for (const para of paragraphs) {
    const sents = para
      .split(/(?<=[.!?]["”’']?)\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2);
    if (sents.length > 0) {
      allSentences.push(...sents);
    } else {
      allSentences.push(para);
    }
  }

  const rawBeats: string[] = [];
  let currentParts: string[] = [];
  let currentWords = 0;

  for (const sent of allSentences) {
    const w = sent.split(/\s+/).filter(Boolean).length;
    if (
      currentWords > 0 &&
      (currentWords + w > maxWordsPerShot || currentWords >= targetWordsPerShot)
    ) {
      rawBeats.push(currentParts.join(" "));
      currentParts = [sent];
      currentWords = w;
    } else {
      currentParts.push(sent);
      currentWords += w;
    }
  }
  if (currentParts.length > 0) {
    rawBeats.push(currentParts.join(" "));
  }

  if (mode === "feature" && rawBeats.length > 18) {
    // Evenly sample 18 key beats across the chapter for a tight theatrical cut
    const sampled: string[] = [];
    const step = rawBeats.length / 18;
    for (let i = 0; i < 18; i++) {
      sampled.push(rawBeats[Math.min(rawBeats.length - 1, Math.floor(i * step))]);
    }
    return sampled;
  }

  // Unabridged: 100% of the book's prose preserved sequentially
  return rawBeats;
}

/**
 * Splits a beat into Narration and Character Speaking/Acting Dialogue lines
 * so characters act and speak in their own locked voices (both direct quotes
 * and dramatic character-driven speech moments).
 */
function buildDialogueForBeat(
  beat: string,
  matchedChars: Array<{ id: string; name: string }>
): DialogueLine[] {
  const quoteRegex = /(["“][^"”]{10,320}["”])/g;
  const parts = beat.split(quoteRegex).map((p) => p.trim()).filter(Boolean);

  if (parts.length > 1 && matchedChars.length > 0) {
    const lines: DialogueLine[] = [];
    let charTurn = 0;
    for (const part of parts) {
      const isQuote =
        (part.startsWith('"') && part.endsWith('"')) ||
        (part.startsWith("“") && part.endsWith("”"));
      if (isQuote) {
        const speaker = matchedChars[charTurn % matchedChars.length];
        charTurn++;
        lines.push({
          id: uuidv4(),
          characterId: speaker.id,
          characterName: speaker.name,
          text: part.replace(/^["“]|["”]$/g, "").trim(),
        });
      } else if (part.length > 4) {
        lines.push({
          id: uuidv4(),
          characterId: undefined,
          characterName: "Narrator",
          text: part,
        });
      }
    }
    if (lines.length > 0) return lines;
  }

  // Also detect dramatic character speech/song/oath sentences even without quotation marks
  if (matchedChars.length > 0) {
    const sentences = beat.split(/(?<=[.!?])\s+/).filter(Boolean);
    const speechVerbRe =
      /\b(spoke|said|cried|answered|swore|sang|commanded|declared|whispered|called|replied|proclaimed|cursed|besought|warned)\b/i;
    const lines: DialogueLine[] = [];
    for (const sent of sentences) {
      const sentLower = sent.toLowerCase();
      const speaker = matchedChars.find((c) =>
        c.name
          .replace(/[()]/g, " ")
          .split(/\s+/)
          .some((t) => t.length >= 4 && sentLower.includes(t.toLowerCase()))
      );
      if (speaker && speechVerbRe.test(sent)) {
        lines.push({
          id: uuidv4(),
          characterId: speaker.id,
          characterName: speaker.name,
          text: sent,
        });
      } else {
        // Merge consecutive narrator sentences cleanly
        const prev = lines[lines.length - 1];
        if (prev && prev.characterName === "Narrator") {
          prev.text = `${prev.text} ${sent}`;
        } else {
          lines.push({
            id: uuidv4(),
            characterId: undefined,
            characterName: "Narrator",
            text: sent,
          });
        }
      }
    }
    if (lines.length > 0) return lines;
  }

  return [
    {
      id: uuidv4(),
      characterId: undefined,
      characterName: "Narrator",
      text: beat,
    },
  ];
}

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
    const body = (await req.json().catch(() => ({}))) as {
      episodeId?: string;
      pacingMode?: ExpansionPacingMode;
      beatsPerChapter?: number;
    };

    const pacingMode: ExpansionPacingMode =
      body.pacingMode === "summary" ||
      body.pacingMode === "feature" ||
      body.pacingMode === "unabridged"
        ? body.pacingMode
        : body.beatsPerChapter && body.beatsPerChapter <= 8
        ? "summary"
        : "unabridged";

    const [episodes, chapters, characters, locations, props] = await Promise.all([
      listEpisodes(id),
      listChapters(id),
      listCharacters(id),
      listLocations(id),
      listProps(id),
    ]);

    const targetEpisodes = body.episodeId
      ? episodes.filter((e) => e.id === body.episodeId)
      : episodes;

    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const pkg = project.seriesPackaging;
    let totalShotsCreated = 0;
    let totalEstimatedRuntimeSec = 0;

    for (const ep of targetEpisodes) {
      await clearEpisodeScenes(ep.id);
      let sceneNumber = 1;
      let shotNumber = 1;
      let epEstimatedSec = 0;

      const addShot = async (
        sceneId: string,
        opts: {
          shotType: ShotType;
          cameraMove: CameraMove;
          durationSec: number;
          actionPrompt: string;
          characterIds?: string[];
          propIds?: string[];
          locationId?: string;
          dialogue?: DialogueLine[];
          sfxPrompt?: string;
        }
      ) => {
        const draft: Shot = {
          id: uuidv4(),
          sceneId,
          episodeId: ep.id,
          projectId: id,
          shotNumber,
          shotType: opts.shotType,
          cameraMove: opts.cameraMove,
          durationSec: opts.durationSec,
          actionPrompt: opts.actionPrompt,
          compiledPrompt: "",
          characterIds: opts.characterIds || [],
          propIds: opts.propIds || [],
          locationId: opts.locationId,
          dialogue: opts.dialogue || [],
          sfxPrompt: opts.sfxPrompt || "",
          status: "storyboarded",
        };
        const compiled = compileShotContinuity({
          project,
          shot: draft,
          characters,
          locations,
          props,
        });
        draft.compiledPrompt = compiled.compiledPrompt;
        await upsertShot(draft);
        shotNumber++;
        totalShotsCreated++;
        epEstimatedSec += opts.durationSec;
      };

      // 1. Theme Intro
      if (pkg.enableThemeIntro) {
        const introDur = Math.max(4, Math.min(20, pkg.introDurationSec));
        const introScene = await upsertScene({
          id: uuidv4(),
          episodeId: ep.id,
          projectId: id,
          sceneNumber: sceneNumber++,
          heading: `THEME INTRO — ${project.title.toUpperCase()} · ${ep.title.toUpperCase()}`,
          summary: `Signature opening sequence (${introDur}s).`,
          locationId: locations[0]?.id,
          mood: "Mythic opening",
          musicCue: pkg.introMusicCue,
        });
        await addShot(introScene.id, {
          shotType: "Aerial",
          cameraMove: "Crane",
          durationSec: introDur,
          actionPrompt: `[THEME INTRO] ${pkg.introVisualPrompt} Title: "${project.title} — ${ep.title}".`,
          locationId: locations[0]?.id,
          sfxPrompt: "Orchestral main theme opening swell",
        });
      }

      // 2. Full Beat-by-Beat Expansion of Every Book Chapter in this Part
      const epChapters = ep.chapterIds
        .map((cid) => chapterMap.get(cid))
        .filter((c): c is NonNullable<typeof c> => Boolean(c));

      for (const ch of epChapters) {
        const chLabel = ch.summary.slice(0, 72).replace(/\s+/g, " ");
        // Chapter Cut-Over Slate
        if (pkg.enableChapterCutOvers) {
          const cutDur = Math.max(2.5, Math.min(6, pkg.cutOverDurationSec));
          const cutScene = await upsertScene({
            id: uuidv4(),
            episodeId: ep.id,
            projectId: id,
            sceneNumber: sceneNumber++,
            heading: `CHAPTER CUT-OVER — CHAPTER ${ch.chapterIndex}: ${ch.title.toUpperCase()}`,
            summary: `Clear transition slate into Chapter ${ch.chapterIndex}.`,
            mood: "Transitional pause",
            musicCue: "Subtle transitional swell",
          });
          await addShot(cutScene.id, {
            shotType: "Wide",
            cameraMove: "Static",
            durationSec: cutDur,
            actionPrompt: `[CHAPTER CUT-OVER] ${pkg.cutOverStyle}. Title card: "CHAPTER ${ch.chapterIndex} — ${ch.title.toUpperCase()}".`,
            sfxPrompt: "Soft resonant bell and ambient swell",
          });
        }

        // Match location for this chapter
        const chLower = `${ch.title} ${ch.content.slice(0, 8000)}`.toLowerCase();
        const matchedLoc =
          locations.find((l) =>
            l.name
              .toLowerCase()
              .split(/\s+/)
              .some((w) => w.length >= 5 && chLower.includes(w))
          ) || locations[(ch.chapterIndex - 1) % Math.max(1, locations.length)];

        const beats = splitChapterIntoBeats(
          ch.content,
          pacingMode,
          body.beatsPerChapter
        );

        // Group beats into dramatic scenes of ~8 shots each so the storyboard stays structured
        const beatsPerScene = pacingMode === "summary" ? Math.max(1, beats.length) : 8;
        for (let sStart = 0; sStart < beats.length; sStart += beatsPerScene) {
          const sceneBeats = beats.slice(sStart, sStart + beatsPerScene);
          const seqIdx = Math.floor(sStart / beatsPerScene) + 1;
          const totalSeqs = Math.ceil(beats.length / beatsPerScene);

          const chapterScene = await upsertScene({
            id: uuidv4(),
            episodeId: ep.id,
            projectId: id,
            sceneNumber: sceneNumber++,
            heading:
              totalSeqs > 1
                ? `EXT./INT. ${(matchedLoc?.name || ch.title).toUpperCase()} — CH ${ch.chapterIndex} · SEQ ${seqIdx}/${totalSeqs}`
                : `EXT./INT. ${(matchedLoc?.name || ch.title).toUpperCase()} — CH ${ch.chapterIndex}`,
            summary:
              seqIdx === 1
                ? chLabel
                : `${ch.title} — Sequence ${seqIdx} of ${totalSeqs}`,
            locationId: matchedLoc?.id,
            mood: "Book-faithful cinematic sequence",
            musicCue: "Original thematic score",
          });

          for (let localIdx = 0; localIdx < sceneBeats.length; localIdx++) {
            const bIdx = sStart + localIdx;
            const beat = sceneBeats[localIdx];
            const beatLower = beat.toLowerCase();

            const matchedChars = characters.filter((c) =>
              c.name
                .replace(/[()]/g, " ")
                .split(/\s+/)
                .some((tok) => tok.length >= 4 && beatLower.includes(tok.toLowerCase()))
            );
            const matchedProps = props.filter((p) =>
              p.name
                .split(/\s+/)
                .some((tok) => tok.length >= 5 && beatLower.includes(tok.toLowerCase()))
            );

            const dialogue = buildDialogueForBeat(beat, matchedChars);
            const wordCount = beat.split(/\s+/).filter(Boolean).length;
            // Natural cinematic speaking pace: ~145 words/min (~0.415s/word) + 1.2s breathing room
            const durSec = Math.max(5, Math.min(60, Math.round(wordCount * 0.42) + 1));

            const actionSnippet =
              beat.length > 260 ? `${beat.slice(0, 257)}...` : beat;

            // P6: Tag high-drama confrontations, battles, oaths, and direct speech as [HERO MOTION]
            const hasDirectSpeech = dialogue.some(
              (d) => d.characterName !== "Narrator"
            );
            const isHeroSetPiece =
              hasDirectSpeech ||
              /\b(sword|battle|dragon|glaurung|silmaril|oath|crown|duel|flame|fire|storm|ships|sea|sang|song|cursed|slain|morgoth|ungoliant|balrog|ring|throne|war)\b/i.test(
                beat
              );
            const heroPrefix = isHeroSetPiece ? "[HERO MOTION] " : "";

            await addShot(chapterScene.id, {
              shotType: SHOT_CYCLE[(bIdx + ch.chapterIndex) % SHOT_CYCLE.length],
              cameraMove: MOVE_CYCLE[(bIdx + ch.chapterIndex) % MOVE_CYCLE.length],
              durationSec: durSec,
              actionPrompt: `${heroPrefix}Cinematic live-action sequence from ${ch.title} (Beat ${bIdx + 1}/${beats.length}): ${actionSnippet}`,
              characterIds: matchedChars.map((c) => c.id),
              propIds: matchedProps.map((p) => p.id),
              locationId: matchedLoc?.id,
              dialogue,
              sfxPrompt: isHeroSetPiece
                ? "Dynamic cinematic score swell, environmental motion, and heroic foley"
                : "Atmospheric location ambience and cinematic sound design",
            });
          }
        }
      }

      // 3. Theme Outro
      if (pkg.enableThemeOutro) {
        const outroDur = Math.max(4, Math.min(20, pkg.outroDurationSec));
        const outroScene = await upsertScene({
          id: uuidv4(),
          episodeId: ep.id,
          projectId: id,
          sceneNumber: sceneNumber++,
          heading: `THEME OUTRO & CREDITS — ${ep.title.toUpperCase()}`,
          summary: `Closing theme and rolling credits (${outroDur}s).`,
          locationId: locations[0]?.id,
          mood: "Resonant closing",
          musicCue: pkg.outroMusicCue,
        });
        await addShot(outroScene.id, {
          shotType: "Aerial",
          cameraMove: "Pull Out",
          durationSec: outroDur,
          actionPrompt: `[THEME OUTRO] ${pkg.outroVisualPrompt} Closing credits: "${project.title} — ${ep.title}".`,
          locationId: locations[0]?.id,
          sfxPrompt: "Closing orchestral theme resolving gently",
        });
      }

      // Update episode targetDurationSec to reflect the actual expanded movie runtime
      await upsertEpisode({
        ...ep,
        targetDurationSec: Math.round(epEstimatedSec),
      });
      totalEstimatedRuntimeSec += epEstimatedSec;
    }

    return NextResponse.json({
      ok: true,
      pacingMode,
      episodesExpanded: targetEpisodes.length,
      totalShotsCreated,
      totalEstimatedRuntimeSec: Math.round(totalEstimatedRuntimeSec),
      bundle: await getProjectBundle(id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Expansion failed" },
      { status: 500 }
    );
  }
}
