import { Pool } from "pg";
import { ensureDataDirs } from "./paths";
import type {
  AgentJob,
  Chapter,
  CharacterAsset,
  Episode,
  ExportJob,
  LocationAsset,
  MotionControlConfig,
  Project,
  ProjectBundle,
  PropAsset,
  Scene,
  Shot,
  ShotReview,
  StudioSettings,
  TimelineState,
} from "./types";

declare global {
  // eslint-disable-next-line no-var
  var __movietimePgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __movietimePgReady: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __movietimeIndexesReady: Promise<void> | undefined;
}

const DEFAULT_DATABASE_URL =
  "postgresql://movietime:movietime@localhost:5432/movietime";

function getPool(): Pool {
  if (!globalThis.__movietimePgPool) {
    ensureDataDirs();
    globalThis.__movietimePgPool = new Pool({
      connectionString: process.env.DATABASE_URL || DEFAULT_DATABASE_URL,
      max: 10,
    });
  }
  return globalThis.__movietimePgPool;
}

async function ensureIndexes(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_chapters_project_idx ON chapters(project_id, chapter_index);
    CREATE INDEX IF NOT EXISTS idx_episodes_project_num ON episodes(project_id, episode_number);
    CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);
    CREATE INDEX IF NOT EXISTS idx_locations_project ON locations(project_id);
    CREATE INDEX IF NOT EXISTS idx_props_project ON props(project_id);
    CREATE INDEX IF NOT EXISTS idx_scenes_project_ep_num ON scenes(project_id, episode_id, scene_number);
    CREATE INDEX IF NOT EXISTS idx_shots_project_ep_num ON shots(project_id, episode_id, shot_number);
    CREATE INDEX IF NOT EXISTS idx_shots_scene_num ON shots(scene_id, shot_number);
    CREATE INDEX IF NOT EXISTS idx_exports_project_created ON exports(project_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_agent_jobs_project_created ON agent_jobs(project_id, created_at DESC);
  `);
}

async function ensureSchema(): Promise<Pool> {
  const pool = getPool();
  if (!globalThis.__movietimePgReady) {
    globalThis.__movietimePgReady = initSchema(pool).catch((err) => {
      globalThis.__movietimePgReady = undefined;
      throw err;
    });
  }
  await globalThis.__movietimePgReady;
  if (!globalThis.__movietimeIndexesReady) {
    globalThis.__movietimeIndexesReady = ensureIndexes(pool).catch((err) => {
      globalThis.__movietimeIndexesReady = undefined;
      throw err;
    });
  }
  await globalThis.__movietimeIndexesReady;
  return pool;
}

async function initSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      logline TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT 'Cinematic Drama',
      aspect_ratio TEXT NOT NULL DEFAULT '16:9',
      visual_style_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      series_packaging_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      stage TEXT NOT NULL DEFAULT 'ingest',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS series_packaging_json JSONB NOT NULL DEFAULT '{}'::jsonb;

    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      chapter_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL DEFAULT '',
      key_entities_json JSONB NOT NULL DEFAULT '[]'::jsonb
    );

    CREATE TABLE IF NOT EXISTS episodes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      episode_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      logline TEXT NOT NULL DEFAULT '',
      target_duration_sec INTEGER NOT NULL DEFAULT 60,
      chapter_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      screenplay TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft'
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Supporting',
      bio TEXT NOT NULL DEFAULT '',
      prompt_dna TEXT NOT NULL DEFAULT '',
      wardrobe TEXT NOT NULL DEFAULT '',
      voice_profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      reference_images_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      locked BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      prompt_dna TEXT NOT NULL DEFAULT '',
      lighting_mood TEXT NOT NULL DEFAULT '',
      reference_image TEXT,
      locked BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS props (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      prompt_dna TEXT NOT NULL DEFAULT '',
      reference_image TEXT,
      locked BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scene_number INTEGER NOT NULL,
      heading TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      location_id TEXT,
      mood TEXT NOT NULL DEFAULT '',
      music_cue TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS shots (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      shot_number INTEGER NOT NULL,
      shot_type TEXT NOT NULL DEFAULT 'Medium',
      camera_move TEXT NOT NULL DEFAULT 'Static',
      duration_sec DOUBLE PRECISION NOT NULL DEFAULT 5,
      action_prompt TEXT NOT NULL DEFAULT '',
      compiled_prompt TEXT NOT NULL DEFAULT '',
      character_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      prop_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      location_id TEXT,
      dialogue_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      sfx_prompt TEXT NOT NULL DEFAULT '',
      storyboard_image_path TEXT,
      video_path TEXT,
      proxy_path TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      error TEXT
    );
    ALTER TABLE shots ADD COLUMN IF NOT EXISTS motion_control_json JSONB NOT NULL DEFAULT '{}'::jsonb;
    ALTER TABLE shots ADD COLUMN IF NOT EXISTS keyframes_json JSONB NOT NULL DEFAULT '[]'::jsonb;

    CREATE TABLE IF NOT EXISTS timelines (
      episode_id TEXT PRIMARY KEY REFERENCES episodes(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      state_json JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS exports (
      id TEXT PRIMARY KEY,
      episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      resolution TEXT NOT NULL DEFAULT '1080p',
      burn_subtitles BOOLEAN NOT NULL DEFAULT FALSE,
      status TEXT NOT NULL DEFAULT 'queued',
      progress INTEGER NOT NULL DEFAULT 0,
      output_path TEXT,
      srt_path TEXT,
      vtt_path TEXT,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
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

    CREATE TABLE IF NOT EXISTS shot_reviews (
      shot_id TEXT PRIMARY KEY REFERENCES shots(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      verdict TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      take_signature TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS scene_layouts (
      scene_id TEXT PRIMARY KEY REFERENCES scenes(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      folder TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_chapters_project_idx ON chapters(project_id, chapter_index);
    CREATE INDEX IF NOT EXISTS idx_episodes_project_num ON episodes(project_id, episode_number);
    CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);
    CREATE INDEX IF NOT EXISTS idx_locations_project ON locations(project_id);
    CREATE INDEX IF NOT EXISTS idx_props_project ON props(project_id);
    CREATE INDEX IF NOT EXISTS idx_scenes_project_ep_num ON scenes(project_id, episode_id, scene_number);
    CREATE INDEX IF NOT EXISTS idx_shots_project_ep_num ON shots(project_id, episode_id, shot_number);
    CREATE INDEX IF NOT EXISTS idx_shots_scene_num ON shots(scene_id, shot_number);
    CREATE INDEX IF NOT EXISTS idx_exports_project_created ON exports(project_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_agent_jobs_project_created ON agent_jobs(project_id, created_at DESC);
  `);
}

function asJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function asIso(raw: unknown): string {
  if (raw instanceof Date) return raw.toISOString();
  return String(raw || new Date().toISOString());
}

export const DEFAULT_SETTINGS: StudioSettings = {
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || "",
    textModel: "gemini-4-neon",
    imageModel: "imagen-3.0-generate-002",
    videoModel: "veo-3.0-generate-001",
    ttsModel: "gemini-2.5-flash-preview-tts",
  },
  minimax: {
    apiKey: process.env.MINIMAX_API_KEY || "",
    baseUrl: "https://api.minimax.io",
    videoModel: "MiniMax-H3",
    resolution: "768P",
  },
  externalApis: {
    falApiKey: process.env.FAL_KEY || "",
    replicateApiToken: process.env.REPLICATE_API_TOKEN || "",
    openaiApiKey: process.env.OPENAI_API_KEY || "",
    runwayApiKey: process.env.RUNWAYML_API_SECRET || "",
    klingAccessKey: process.env.KLING_ACCESS_KEY || "",
    klingSecretKey: process.env.KLING_SECRET_KEY || "",
    lumaApiKey: process.env.LUMAAI_API_KEY || "",
    higgsfieldApiKey: process.env.HIGGSFIELD_API_KEY || "",
    higgsfieldApiSecret: process.env.HIGGSFIELD_API_SECRET || "",
    elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || "",
    sunoApiKey: process.env.SUNO_API_KEY || "",
    sunoBaseUrl: process.env.SUNO_BASE_URL || "https://api.sunoapi.org",
    civitaiApiKey: process.env.CIVITAI_API_KEY || "",
    hfToken: process.env.HF_TOKEN || "",
    deepseekApiKey: process.env.DEEPSEEK_API_KEY || "",
    deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
    deepseekModel: process.env.DEEPSEEK_MODEL || "deepseek-chat",
  },
  vivix: {
    apiKey: process.env.VIVIX_API_KEY || "",
    baseUrl: "https://api.vivix.ai",
    videoModel: "vivix-w1.2",
    resolution: "1080p",
    peMode: "enhanced",
    conditioningMode: "auto",
    chainLastFrame: true,
    useA1ForDialogue: true,
    useRefAudioPacing: false,
    qaAutoRetry: true,
    audioBlendMode: "replace_with_canon",
    fallbackToLocalLtx: true,
    maxCreditsPerRun: 5000,
  },
  localMedia: {
    mfluxBin: "/Users/te451223/.local/bin/mflux-generate",
    mfluxModel: "z-image-turbo",
    mfluxQuantize: 4,
    ltxBin:
      "/Users/te451223/Downloads/movie time/local_engines/ltx-2-mlx/.venv/bin/ltx-2-mlx",
    ltxModelRepo: "dgrauet/ltx-2.3-mlx-q4",
    h3Bin: "/Users/te451223/Downloads/movie time/local_engines/h3c/h3",
    h3ModelDir: "/Users/te451223/Downloads/movie time/local_engines/MiniMax-H3",
  },
  mcpServers: [],
  capabilityMap: {
    text: { provider: "mock" },
    image: { provider: "mock" },
    video: { provider: "mock" },
    tts: { provider: "mock" },
    music: { provider: "mock" },
  },
};

export async function getSettings(): Promise<StudioSettings> {
  const pool = await ensureSchema();
  const res = await pool.query<{ value_json: unknown }>(
    "SELECT value_json FROM settings WHERE key = $1",
    ["studio_settings"]
  );
  const row = res.rows[0];
  if (!row?.value_json) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const saved = asJson<Partial<StudioSettings>>(row.value_json, {});
  return {
    gemini: { ...DEFAULT_SETTINGS.gemini, ...(saved.gemini || {}) },
    minimax: { ...DEFAULT_SETTINGS.minimax!, ...(saved.minimax || {}) },
    youtube: { apiKey: saved.youtube?.apiKey || "" },
    tripo: { apiKey: saved.tripo?.apiKey || "" },
    externalApis: {
      ...DEFAULT_SETTINGS.externalApis!,
      ...(saved.externalApis || {}),
    },
    vivix: { ...DEFAULT_SETTINGS.vivix!, ...(saved.vivix || {}) },
    localMedia: { ...DEFAULT_SETTINGS.localMedia!, ...(saved.localMedia || {}) },
    mcpServers: saved.mcpServers || [],
    capabilityMap: {
      ...DEFAULT_SETTINGS.capabilityMap,
      ...(saved.capabilityMap || {}),
    },
  };
}

export async function saveSettings(
  settings: StudioSettings
): Promise<StudioSettings> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO settings (key, value_json) VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json`,
    ["studio_settings", JSON.stringify(settings)]
  );
  return settings;
}

export const DEFAULT_SERIES_PACKAGING = {
  divisionMode: "one_per_chapter" as const,
  runtimeMode: "fit_all" as const,
  enableThemeIntro: true,
  introDurationSec: 6,
  introVisualPrompt:
    "Prestige main-title sequence: sweeping atmospheric motifs from the book's world, luminous typography reveal of the series and chapter title.",
  introMusicCue: "Signature recurring orchestral main theme with rising motif",
  enableChapterCutOvers: true,
  cutOverDurationSec: 3.5,
  cutOverStyle: "Fade to black, minimal serif chapter numeral & title slate, subtle ambient swell",
  enableThemeOutro: true,
  outroDurationSec: 8,
  outroVisualPrompt:
    "Slow contemplative closing shot drifting into dusk, transitioning cleanly into rolling end credits.",
  outroMusicCue: "Reprise of the main theme in a softer, resonant arrangement",
};

// Projects
function rowToProject(r: Record<string, unknown>): Project {
  const savedPkg = asJson<Partial<Project["seriesPackaging"]>>(
    r.series_packaging_json,
    {}
  );
  return {
    id: String(r.id),
    title: String(r.title),
    author: String(r.author || ""),
    logline: String(r.logline || ""),
    genre: String(r.genre || "Cinematic Drama"),
    aspectRatio: (r.aspect_ratio as Project["aspectRatio"]) || "16:9",
    visualStyleGuide: asJson(r.visual_style_json, {
      cinematography: "Anamorphic 35mm cinema, shallow depth of field",
      colorPalette: "Teal and warm amber with deep filmic shadows",
      lightingStyle: "Motivated dramatic chiaroscuro lighting",
      lensAndFilm: "35mm Cooke Anamorphic, subtle 35mm film grain",
      directorNotes: "Maintain grounded, emotional visual storytelling.",
    }),
    seriesPackaging: { ...DEFAULT_SERIES_PACKAGING, ...savedPkg },
    stage: (r.stage as Project["stage"]) || "ingest",
    createdAt: asIso(r.created_at),
    updatedAt: asIso(r.updated_at),
  };
}

export async function listProjects(): Promise<Project[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM projects ORDER BY updated_at DESC"
  );
  return res.rows.map(rowToProject);
}

export async function getProject(id: string): Promise<Project | null> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM projects WHERE id = $1",
    [id]
  );
  return res.rows[0] ? rowToProject(res.rows[0]) : null;
}

export async function upsertProject(project: Project): Promise<Project> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO projects (
      id, title, author, logline, genre, aspect_ratio, visual_style_json, series_packaging_json, stage, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11)
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      author = EXCLUDED.author,
      logline = EXCLUDED.logline,
      genre = EXCLUDED.genre,
      aspect_ratio = EXCLUDED.aspect_ratio,
      visual_style_json = EXCLUDED.visual_style_json,
      series_packaging_json = EXCLUDED.series_packaging_json,
      stage = EXCLUDED.stage,
      updated_at = EXCLUDED.updated_at`,
    [
      project.id,
      project.title,
      project.author,
      project.logline,
      project.genre,
      project.aspectRatio,
      JSON.stringify(project.visualStyleGuide),
      JSON.stringify(project.seriesPackaging || DEFAULT_SERIES_PACKAGING),
      project.stage,
      project.createdAt,
      project.updatedAt,
    ]
  );
  return project;
}

export async function deleteProject(id: string): Promise<void> {
  const pool = await ensureSchema();
  await pool.query("DELETE FROM projects WHERE id = $1", [id]);
}

// Chapters
export async function replaceChapters(
  projectId: string,
  chapters: Chapter[]
): Promise<void> {
  const pool = await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM chapters WHERE project_id = $1", [projectId]);
    for (const ch of chapters) {
      await client.query(
        `INSERT INTO chapters (id, project_id, chapter_index, title, content, word_count, summary, key_entities_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
        [
          ch.id,
          projectId,
          ch.chapterIndex,
          ch.title,
          ch.content,
          ch.wordCount,
          ch.summary,
          JSON.stringify(ch.keyEntities),
        ]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listChapters(projectId: string): Promise<Chapter[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM chapters WHERE project_id = $1 ORDER BY chapter_index ASC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    chapterIndex: Number(r.chapter_index),
    title: String(r.title),
    content: String(r.content),
    wordCount: Number(r.word_count),
    summary: String(r.summary || ""),
    keyEntities: asJson<string[]>(r.key_entities_json, []),
  }));
}

export async function listChaptersSummary(projectId: string): Promise<Chapter[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT id, project_id, chapter_index, title, word_count, summary, key_entities_json FROM chapters WHERE project_id = $1 ORDER BY chapter_index ASC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    chapterIndex: Number(r.chapter_index),
    title: String(r.title),
    content: "",
    wordCount: Number(r.word_count),
    summary: String(r.summary || ""),
    keyEntities: asJson<string[]>(r.key_entities_json, []),
  }));
}

// Episodes
export async function listEpisodes(projectId: string): Promise<Episode[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM episodes WHERE project_id = $1 ORDER BY episode_number ASC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    episodeNumber: Number(r.episode_number),
    title: String(r.title),
    logline: String(r.logline || ""),
    targetDurationSec: Number(r.target_duration_sec || 60),
    chapterIds: asJson<string[]>(r.chapter_ids_json, []),
    screenplay: String(r.screenplay || ""),
    status: (r.status as Episode["status"]) || "draft",
  }));
}

export async function upsertEpisode(ep: Episode): Promise<Episode> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO episodes (id, project_id, episode_number, title, logline, target_duration_sec, chapter_ids_json, screenplay, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       episode_number = EXCLUDED.episode_number,
       title = EXCLUDED.title,
       logline = EXCLUDED.logline,
       target_duration_sec = EXCLUDED.target_duration_sec,
       chapter_ids_json = EXCLUDED.chapter_ids_json,
       screenplay = EXCLUDED.screenplay,
       status = EXCLUDED.status`,
    [
      ep.id,
      ep.projectId,
      ep.episodeNumber,
      ep.title,
      ep.logline,
      Math.round(ep.targetDurationSec),
      JSON.stringify(ep.chapterIds),
      ep.screenplay,
      ep.status,
    ]
  );
  return ep;
}

export async function clearEpisodes(projectId: string): Promise<void> {
  const pool = await ensureSchema();
  await pool.query("DELETE FROM episodes WHERE project_id = $1", [projectId]);
}

// Characters
export async function listCharacters(projectId: string): Promise<CharacterAsset[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM characters WHERE project_id = $1 ORDER BY name ASC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    name: String(r.name),
    role: String(r.role || "Supporting"),
    bio: String(r.bio || ""),
    promptDna: String(r.prompt_dna || ""),
    wardrobe: String(r.wardrobe || ""),
    voiceProfile: asJson(r.voice_profile_json, {
      voiceId: "Kore",
      tone: "Natural, cinematic",
      pace: "normal" as const,
      pitch: "medium" as const,
    }),
    referenceImages: asJson(r.reference_images_json, {}),
    locked: Boolean(r.locked),
  }));
}

export async function upsertCharacter(
  ch: CharacterAsset
): Promise<CharacterAsset> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO characters (id, project_id, name, role, bio, prompt_dna, wardrobe, voice_profile_json, reference_images_json, locked)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       role = EXCLUDED.role,
       bio = EXCLUDED.bio,
       prompt_dna = EXCLUDED.prompt_dna,
       wardrobe = EXCLUDED.wardrobe,
       voice_profile_json = EXCLUDED.voice_profile_json,
       reference_images_json = EXCLUDED.reference_images_json,
       locked = EXCLUDED.locked`,
    [
      ch.id,
      ch.projectId,
      ch.name,
      ch.role,
      ch.bio,
      ch.promptDna,
      ch.wardrobe,
      JSON.stringify(ch.voiceProfile),
      JSON.stringify(ch.referenceImages),
      Boolean(ch.locked),
    ]
  );
  return ch;
}

// Locations
export async function listLocations(projectId: string): Promise<LocationAsset[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM locations WHERE project_id = $1 ORDER BY name ASC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    name: String(r.name),
    description: String(r.description || ""),
    promptDna: String(r.prompt_dna || ""),
    lightingMood: String(r.lighting_mood || ""),
    referenceImage: r.reference_image ? String(r.reference_image) : undefined,
    locked: Boolean(r.locked),
  }));
}

export async function upsertLocation(loc: LocationAsset): Promise<LocationAsset> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO locations (id, project_id, name, description, prompt_dna, lighting_mood, reference_image, locked)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       prompt_dna = EXCLUDED.prompt_dna,
       lighting_mood = EXCLUDED.lighting_mood,
       reference_image = EXCLUDED.reference_image,
       locked = EXCLUDED.locked`,
    [
      loc.id,
      loc.projectId,
      loc.name,
      loc.description,
      loc.promptDna,
      loc.lightingMood,
      loc.referenceImage ?? null,
      Boolean(loc.locked),
    ]
  );
  return loc;
}

// Props
export async function listProps(projectId: string): Promise<PropAsset[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM props WHERE project_id = $1 ORDER BY name ASC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    name: String(r.name),
    description: String(r.description || ""),
    promptDna: String(r.prompt_dna || ""),
    referenceImage: r.reference_image ? String(r.reference_image) : undefined,
    locked: Boolean(r.locked),
  }));
}

export async function upsertProp(prop: PropAsset): Promise<PropAsset> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO props (id, project_id, name, description, prompt_dna, reference_image, locked)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       prompt_dna = EXCLUDED.prompt_dna,
       reference_image = EXCLUDED.reference_image,
       locked = EXCLUDED.locked`,
    [
      prop.id,
      prop.projectId,
      prop.name,
      prop.description,
      prop.promptDna,
      prop.referenceImage ?? null,
      Boolean(prop.locked),
    ]
  );
  return prop;
}

// Scenes & Shots
export async function listScenes(
  projectId: string,
  episodeId?: string
): Promise<Scene[]> {
  const pool = await ensureSchema();
  const res = episodeId
    ? await pool.query<Record<string, unknown>>(
        "SELECT * FROM scenes WHERE project_id = $1 AND episode_id = $2 ORDER BY scene_number ASC",
        [projectId, episodeId]
      )
    : await pool.query<Record<string, unknown>>(
        "SELECT * FROM scenes WHERE project_id = $1 ORDER BY scene_number ASC",
        [projectId]
      );
  return res.rows.map((r) => ({
    id: String(r.id),
    episodeId: String(r.episode_id),
    projectId: String(r.project_id),
    sceneNumber: Number(r.scene_number),
    heading: String(r.heading),
    summary: String(r.summary || ""),
    locationId: r.location_id ? String(r.location_id) : undefined,
    mood: String(r.mood || ""),
    musicCue: String(r.music_cue || ""),
  }));
}

export async function upsertScene(scene: Scene): Promise<Scene> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO scenes (id, episode_id, project_id, scene_number, heading, summary, location_id, mood, music_cue)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       scene_number = EXCLUDED.scene_number,
       heading = EXCLUDED.heading,
       summary = EXCLUDED.summary,
       location_id = EXCLUDED.location_id,
       mood = EXCLUDED.mood,
       music_cue = EXCLUDED.music_cue`,
    [
      scene.id,
      scene.episodeId,
      scene.projectId,
      scene.sceneNumber,
      scene.heading,
      scene.summary,
      scene.locationId ?? null,
      scene.mood,
      scene.musicCue,
    ]
  );
  return scene;
}

export async function clearEpisodeScenes(episodeId: string): Promise<void> {
  const pool = await ensureSchema();
  await pool.query("DELETE FROM scenes WHERE episode_id = $1", [episodeId]);
}

function rowToShot(r: Record<string, unknown>): Shot {
  return {
    id: String(r.id),
    sceneId: String(r.scene_id),
    episodeId: String(r.episode_id),
    projectId: String(r.project_id),
    shotNumber: Number(r.shot_number),
    shotType: (r.shot_type as Shot["shotType"]) || "Medium",
    cameraMove: (r.camera_move as Shot["cameraMove"]) || "Static",
    durationSec: Number(r.duration_sec || 5),
    actionPrompt: String(r.action_prompt || ""),
    compiledPrompt: String(r.compiled_prompt || ""),
    characterIds: asJson<string[]>(r.character_ids_json, []),
    propIds: asJson<string[]>(r.prop_ids_json, []),
    locationId: r.location_id ? String(r.location_id) : undefined,
    dialogue: asJson(r.dialogue_json, []),
    motionControl:
      r.motion_control_json &&
      typeof r.motion_control_json === "object" &&
      Object.keys(r.motion_control_json as Record<string, unknown>).length > 0
        ? (r.motion_control_json as Shot["motionControl"])
        : undefined,
    keyframes: asJson<Shot["keyframes"]>(r.keyframes_json, []),
    sfxPrompt: String(r.sfx_prompt || ""),
    storyboardImagePath: r.storyboard_image_path
      ? String(r.storyboard_image_path)
      : undefined,
    videoPath: r.video_path ? String(r.video_path) : undefined,
    proxyPath: r.proxy_path ? String(r.proxy_path) : undefined,
    status: (r.status as Shot["status"]) || "pending",
    error: r.error ? String(r.error) : undefined,
  };
}

export async function listShots(
  projectId: string,
  episodeId?: string
): Promise<Shot[]> {
  const pool = await ensureSchema();
  const res = episodeId
    ? await pool.query<Record<string, unknown>>(
        "SELECT * FROM shots WHERE project_id = $1 AND episode_id = $2 ORDER BY shot_number ASC",
        [projectId, episodeId]
      )
    : await pool.query<Record<string, unknown>>(
        "SELECT * FROM shots WHERE project_id = $1 ORDER BY shot_number ASC",
        [projectId]
      );
  return res.rows.map(rowToShot);
}

export async function listShotsSlim(
  projectId: string,
  fullEpisodeId?: string
): Promise<Shot[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    `WITH target_ep AS (
       SELECT COALESCE(
         $2::text,
         (SELECT id FROM episodes WHERE project_id = $1 ORDER BY episode_number ASC LIMIT 1)
       ) AS ep_id
     )
     SELECT
       s.id, s.scene_id, s.episode_id, s.project_id, s.shot_number, s.shot_type, s.camera_move,
       s.duration_sec, s.action_prompt,
       '' AS compiled_prompt,
       s.character_ids_json, s.prop_ids_json, s.location_id, s.dialogue_json, s.sfx_prompt,
       s.storyboard_image_path, s.video_path, s.proxy_path, s.status, s.error, s.motion_control_json,
       CASE
         WHEN s.episode_id = (SELECT ep_id FROM target_ep) THEN s.keyframes_json
         ELSE '[]'::jsonb
       END AS keyframes_json
     FROM shots s
     WHERE s.project_id = $1
     ORDER BY s.shot_number ASC`,
    [projectId, fullEpisodeId ?? null]
  );
  return res.rows.map((r) => {
    const sh = rowToShot(r);
    if (sh.keyframes && sh.keyframes.length > 0) {
      sh.keyframes = sh.keyframes.map((k) => ({
        ...k,
        prompt: k.prompt && k.prompt.length > 140 ? `${k.prompt.slice(0, 140)}…` : k.prompt,
      }));
    }
    return sh;
  });
}

export async function bulkPatchShots(
  projectId: string,
  shotIds: string[],
  patch: {
    shotType?: Shot["shotType"];
    cameraMove?: Shot["cameraMove"];
    status?: Shot["status"];
    motionControl?: Partial<MotionControlConfig>;
  }
): Promise<Shot[]> {
  if (!shotIds || shotIds.length === 0) return [];
  const pool = await ensureSchema();
  const mcJson =
    patch.motionControl && Object.keys(patch.motionControl).length > 0
      ? JSON.stringify(patch.motionControl)
      : null;
  const res = await pool.query<Record<string, unknown>>(
    `UPDATE shots
     SET shot_type = COALESCE($3, shot_type),
         camera_move = COALESCE($4, camera_move),
         status = COALESCE($5, status),
         motion_control_json = CASE
           WHEN $6::jsonb IS NULL THEN motion_control_json
           ELSE COALESCE(motion_control_json, '{}'::jsonb) || $6::jsonb
         END
     WHERE project_id = $1 AND id = ANY($2::text[])
     RETURNING *`,
    [
      projectId,
      shotIds,
      patch.shotType ?? null,
      patch.cameraMove ?? null,
      patch.status ?? null,
      mcJson,
    ]
  );
  return res.rows.map(rowToShot);
}

export async function getShot(id: string): Promise<Shot | null> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM shots WHERE id = $1",
    [id]
  );
  return res.rows[0] ? rowToShot(res.rows[0]) : null;
}

export async function upsertShot(shot: Shot): Promise<Shot> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO shots (
      id, scene_id, episode_id, project_id, shot_number, shot_type, camera_move,
      duration_sec, action_prompt, compiled_prompt, character_ids_json, prop_ids_json,
      location_id, dialogue_json, sfx_prompt, storyboard_image_path, video_path, proxy_path,
      status, error, motion_control_json, keyframes_json
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14::jsonb,$15,$16,$17,$18,$19,$20,$21::jsonb,$22::jsonb)
    ON CONFLICT (id) DO UPDATE SET
      shot_number = EXCLUDED.shot_number,
      shot_type = EXCLUDED.shot_type,
      camera_move = EXCLUDED.camera_move,
      duration_sec = EXCLUDED.duration_sec,
      action_prompt = EXCLUDED.action_prompt,
      compiled_prompt = EXCLUDED.compiled_prompt,
      character_ids_json = EXCLUDED.character_ids_json,
      prop_ids_json = EXCLUDED.prop_ids_json,
      location_id = EXCLUDED.location_id,
      dialogue_json = EXCLUDED.dialogue_json,
      sfx_prompt = EXCLUDED.sfx_prompt,
      storyboard_image_path = EXCLUDED.storyboard_image_path,
      video_path = EXCLUDED.video_path,
      proxy_path = EXCLUDED.proxy_path,
      status = EXCLUDED.status,
      error = EXCLUDED.error,
      motion_control_json = EXCLUDED.motion_control_json,
      keyframes_json = EXCLUDED.keyframes_json`,
    [
      shot.id,
      shot.sceneId,
      shot.episodeId,
      shot.projectId,
      shot.shotNumber,
      shot.shotType,
      shot.cameraMove,
      shot.durationSec,
      shot.actionPrompt,
      shot.compiledPrompt,
      JSON.stringify(shot.characterIds),
      JSON.stringify(shot.propIds),
      shot.locationId ?? null,
      JSON.stringify(shot.dialogue),
      shot.sfxPrompt,
      shot.storyboardImagePath ?? null,
      shot.videoPath ?? null,
      shot.proxyPath ?? null,
      shot.status,
      shot.error ?? null,
      JSON.stringify(shot.motionControl || {}),
      JSON.stringify(shot.keyframes || []),
    ]
  );
  return shot;
}

// Production board: director's verdicts and the 3D layout chosen for each scene
export async function listShotReviews(projectId: string): Promise<ShotReview[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM shot_reviews WHERE project_id = $1",
    [projectId]
  );
  return res.rows.map((r) => ({
    shotId: String(r.shot_id),
    verdict: r.verdict as ShotReview["verdict"],
    note: String(r.note || ""),
    takeSignature: String(r.take_signature || ""),
    updatedAt: asIso(r.updated_at),
  }));
}

export async function saveShotReview(
  projectId: string,
  review: Omit<ShotReview, "updatedAt">
): Promise<void> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO shot_reviews (shot_id, project_id, verdict, note, take_signature)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (shot_id) DO UPDATE SET
       verdict = EXCLUDED.verdict,
       note = EXCLUDED.note,
       take_signature = EXCLUDED.take_signature,
       updated_at = NOW()`,
    [review.shotId, projectId, review.verdict, review.note, review.takeSignature]
  );
}

export async function deleteShotReview(projectId: string, shotId: string): Promise<void> {
  const pool = await ensureSchema();
  await pool.query("DELETE FROM shot_reviews WHERE project_id = $1 AND shot_id = $2", [projectId, shotId]);
}

export async function listSceneLayouts(projectId: string): Promise<Record<string, string>> {
  const pool = await ensureSchema();
  const res = await pool.query<{ scene_id: string; folder: string }>(
    "SELECT scene_id, folder FROM scene_layouts WHERE project_id = $1",
    [projectId]
  );
  return Object.fromEntries(res.rows.map((r) => [r.scene_id, r.folder]));
}

export async function setSceneLayout(
  projectId: string,
  sceneId: string,
  folder: string | null
): Promise<void> {
  const pool = await ensureSchema();
  if (!folder) {
    await pool.query("DELETE FROM scene_layouts WHERE project_id = $1 AND scene_id = $2", [projectId, sceneId]);
    return;
  }
  await pool.query(
    `INSERT INTO scene_layouts (scene_id, project_id, folder) VALUES ($1,$2,$3)
     ON CONFLICT (scene_id) DO UPDATE SET folder = EXCLUDED.folder, updated_at = NOW()`,
    [sceneId, projectId, folder]
  );
}

// Timelines
export async function getTimeline(
  episodeId: string
): Promise<TimelineState | null> {
  const pool = await ensureSchema();
  const res = await pool.query<{ state_json: unknown }>(
    "SELECT state_json FROM timelines WHERE episode_id = $1",
    [episodeId]
  );
  if (!res.rows[0]?.state_json) return null;
  return asJson<TimelineState | null>(res.rows[0].state_json, null);
}

export async function saveTimeline(
  projectId: string,
  state: TimelineState
): Promise<TimelineState> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO timelines (episode_id, project_id, state_json, updated_at)
     VALUES ($1, $2, $3::jsonb, NOW())
     ON CONFLICT (episode_id) DO UPDATE SET
       state_json = EXCLUDED.state_json,
       updated_at = NOW()`,
    [state.episodeId, projectId, JSON.stringify(state)]
  );
  return state;
}

export async function listTimelines(
  projectId: string
): Promise<Record<string, TimelineState>> {
  const pool = await ensureSchema();
  const res = await pool.query<{ episode_id: string; state_json: unknown }>(
    "SELECT episode_id, state_json FROM timelines WHERE project_id = $1",
    [projectId]
  );
  const map: Record<string, TimelineState> = {};
  for (const r of res.rows) {
    const parsed = asJson<TimelineState | null>(r.state_json, null);
    if (parsed) map[r.episode_id] = parsed;
  }
  return map;
}

// Exports
export async function listExports(projectId: string): Promise<ExportJob[]> {
  const pool = await ensureSchema();
  const res = await pool.query<Record<string, unknown>>(
    "SELECT * FROM exports WHERE project_id = $1 ORDER BY created_at DESC",
    [projectId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    episodeId: String(r.episode_id),
    projectId: String(r.project_id),
    resolution: (r.resolution as ExportJob["resolution"]) || "1080p",
    burnSubtitles: Boolean(r.burn_subtitles),
    status: (r.status as ExportJob["status"]) || "queued",
    progress: Number(r.progress || 0),
    outputPath: r.output_path ? String(r.output_path) : undefined,
    srtPath: r.srt_path ? String(r.srt_path) : undefined,
    vttPath: r.vtt_path ? String(r.vtt_path) : undefined,
    error: r.error ? String(r.error) : undefined,
    createdAt: asIso(r.created_at),
  }));
}

export async function upsertExport(job: ExportJob): Promise<ExportJob> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO exports (id, episode_id, project_id, resolution, burn_subtitles, status, progress, output_path, srt_path, vtt_path, error, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT (id) DO UPDATE SET
       status = EXCLUDED.status,
       progress = EXCLUDED.progress,
       output_path = EXCLUDED.output_path,
       srt_path = EXCLUDED.srt_path,
       vtt_path = EXCLUDED.vtt_path,
       error = EXCLUDED.error`,
    [
      job.id,
      job.episodeId,
      job.projectId,
      job.resolution,
      Boolean(job.burnSubtitles),
      job.status,
      job.progress,
      job.outputPath ?? null,
      job.srtPath ?? null,
      job.vttPath ?? null,
      job.error ?? null,
      job.createdAt,
    ]
  );
  return job;
}

// Agent Jobs (Antigravity MCP Queue)
function rowToAgentJob(r: Record<string, unknown>): AgentJob {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    jobType: String(r.job_type) as AgentJob["jobType"],
    targetId: r.target_id ? String(r.target_id) : undefined,
    status: (r.status as AgentJob["status"]) || "pending",
    prompt: String(r.prompt || ""),
    payload: asJson<Record<string, unknown>>(r.payload_json, {}),
    result: r.result_json
      ? asJson<Record<string, unknown>>(r.result_json, {})
      : undefined,
    error: r.error ? String(r.error) : undefined,
    createdAt: asIso(r.created_at),
    updatedAt: asIso(r.updated_at),
  };
}

export async function createAgentJob(job: AgentJob): Promise<AgentJob> {
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO agent_jobs (id, project_id, job_type, target_id, status, prompt, payload_json, result_json, error, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11)`,
    [
      job.id,
      job.projectId,
      job.jobType,
      job.targetId ?? null,
      job.status,
      job.prompt,
      JSON.stringify(job.payload || {}),
      job.result ? JSON.stringify(job.result) : null,
      job.error ?? null,
      job.createdAt,
      job.updatedAt,
    ]
  );
  return job;
}

export async function listAgentJobs(projectId?: string): Promise<AgentJob[]> {
  const pool = await ensureSchema();
  const res = projectId
    ? await pool.query<Record<string, unknown>>(
        "SELECT * FROM agent_jobs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 100",
        [projectId]
      )
    : await pool.query<Record<string, unknown>>(
        "SELECT * FROM agent_jobs ORDER BY created_at DESC LIMIT 100"
      );
  return res.rows.map(rowToAgentJob);
}

export async function getProjectBundle(
  projectId: string,
  opts?: { slim?: boolean; episodeId?: string; includeManuscript?: boolean }
): Promise<ProjectBundle | null> {
  const project = await getProject(projectId);
  if (!project) return null;
  const slim = Boolean(opts?.slim);
  const [
    chapters,
    episodes,
    characters,
    locations,
    props,
    scenes,
    shots,
    timelines,
    exportsList,
    agentJobs,
  ] = await Promise.all([
    slim && !opts?.includeManuscript
      ? listChaptersSummary(projectId)
      : listChapters(projectId),
    listEpisodes(projectId),
    listCharacters(projectId),
    listLocations(projectId),
    listProps(projectId),
    listScenes(projectId),
    slim ? listShotsSlim(projectId, opts?.episodeId) : listShots(projectId),
    slim
      ? opts?.episodeId
        ? (async (): Promise<Record<string, TimelineState>> => {
            const tl = await getTimeline(opts.episodeId!);
            return tl ? { [opts.episodeId!]: tl } : {};
          })()
        : Promise.resolve({} as Record<string, TimelineState>)
      : listTimelines(projectId),
    listExports(projectId),
    listAgentJobs(projectId),
  ]);

  return {
    project,
    chapters,
    episodes,
    characters,
    locations,
    props,
    scenes,
    shots,
    timelines,
    exports: exportsList,
    agentJobs,
  };
}
