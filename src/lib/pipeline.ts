import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import { compileShotContinuity } from "./continuity";
import {
  clearEpisodeScenes,
  clearEpisodes,
  getProject,
  getSettings,
  getShot,
  listChapters,
  listCharacters,
  listEpisodes,
  listLocations,
  listProps,
  listShots,
  upsertCharacter,
  upsertEpisode,
  upsertLocation,
  upsertProject,
  upsertProp,
  upsertScene,
  upsertShot,
} from "./db";
import { generateProxyClip, mixNarrationOverNativeVideo, probeMedia } from "./ffmpeg";
import {
  getProjectSubdir,
  resolveMediaPath,
  toRelativeMediaPath,
} from "./paths";
import {
  routeImageGeneration,
  routeSpeechGeneration,
  routeTextGeneration,
  routeVideoGeneration,
} from "./providers/router";
import type {
  CameraMove,
  CharacterAsset,
  DialogueLine,
  Episode,
  LocationAsset,
  PropAsset,
  Scene,
  Shot,
  ShotType,
} from "./types";

const VOICE_PRESETS = ["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Orus"];

function tryParseJson<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export async function generateSeriesBible(projectId: string): Promise<Episode[]> {
  const project = await getProject(projectId);
  if (!project) throw new Error("Project not found");
  const chapters = await listChapters(projectId);
  if (chapters.length === 0) {
    throw new Error("Please ingest a book with at least one chapter first.");
  }

  const chapterDigest = chapters
    .map(
      (c) =>
        `Chapter ${c.chapterIndex}: ${c.title} (${c.wordCount} words)\nSummary: ${c.summary}\nEntities: ${c.keyEntities.join(", ")}`
    )
    .join("\n\n");

  const pkg = project.seriesPackaging;
  const divisionInstruction =
    pkg.divisionMode === "one_per_chapter"
      ? `Create 1 dedicated film/episode per book chapter (${chapters.length} episodes total) so every chapter is faithfully captured without cutting story material.`
      : pkg.divisionMode === "single_feature"
        ? `Adapt the entire book as 1 unabridged full-length feature film with explicit [CHAPTER CUT-OVER] title breaks between every book chapter.`
        : `Group the book's ${chapters.length} chapters into cohesive multi-chapter feature episodes (as many episodes and as long a runtime as needed to capture the full book) with explicit [CHAPTER CUT-OVER] breaks between chapters.`;

  const aiResult = await routeTextGeneration({
    systemPrompt:
      "You are an Emmy-winning showrunner adapting a novel into a prestige cinematic movie series. Never artificially truncate runtime—let each movie/episode be as long as fit to capture all of the story. Return strict JSON.",
    userPrompt: `Adapt "${project.title}" by ${project.author || "Unknown"}.
STRUCTURE RULE: ${divisionInstruction}
PACKAGING:
- Theme Intro: ${pkg.enableThemeIntro ? `YES (${pkg.introDurationSec}s, motif: ${pkg.introVisualPrompt}, music: ${pkg.introMusicCue})` : "NO"}
- Chapter Cut-Overs: ${pkg.enableChapterCutOvers ? `YES (${pkg.cutOverDurationSec}s, style: ${pkg.cutOverStyle})` : "NO"}
- Theme Outro: ${pkg.enableThemeOutro ? `YES (${pkg.outroDurationSec}s, motif: ${pkg.outroVisualPrompt}, music: ${pkg.outroMusicCue})` : "NO"}

Return JSON:
{
  "logline": "...",
  "genre": "...",
  "visualStyleGuide": {
    "cinematography": "...",
    "colorPalette": "...",
    "lightingStyle": "...",
    "lensAndFilm": "...",
    "directorNotes": "..."
  },
  "episodes": [
    {
      "episodeNumber": 1,
      "title": "...",
      "logline": "...",
      "targetDurationSec": 1200,
      "chapterIndices": [1],
      "screenplay": "[THEME INTRO]\\n...\\n\\n[CHAPTER CUT-OVER: CHAPTER 1]\\n...\\n\\nINT. LOCATION - NIGHT\\n...\\n\\n[THEME OUTRO]\\n..."
    }
  ]
}

BOOK CHAPTERS:
${chapterDigest}`,
    jsonMode: true,
  });

  await clearEpisodes(projectId);
  const episodes: Episode[] = [];

  if (aiResult?.text) {
    const parsed = tryParseJson<{
      logline?: string;
      genre?: string;
      visualStyleGuide?: typeof project.visualStyleGuide;
      episodes?: Array<{
        episodeNumber: number;
        title: string;
        logline: string;
        targetDurationSec?: number;
        chapterIndices?: number[];
        screenplay: string;
      }>;
    }>(aiResult.text);

    if (parsed?.episodes?.length) {
      await upsertProject({
        ...project,
        logline: parsed.logline || project.logline,
        genre: parsed.genre || project.genre,
        visualStyleGuide: parsed.visualStyleGuide
          ? { ...project.visualStyleGuide, ...parsed.visualStyleGuide }
          : project.visualStyleGuide,
        stage: "bible",
        updatedAt: new Date().toISOString(),
      });

      for (let i = 0; i < parsed.episodes.length; i++) {
        const epData = parsed.episodes[i];
        const chIds = (epData.chapterIndices || [i + 1])
          .map((idx) => chapters.find((c) => c.chapterIndex === idx)?.id)
          .filter(Boolean) as string[];
        episodes.push(
          await upsertEpisode({
            id: uuidv4(),
            projectId,
            episodeNumber: epData.episodeNumber || i + 1,
            title: epData.title || `Episode ${i + 1}`,
            logline: epData.logline || "",
            targetDurationSec: epData.targetDurationSec || 25,
            chapterIds: chIds.length
              ? chIds
              : [chapters[Math.min(i, chapters.length - 1)].id],
            screenplay: epData.screenplay || "",
            status: "draft",
          })
        );
      }
      return episodes;
    }
  }

  // Deterministic full-fit book-driven fallback honoring divisionMode & Intro/Cut-Over/Outro
  const groups: Array<typeof chapters> = [];
  if (pkg.divisionMode === "single_feature") {
    groups.push(chapters);
  } else if (pkg.divisionMode === "one_per_chapter") {
    for (const ch of chapters) groups.push([ch]);
  } else {
    // story_arcs: group 2-3 chapters per feature film
    const groupSize = chapters.length <= 4 ? 1 : chapters.length <= 12 ? 2 : 3;
    for (let i = 0; i < chapters.length; i += groupSize) {
      groups.push(chapters.slice(i, i + groupSize));
    }
  }

  let epNum = 1;
  for (const slice of groups) {
    const lead = slice[0];
    const totalSliceWords = slice.reduce((sum, c) => sum + c.wordCount, 0);
    // Natural cinematic pacing: ~145 words/min + intro/outro/cut-overs, no artificial cap
    const naturalRuntimeSec = Math.round(
      Math.max(60, Math.round((totalSliceWords / 145) * 60)) +
        (pkg.enableThemeIntro ? pkg.introDurationSec : 0) +
        (pkg.enableThemeOutro ? pkg.outroDurationSec : 0) +
        (pkg.enableChapterCutOvers ? slice.length * pkg.cutOverDurationSec : 0)
    );

    const introBlock = pkg.enableThemeIntro
      ? `[THEME INTRO · ${pkg.introDurationSec}s]\nVISUAL: ${pkg.introVisualPrompt}\nMUSIC: ${pkg.introMusicCue}\nTITLE CARD: "${project.title.toUpperCase()}" — ${
          pkg.divisionMode === "single_feature"
            ? "FULL FEATURE ADAPTATION"
            : `PART ${epNum}: ${lead.title.toUpperCase()}`
        }\n\n`
      : "";

    const chapterBlocks = slice.map((ch) => {
      const entities = ch.keyEntities.slice(0, 3);
      const leadChar = (entities[0] || "PROTAGONIST").toUpperCase();
      const secondChar = (entities[1] || "COMPANION").toUpperCase();
      const excerpt = ch.content
        .replace(/\s+/g, " ")
        .split(/(?<=[.!?])\s+/)
        .slice(0, 3)
        .join(" ");
      const cutOver = pkg.enableChapterCutOvers
        ? `[CHAPTER CUT-OVER · ${pkg.cutOverDurationSec}s · ${pkg.cutOverStyle}]\nTITLE SLATE: CHAPTER ${ch.chapterIndex} — ${ch.title.toUpperCase()}\n\n`
        : "";
      return `${cutOver}EXT. ${ch.title.toUpperCase()} - CONTINUOUS\n\n${excerpt}\n\n${leadChar}\n(grounded, taking in the moment)\nEvery detail of this chapter matters.\n\n${secondChar}\nThen we follow it through to the end.`;
    });

    const outroBlock = pkg.enableThemeOutro
      ? `\n\n[THEME OUTRO · ${pkg.outroDurationSec}s]\nVISUAL: ${pkg.outroVisualPrompt}\nMUSIC: ${pkg.outroMusicCue}\nEND CREDITS: "${project.title}" — End of ${
          pkg.divisionMode === "single_feature" ? "Feature" : `Part ${epNum}`
        }.`
      : "";

    const epTitle =
      pkg.divisionMode === "single_feature"
        ? `${project.title} (Full Unabridged Feature)`
        : slice.length === 1
          ? `Chapter ${lead.chapterIndex}: ${lead.title}`
          : `Part ${epNum}: ${lead.title} – ${slice[slice.length - 1].title}`;

    episodes.push(
      await upsertEpisode({
        id: uuidv4(),
        projectId,
        episodeNumber: epNum,
        title: epTitle,
        logline: lead.summary || `Full adaptation covering ${slice.length} chapter(s) (~${Math.round(naturalRuntimeSec / 60)} min).`,
        targetDurationSec: naturalRuntimeSec,
        chapterIds: slice.map((c) => c.id),
        screenplay: `${introBlock}${chapterBlocks.join("\n\n---\n\n")}${outroBlock}`,
        status: "draft",
      })
    );
    epNum++;
  }

  await upsertProject({
    ...project,
    logline:
      project.logline ||
      `A prestige movie-series adaptation of "${project.title}", spanning ${episodes.length} episode(s).`,
    stage: "bible",
    updatedAt: new Date().toISOString(),
  });

  return episodes;
}

export async function generateContinuityBible(projectId: string): Promise<{
  characters: CharacterAsset[];
  locations: LocationAsset[];
  props: PropAsset[];
}> {
  const project = await getProject(projectId);
  if (!project) throw new Error("Project not found");
  const [chapters, episodes] = await Promise.all([
    listChapters(projectId),
    listEpisodes(projectId),
  ]);

  const contextText = [
    ...chapters
      .slice(0, 6)
      .map(
        (c) =>
          `${c.title}: ${c.summary} [Entities: ${c.keyEntities.join(", ")}]`
      ),
    ...episodes
      .slice(0, 4)
      .map((e) => `Ep ${e.episodeNumber} ${e.title}: ${e.logline}`),
  ].join("\n");

  const aiResult = await routeTextGeneration({
    systemPrompt:
      "You are a Continuity Director & Character Designer. Create locked visual Prompt DNA for characters, locations, and key props so AI video models keep them 100% consistent across episodes. Return strict JSON.",
    userPrompt: `Create a Full Continuity Bible for "${project.title}".
Return JSON:
{
  "characters": [
    { "name": "...", "role": "Lead|Supporting|Antagonist", "bio": "...", "promptDna": "detailed physical face, age, hair, build, skin, distinctive features", "wardrobe": "signature outfit", "voiceTone": "..." }
  ],
  "locations": [
    { "name": "...", "description": "...", "promptDna": "architecture, materials, atmosphere", "lightingMood": "..." }
  ],
  "props": [
    { "name": "...", "description": "...", "promptDna": "material, markings, scale" }
  ]
}

CONTEXT:
${contextText}`,
    jsonMode: true,
  });

  let charInputs: Array<{
    name: string;
    role: string;
    bio: string;
    promptDna: string;
    wardrobe: string;
    voiceTone?: string;
  }> = [];
  let locInputs: Array<{
    name: string;
    description: string;
    promptDna: string;
    lightingMood: string;
  }> = [];
  let propInputs: Array<{ name: string; description: string; promptDna: string }> =
    [];

  if (aiResult?.text) {
    const parsed = tryParseJson<{
      characters?: typeof charInputs;
      locations?: typeof locInputs;
      props?: typeof propInputs;
    }>(aiResult.text);
    if (parsed) {
      charInputs = parsed.characters || [];
      locInputs = parsed.locations || [];
      propInputs = parsed.props || [];
    }
  }

  if (charInputs.length === 0) {
    const entities = [...new Set(chapters.flatMap((c) => c.keyEntities))];
    const names =
      entities.length >= 2
        ? entities.slice(0, 4)
        : ["Elena Vance", "Marcus Thorne", "The Archivist"];
    charInputs = names.map((name, idx) => ({
      name,
      role: idx === 0 ? "Lead" : idx === 1 ? "Co-Lead" : "Supporting",
      bio: `Central figure emerging from ${project.title}.`,
      promptDna: `${name}, late 20s to early 30s, expressive eyes, sharp cinematic bone structure, consistent hair silhouette, photorealistic 35mm portrait`,
      wardrobe:
        idx === 0
          ? "Weathered dark indigo wool coat over charcoal linen shirt, subtle brass collar pin"
          : "Structured slate jacket, worn leather satchel, muted earth tones",
      voiceTone: idx === 0 ? "Warm, resolute, intimate" : "Measured, gravelly, calm",
    }));
  }
  if (locInputs.length === 0) {
    locInputs = [
      {
        name: "The Grand Observatory",
        description: "Primary dramatic nexus where the opening mystery unfolds.",
        promptDna:
          "Vaulted dark stone hall, brass astronomical rings, tall rain-streaked arched windows, volumetric dust motes",
        lightingMood: "Cool moonlight contrasting warm amber lantern practicals",
      },
      {
        name: "Old Harbor District",
        description: "Fog-drenched cobblestone streets along the waterfront.",
        promptDna:
          "Wet cobblestones reflecting sodium-vapor streetlamps, iron railings, mist rolling off dark water",
        lightingMood: "Blue-hour twilight with crisp amber rim lighting",
      },
    ];
  }
  if (propInputs.length === 0) {
    propInputs = [
      {
        name: "The Brass Astrolabe",
        description: "Recurring heirloom key to the story's central secret.",
        promptDna:
          "Hand-engraved antique brass astrolabe with faint cobalt glass inlay and worn leather strap",
      },
    ];
  }

  const contDir = getProjectSubdir(projectId, "continuity");
  const characters: CharacterAsset[] = [];
  for (let i = 0; i < charInputs.length; i++) {
    const c = charInputs[i];
    const id = uuidv4();
    const front = await routeImageGeneration({
      prompt: `${project.visualStyleGuide.cinematography}. Character turnaround sheet FRONT VIEW: ${c.promptDna}. Wardrobe: ${c.wardrobe}. Neutral studio key light.`,
      outputAbsPath: path.join(contDir, `char_${id}_front.svg`),
      aspectRatio: "16:9",
      label: `${c.name} · FRONT SHEET`,
      subtitle: c.promptDna,
      accentColor: "#38bdf8",
    });
    const threeQuarter = await routeImageGeneration({
      prompt: `${project.visualStyleGuide.cinematography}. Character turnaround sheet 3/4 ANGLE: ${c.promptDna}. Wardrobe: ${c.wardrobe}.`,
      outputAbsPath: path.join(contDir, `char_${id}_3q.svg`),
      aspectRatio: "16:9",
      label: `${c.name} · 3/4 TURNAROUND`,
      subtitle: c.wardrobe,
      accentColor: "#818cf8",
    });
    const profile = await routeImageGeneration({
      prompt: `${project.visualStyleGuide.cinematography}. Character turnaround sheet SIDE PROFILE: ${c.promptDna}.`,
      outputAbsPath: path.join(contDir, `char_${id}_profile.svg`),
      aspectRatio: "16:9",
      label: `${c.name} · PROFILE`,
      subtitle: `Voice: ${VOICE_PRESETS[i % VOICE_PRESETS.length]} · ${c.voiceTone || "Natural"}`,
      accentColor: "#c084fc",
    });
    const expressions = await routeImageGeneration({
      prompt: `${project.visualStyleGuide.cinematography}. Character expression sheet (calm, tense, determined, surprised): ${c.promptDna}.`,
      outputAbsPath: path.join(contDir, `char_${id}_expr.svg`),
      aspectRatio: "16:9",
      label: `${c.name} · EXPRESSIONS`,
      subtitle: c.bio,
      accentColor: "#34d399",
    });

    characters.push(
      await upsertCharacter({
        id,
        projectId,
        name: c.name,
        role: c.role || "Supporting",
        bio: c.bio || "",
        promptDna: c.promptDna,
        wardrobe: c.wardrobe || "",
        voiceProfile: {
          voiceId: VOICE_PRESETS[i % VOICE_PRESETS.length],
          tone: c.voiceTone || "Cinematic, natural",
          pace: "normal",
          pitch: i % 2 === 0 ? "medium" : "low",
        },
        referenceImages: {
          front: toRelativeMediaPath(front.absPath),
          threeQuarter: toRelativeMediaPath(threeQuarter.absPath),
          profile: toRelativeMediaPath(profile.absPath),
          expressions: toRelativeMediaPath(expressions.absPath),
        },
        locked: true,
      })
    );
  }

  const locations: LocationAsset[] = [];
  for (const l of locInputs) {
    const id = uuidv4();
    const img = await routeImageGeneration({
      prompt: `${project.visualStyleGuide.cinematography}. Location concept plate: ${l.promptDna}. Lighting: ${l.lightingMood}.`,
      outputAbsPath: path.join(contDir, `loc_${id}.svg`),
      aspectRatio: project.aspectRatio,
      label: `LOC · ${l.name}`,
      subtitle: l.lightingMood,
      accentColor: "#f59e0b",
    });
    locations.push(
      await upsertLocation({
        id,
        projectId,
        name: l.name,
        description: l.description,
        promptDna: l.promptDna,
        lightingMood: l.lightingMood,
        referenceImage: toRelativeMediaPath(img.absPath),
        locked: true,
      })
    );
  }

  const props: PropAsset[] = [];
  for (const p of propInputs) {
    const id = uuidv4();
    const img = await routeImageGeneration({
      prompt: `${project.visualStyleGuide.cinematography}. Hero prop studio sheet: ${p.promptDna}.`,
      outputAbsPath: path.join(contDir, `prop_${id}.svg`),
      aspectRatio: "16:9",
      label: `PROP · ${p.name}`,
      subtitle: p.promptDna,
      accentColor: "#ec4899",
    });
    props.push(
      await upsertProp({
        id,
        projectId,
        name: p.name,
        description: p.description,
        promptDna: p.promptDna,
        referenceImage: toRelativeMediaPath(img.absPath),
        locked: true,
      })
    );
  }

  await upsertProject({
    ...project,
    stage: "continuity",
    updatedAt: new Date().toISOString(),
  });

  return { characters, locations, props };
}

export async function generateEpisodeStoryboard(
  projectId: string,
  episodeId: string
): Promise<{ scenes: Scene[]; shots: Shot[] }> {
  const project = await getProject(projectId);
  if (!project) throw new Error("Project not found");
  const episodes = await listEpisodes(projectId);
  const episode = episodes.find((e) => e.id === episodeId);
  if (!episode) throw new Error("Episode not found");

  const [characters, locations, props] = await Promise.all([
    listCharacters(projectId),
    listLocations(projectId),
    listProps(projectId),
  ]);

  await clearEpisodeScenes(episodeId);

  const aiResult = await routeTextGeneration({
    systemPrompt:
      "You are a Director of Photography & Storyboard Artist. Break an episode screenplay into cinematic Scenes and numbered Shots. Return strict JSON.",
    userPrompt: `Create a shot-by-shot storyboard for Episode ${episode.episodeNumber}: "${episode.title}".
Available Characters: ${characters.map((c) => c.name).join(", ") || "Protagonist"}
Available Locations: ${locations.map((l) => l.name).join(", ") || "Main Setting"}
Available Props: ${props.map((p) => p.name).join(", ") || "Key Prop"}

Return JSON:
{
  "scenes": [
    {
      "sceneNumber": 1,
      "heading": "EXT. LOCATION - NIGHT",
      "summary": "...",
      "locationName": "...",
      "mood": "...",
      "musicCue": "...",
      "shots": [
        {
          "shotType": "Wide|Medium|Close-Up|Extreme Close-Up|Over-the-Shoulder|Tracking|Aerial",
          "cameraMove": "Static|Slow Pan|Push In|Pull Out|Dolly Track|Handheld|Crane",
          "durationSec": 4,
          "actionPrompt": "...",
          "characterNames": ["..."],
          "propNames": ["..."],
          "sfxPrompt": "...",
          "dialogue": [{ "characterName": "...", "text": "..." }]
        }
      ]
    }
  ]
}

SCREENPLAY:
${episode.screenplay}`,
    jsonMode: true,
  });

  type RawScene = {
    sceneNumber: number;
    heading: string;
    summary: string;
    locationName?: string;
    mood?: string;
    musicCue?: string;
    shots: Array<{
      shotType?: ShotType;
      cameraMove?: CameraMove;
      durationSec?: number;
      actionPrompt: string;
      characterNames?: string[];
      propNames?: string[];
      sfxPrompt?: string;
      dialogue?: Array<{ characterName: string; text: string }>;
    }>;
  };

  let rawScenes: RawScene[] = [];
  if (aiResult?.text) {
    const parsed = tryParseJson<{ scenes?: RawScene[] }>(aiResult.text);
    if (parsed?.scenes?.length) rawScenes = parsed.scenes;
  }

  if (rawScenes.length === 0) {
    const lead = characters[0]?.name || "Elena";
    const coLead = characters[1]?.name || "Marcus";
    const loc1 = locations[0]?.name || "The Grand Observatory";
    const loc2 = locations[1]?.name || loc1;
    const prop1 = props[0]?.name;

    rawScenes = [
      {
        sceneNumber: 1,
        heading: `EXT. ${loc1.toUpperCase()} - DUSK`,
        summary: `Establishing atmosphere for ${episode.title}.`,
        locationName: loc1,
        mood: "Atmospheric, tense",
        musicCue: "Low cello drone with sparse piano pulses",
        shots: [
          {
            shotType: "Wide",
            cameraMove: "Slow Pan",
            durationSec: 4,
            actionPrompt: `Sweeping establishing view of ${loc1} as dusk settles and mist drifts across the foreground.`,
            characterNames: [lead],
            propNames: [],
            sfxPrompt: "Distant wind and low ambient city hum",
            dialogue: [
              {
                characterName: lead,
                text: `We have waited years for this night to arrive.`,
              },
            ],
          },
          {
            shotType: "Medium",
            cameraMove: "Push In",
            durationSec: 4,
            actionPrompt: `${lead} steps into frame beside ${coLead}, exchanging a guarded look as dramatic rim light catches their faces.`,
            characterNames: [lead, coLead],
            propNames: prop1 ? [prop1] : [],
            sfxPrompt: "Footsteps on wet stone",
            dialogue: [
              {
                characterName: coLead,
                text: `Stay close. Once we open that door, there is no turning back.`,
              },
            ],
          },
        ],
      },
      {
        sceneNumber: 2,
        heading: `INT. ${loc2.toUpperCase()} - NIGHT`,
        summary: "Turning point confrontation and discovery.",
        locationName: loc2,
        mood: "Suspenseful, revelatory",
        musicCue: "Swelling strings with subtle percussive heartbeat",
        shots: [
          {
            shotType: "Close-Up",
            cameraMove: "Static",
            durationSec: 4,
            actionPrompt: `Intimate close-up of ${lead} examining ${prop1 || "the ancient clue"} under warm flickering practical light.`,
            characterNames: [lead],
            propNames: prop1 ? [prop1] : [],
            sfxPrompt: "Subtle metallic click and quiet breathing",
            dialogue: [
              {
                characterName: lead,
                text: `It was never a myth. Every word in the book was a map.`,
              },
            ],
          },
          {
            shotType: "Tracking",
            cameraMove: "Dolly Track",
            durationSec: 4,
            actionPrompt: `Camera tracks ${lead} and ${coLead} striding toward the illuminated archway as the next chapter begins.`,
            characterNames: [lead, coLead],
            propNames: [],
            sfxPrompt: "Heavy wooden doors groaning open",
            dialogue: [],
          },
        ],
      },
    ];
  }

  // Inject Theme Intro, Chapter Cut-Overs, and Theme Outro into the storyboard automatically
  const pkg = project.seriesPackaging;
  const packagedScenes: RawScene[] = [];

  if (pkg.enableThemeIntro) {
    packagedScenes.push({
      sceneNumber: 0,
      heading: `THEME INTRO — ${project.title.toUpperCase()} · ${episode.title.toUpperCase()}`,
      summary: `Signature opening theme sequence (${pkg.introDurationSec}s).`,
      mood: "Iconic, atmospheric opening",
      musicCue: pkg.introMusicCue,
      shots: [
        {
          shotType: "Aerial",
          cameraMove: "Slow Pan",
          durationSec: Math.max(3, Math.min(20, pkg.introDurationSec)),
          actionPrompt: `[THEME INTRO] ${pkg.introVisualPrompt} Title reveal: "${project.title} — ${episode.title}".`,
          characterNames: [],
          propNames: [],
          sfxPrompt: "Cinematic opening swell and atmospheric resonance",
          dialogue: [],
        },
      ],
    });
  }

  rawScenes.forEach((sc, idx) => {
    if (pkg.enableChapterCutOvers && idx > 0) {
      packagedScenes.push({
        sceneNumber: idx * 10,
        heading: `CHAPTER CUT-OVER — ${sc.heading}`,
        summary: `Clear transition slate into ${sc.heading} (${pkg.cutOverDurationSec}s).`,
        mood: "Transitional pause",
        musicCue: "Subtle transitional swell",
        shots: [
          {
            shotType: "Wide",
            cameraMove: "Static",
            durationSec: Math.max(2, Math.min(8, pkg.cutOverDurationSec)),
            actionPrompt: `[CHAPTER CUT-OVER] ${pkg.cutOverStyle}. Clean chapter title card introducing "${sc.heading}".`,
            characterNames: [],
            propNames: [],
            sfxPrompt: "Soft fade-to-black resonant chime",
            dialogue: [],
          },
        ],
      });
    }
    packagedScenes.push(sc);
  });

  if (pkg.enableThemeOutro) {
    packagedScenes.push({
      sceneNumber: 999,
      heading: `THEME OUTRO & CREDITS — ${episode.title.toUpperCase()}`,
      summary: `Closing theme and end credits (${pkg.outroDurationSec}s).`,
      mood: "Resonant, reflective closing",
      musicCue: pkg.outroMusicCue,
      shots: [
        {
          shotType: "Wide",
          cameraMove: "Pull Out",
          durationSec: Math.max(3, Math.min(20, pkg.outroDurationSec)),
          actionPrompt: `[THEME OUTRO] ${pkg.outroVisualPrompt} Closing credits for "${project.title} — ${episode.title}".`,
          characterNames: [],
          propNames: [],
          sfxPrompt: "Closing orchestral theme resolving gently",
          dialogue: [],
        },
      ],
    });
  }

  // Renumber scenes cleanly 1..N
  const finalScenes = packagedScenes.map((s, idx) => ({
    ...s,
    sceneNumber: idx + 1,
  }));

  const sbDir = getProjectSubdir(projectId, "storyboards");
  const createdScenes: Scene[] = [];
  const createdShots: Shot[] = [];
  let globalShotNumber = 1;

  for (const rs of finalScenes) {
    const loc =
      locations.find(
        (l) => l.name.toLowerCase() === (rs.locationName || "").toLowerCase()
      ) || locations[0];

    const scene = await upsertScene({
      id: uuidv4(),
      episodeId,
      projectId,
      sceneNumber: rs.sceneNumber,
      heading: rs.heading,
      summary: rs.summary || "",
      locationId: loc?.id,
      mood: rs.mood || "Cinematic",
      musicCue: rs.musicCue || "Ambient cinematic score",
    });
    createdScenes.push(scene);

    for (const sh of rs.shots || []) {
      const charIds = (sh.characterNames || [])
        .map(
          (n) =>
            characters.find((c) => c.name.toLowerCase() === n.toLowerCase())?.id
        )
        .filter(Boolean) as string[];
      const propIds = (sh.propNames || [])
        .map(
          (n) => props.find((p) => p.name.toLowerCase() === n.toLowerCase())?.id
        )
        .filter(Boolean) as string[];

      const dialogue: DialogueLine[] = (sh.dialogue || []).map((d) => {
        const ch = characters.find(
          (c) => c.name.toLowerCase() === d.characterName.toLowerCase()
        );
        return {
          id: uuidv4(),
          characterId: ch?.id,
          characterName: d.characterName,
          text: d.text,
        };
      });

      const shotId = uuidv4();
      const draftShot: Shot = {
        id: shotId,
        sceneId: scene.id,
        episodeId,
        projectId,
        shotNumber: globalShotNumber,
        shotType: sh.shotType || "Medium",
        cameraMove: sh.cameraMove || "Static",
        durationSec: Math.max(2, Math.min(12, Number(sh.durationSec) || 4)),
        actionPrompt: sh.actionPrompt,
        compiledPrompt: "",
        characterIds: charIds,
        propIds,
        locationId: loc?.id,
        dialogue,
        sfxPrompt: sh.sfxPrompt || "",
        status: "storyboarded",
      };

      const compiled = compileShotContinuity({
        project,
        shot: draftShot,
        characters,
        locations,
        props,
      });
      draftShot.compiledPrompt = compiled.compiledPrompt;

      const sbImg = await routeImageGeneration({
        prompt: compiled.compiledPrompt,
        outputAbsPath: path.join(sbDir, `shot_${shotId}.svg`),
        aspectRatio: project.aspectRatio,
        referenceImageAbsPaths: compiled.referenceImagePaths.map(resolveMediaPath),
        label: `EP${episode.episodeNumber} · SHOT ${globalShotNumber} (${draftShot.shotType} / ${draftShot.cameraMove})`,
        subtitle: draftShot.actionPrompt,
      });
      draftShot.storyboardImagePath = toRelativeMediaPath(sbImg.absPath);

      createdShots.push(await upsertShot(draftShot));
      globalShotNumber++;
    }
  }

  await upsertProject({
    ...project,
    stage: "storyboard",
    updatedAt: new Date().toISOString(),
  });

  return { scenes: createdScenes, shots: createdShots };
}

export async function produceShotAssets(
  projectId: string,
  shotId: string
): Promise<Shot> {
  const project = await getProject(projectId);
  if (!project) throw new Error("Project not found");
  const shot = await getShot(shotId);
  if (!shot) throw new Error("Shot not found");

  const [characters, locations, props] = await Promise.all([
    listCharacters(projectId),
    listLocations(projectId),
    listProps(projectId),
  ]);

  const compiled = compileShotContinuity({
    project,
    shot,
    characters,
    locations,
    props,
  });

  await upsertShot({
    ...shot,
    compiledPrompt: compiled.compiledPrompt,
    status: "rendering",
    error: undefined,
  });

  try {
    const videosDir = getProjectSubdir(projectId, "videos");
    const proxiesDir = getProjectSubdir(projectId, "proxies");
    const audioDir = getProjectSubdir(projectId, "audio");

    // 1. Render spoken dialogue / narration FIRST so we know the exact natural runtime
    const updatedDialogue: DialogueLine[] = [];
    let totalDialogueSec = 0;
    for (const line of shot.dialogue) {
      const char = characters.find(
        (c) =>
          c.id === line.characterId ||
          c.name.toLowerCase() === line.characterName.toLowerCase()
      );
      const voiceId = char?.voiceProfile?.voiceId || "Orus";
      const ttsAbsPath = path.join(audioDir, `dlg_${line.id}.wav`);
      const ttsRes = await routeSpeechGeneration({
        text: line.text,
        voiceId,
        tone: char?.voiceProfile?.tone,
        outputAbsPath: ttsAbsPath,
      });
      const audioProbe = await probeMedia(ttsRes.absPath).catch(() => ({
        durationSec: ttsRes.durationSec || 2.5,
      }));
      const lineDur = Number(
        (audioProbe.durationSec || ttsRes.durationSec || 2.5).toFixed(2)
      );
      totalDialogueSec += lineDur + 0.25;
      updatedDialogue.push({
        ...line,
        audioPath: toRelativeMediaPath(ttsRes.absPath),
        durationSec: lineDur,
      });
    }

    // 2. Match video duration TIGHTLY to the real spoken performance (zero dead silence tails!)
    // Narrator-only beats add +0.5s breathing room; character acting/dialogue beats add +1.5s
    // (or the director's custom motionControl.actionPadSec for visual acting holds).
    const hasCharacterSpeaking = updatedDialogue.some(
      (d) => d.characterName !== "Narrator"
    );
    const defaultPadSec = hasCharacterSpeaking ? 1.5 : 0.5;
    const padSec =
      typeof shot.motionControl?.actionPadSec === "number"
        ? Math.max(0, Math.min(10, shot.motionControl.actionPadSec))
        : defaultPadSec;
    const syncedDurationSec =
      totalDialogueSec > 0
        ? Number((totalDialogueSec + padSec).toFixed(2))
        : shot.durationSec;

    // Build ordered raster reference candidates: shot's matched chars/locs first,
    // then fallback to project's locked 65mm location/cast plates so NO narrative shot is blank
    const rasterLocFallbacks = locations
      .map((l) => l.referenceImage)
      .filter((p): p is string => Boolean(p && /\.(jpe?g|png|webp)$/i.test(p)));
    const rotatedFallback =
      rasterLocFallbacks.length > 0
        ? [rasterLocFallbacks[shot.shotNumber % rasterLocFallbacks.length]]
        : [];
    const orderedRefAbsPaths = [
      ...compiled.referenceImagePaths,
      ...rotatedFallback,
    ].map(resolveMediaPath);

    const dialogueAudioAbsPaths = updatedDialogue
      .map((d) => d.audioPath)
      .filter((p): p is string => Boolean(p))
      .map(resolveMediaPath);

    // Map each dialogue line to its speaker's locked character portrait for Vivix-A1 multi-speaker lip-sync
    const charById = new Map(characters.map((c) => [c.id, c]));
    const charByName = new Map(characters.map((c) => [c.name.toLowerCase(), c]));
    const speakerFrameAbsPaths = updatedDialogue
      .filter((d) => Boolean(d.audioPath))
      .map((d) => {
        const c =
          (d.characterId ? charById.get(d.characterId) : undefined) ||
          charByName.get(String(d.characterName || "").toLowerCase());
        const rel =
          c?.referenceImages?.front ||
          c?.referenceImages?.threeQuarter ||
          c?.referenceImages?.fullBody ||
          "";
        return rel ? resolveMediaPath(rel) : "";
      });

    const videoAbsPath = path.join(videosDir, `shot_${shot.id}.mp4`);
    const videoRes = await routeVideoGeneration({
      prompt: compiled.compiledPrompt,
      outputAbsPath: videoAbsPath,
      durationSec: syncedDurationSec,
      aspectRatio: project.aspectRatio,
      referenceImageAbsPaths: orderedRefAbsPaths,
      speakerFrameAbsPaths,
      storyboardImageAbsPath: shot.storyboardImagePath
        ? resolveMediaPath(shot.storyboardImagePath)
        : undefined,
      keyframeImageAbsPaths: (shot.keyframes || [])
        .map((k) => k.imagePath)
        .filter((p): p is string => Boolean(p))
        .map(resolveMediaPath),
      keyframePrompts: (shot.keyframes || []).map((k) => k.prompt || ""),
      dialogueAudioAbsPaths,
      motionControl: shot.motionControl,
      shotIndex: shot.shotNumber,
      cameraMove: shot.cameraMove,
    });

    // Clean Audio/Video Sync for Native-Audio AI Video Engines (Vivix W1.2 / MiniMax H3 / Veo 3):
    // - Vivix A1 already lip-syncs directly to our locked canon WAVs -> keep audio intact!
    // - If lipSyncMode === "dialogue", keep native lip-synced character speech intact.
    // - For Vivix W1.2 narration, honor vivix.audioBlendMode ("replace_with_canon" strips native speech
    //   completely so zero double-narrator clash can occur; "duck_native_ambience" ducks SFX to -31 LUFS).
    const studioSettings = await getSettings();
    const isVivixW1 = videoRes.providerUsed.startsWith("vivix_w1:");
    const isVivixA1 = videoRes.providerUsed.startsWith("vivix_a1:");
    const isNativeAudioVideo =
      isVivixW1 ||
      videoRes.providerUsed.startsWith("local_ltx:") ||
      videoRes.providerUsed.startsWith("local_h3:") ||
      videoRes.providerUsed.startsWith("minimax_h3:") ||
      videoRes.providerUsed.startsWith("gemini:");
    const isOffscreenNarration =
      (shot.motionControl?.lipSyncMode || "narrator_offscreen") !== "dialogue";
    const vivixBlend = studioSettings.vivix?.audioBlendMode || "replace_with_canon";
    if (
      !isVivixA1 &&
      isNativeAudioVideo &&
      isOffscreenNarration &&
      dialogueAudioAbsPaths.length > 0 &&
      !(isVivixW1 && vivixBlend === "keep_native")
    ) {
      await mixNarrationOverNativeVideo({
        videoAbsPath: videoRes.absPath,
        dialogueWavAbsPaths: dialogueAudioAbsPaths,
        outputAbsPath: videoRes.absPath,
        replaceNativeAudio: isVivixW1 && vivixBlend === "replace_with_canon",
      }).catch(() => {
        // If native clip had no audio stream, keep video as-is
      });
    }

    const proxyAbsPath = path.join(proxiesDir, `proxy_${shot.id}.mp4`);
    await generateProxyClip(videoRes.absPath, proxyAbsPath);
    const probed = await probeMedia(videoRes.absPath).catch(() => ({
      durationSec: syncedDurationSec,
    }));

    const finished = await upsertShot({
      ...shot,
      compiledPrompt: compiled.compiledPrompt,
      durationSec: Number(
        (probed.durationSec || syncedDurationSec).toFixed(2)
      ),
      videoPath: toRelativeMediaPath(videoRes.absPath),
      proxyPath: toRelativeMediaPath(proxyAbsPath),
      dialogue: updatedDialogue,
      status: "ready",
      error: undefined,
    });

    await upsertProject({
      ...project,
      stage: "production",
      updatedAt: new Date().toISOString(),
    });

    return finished;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return await upsertShot({
      ...shot,
      status: "failed",
      error: message,
    });
  }
}

export async function produceEpisodeAssets(
  projectId: string,
  episodeId: string
): Promise<Shot[]> {
  const shots = await listShots(projectId, episodeId);
  const results: Shot[] = [];
  for (const shot of shots) {
    results.push(await produceShotAssets(projectId, shot.id));
  }
  return results;
}
