-- MovieTime Studio Cloud Control Plane Schema (Cloudflare D1 SQLite)

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  logline TEXT NOT NULL DEFAULT '',
  aspect_ratio TEXT NOT NULL DEFAULT '2.39:1',
  stage TEXT NOT NULL DEFAULT 'production',
  episode_count INTEGER NOT NULL DEFAULT 0,
  cast_count INTEGER NOT NULL DEFAULT 0,
  ready_shots INTEGER NOT NULL DEFAULT 0,
  total_shots INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS episodes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  logline TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  ready_shots INTEGER NOT NULL DEFAULT 0,
  total_shots INTEGER NOT NULL DEFAULT 0,
  preview_r2_key TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gpu_workers (
  worker_id TEXT PRIMARY KEY,
  worker_name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT '',
  backend TEXT NOT NULL DEFAULT 'nvidia_cuda',
  gpu_name TEXT NOT NULL DEFAULT '',
  vram_total_mb INTEGER NOT NULL DEFAULT 0,
  vram_used_mb INTEGER NOT NULL DEFAULT 0,
  ram_total_gb REAL NOT NULL DEFAULT 0,
  version TEXT NOT NULL DEFAULT '1.5.0',
  paused INTEGER NOT NULL DEFAULT 0,
  busy INTEGER NOT NULL DEFAULT 0,
  active_job TEXT,
  jobs_completed INTEGER NOT NULL DEFAULT 0,
  video_model TEXT,
  image_model TEXT,
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT '5c5af5a5-878c-466f-b648-4421502771f7',
  episode_id TEXT,
  shot_id TEXT,
  job_type TEXT NOT NULL, -- 'image' | 'video' | 'explainer' | 'ffmpeg_assemble'
  target_backend TEXT NOT NULL DEFAULT 'any', -- 'any' | 'apple_mlx_mps' | 'nvidia_cuda'
  status TEXT NOT NULL DEFAULT 'queued', -- 'queued' | 'claimed' | 'completed' | 'failed' | 'cancelled'
  priority INTEGER NOT NULL DEFAULT 10,
  label TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  params_json TEXT NOT NULL DEFAULT '{}',
  input_r2_key TEXT,
  output_r2_key TEXT,
  claimed_by TEXT,
  claimed_at TEXT,
  lease_expires_at TEXT,
  completed_at TEXT,
  render_sec REAL,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_render_jobs_status ON render_jobs(status, priority DESC, created_at ASC);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT '5c5af5a5-878c-466f-b648-4421502771f7',
  episode_id TEXT,
  kind TEXT NOT NULL DEFAULT 'video', -- 'image' | 'video' | 'audio' | 'srt' | 'export'
  title TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  duration_sec REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS companion_releases (
  id TEXT PRIMARY KEY DEFAULT 'latest',
  version TEXT NOT NULL,
  files_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS podcast_episodes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  episode_number INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  r2_key TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  youtube_url TEXT,
  pub_date TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS syndication_queue (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL, -- 'tiktok' | 'instagram' | 'facebook' | 'x' | 'pinterest' | 'spotify'
  lang TEXT NOT NULL DEFAULT 'en',
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  r2_key TEXT,
  status TEXT NOT NULL DEFAULT 'ready', -- 'ready' | 'posted' | 'failed'
  external_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Strict Multi-Collection Character & Cast Registry (keeps Animated Series Canon LOCKED & separate from Explainer/Movie!)
CREATE TABLE IF NOT EXISTS cast_profiles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT '5c5af5a5-878c-466f-b648-4421502771f7',
  character_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Lead',
  collection TEXT NOT NULL DEFAULT 'explainer_hd', -- 'series_canon' (LOCKED) | 'explainer_hd' | 'feature_movie'
  locked INTEGER NOT NULL DEFAULT 0,
  prompt_dna TEXT NOT NULL DEFAULT '',
  wardrobe TEXT NOT NULL DEFAULT '',
  r2_key TEXT,
  series_r2_key TEXT,
  model_used TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, character_slug, collection)
);

-- Unified Channels, Shopify Stores, Website & Published Videos/Shorts Registry
CREATE TABLE IF NOT EXISTS published_links (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT '5c5af5a5-878c-466f-b648-4421502771f7',
  category TEXT NOT NULL DEFAULT 'youtube_long', -- 'channel' | 'store' | 'website' | 'podcast' | 'youtube_long' | 'youtube_short' | 'social'
  platform TEXT NOT NULL DEFAULT 'YouTube',
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  views INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'live',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- AI Director Chat Provider Settings & Conversation History
CREATE TABLE IF NOT EXISTS ai_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  provider TEXT NOT NULL DEFAULT 'local_director', -- 'openai' | 'gemini' | 'custom_openai' | 'local_director'
  model TEXT NOT NULL DEFAULT 'gpt-4o',
  base_url TEXT NOT NULL DEFAULT '',
  api_key TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL, -- 'user' | 'assistant'
  content TEXT NOT NULL,
  actions_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
