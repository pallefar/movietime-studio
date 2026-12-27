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

-- Interactive Cloud Storyboard Shots + Automated Vision QA Gate Scores
CREATE TABLE IF NOT EXISTS studio_shots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT '5c5af5a5-878c-466f-b648-4421502771f7',
  episode_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL DEFAULT 1,
  scene_title TEXT NOT NULL DEFAULT '',
  shot_number INTEGER NOT NULL DEFAULT 1,
  prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending', -- 'ready' | 'rendering' | 'pending' | 'failed'
  keyframe_r2_key TEXT,
  video_r2_key TEXT,
  qa_score REAL,
  qa_pass INTEGER,
  qa_issues_json TEXT NOT NULL DEFAULT '[]',
  duration_sec REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Multi-Brand / Multi-Channel Cinema Empire Registry (Unlimited Channels, Websites, Shopify Stores & Studios!)
CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY, -- URL-safe slug e.g. 'chronicles_of_arda', 'norse_myth_tv', 'scifi_cinema'
  project_id TEXT NOT NULL UNIQUE, -- links projects, episodes, cast_profiles, studio_shots, media_assets, published_links
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  niche TEXT NOT NULL DEFAULT 'Mythology & Cinematic Storytelling',
  visual_bible TEXT NOT NULL DEFAULT '65mm anamorphic cinema, luminous chiaroscuro lighting, rich painterly textures, zero text, zero watermark',
  tone TEXT NOT NULL DEFAULT 'Authoritative, evocative, museum-grade documentary and epic cinema',
  website_url TEXT NOT NULL DEFAULT '',
  shopify_url TEXT NOT NULL DEFAULT '',
  youtube_handle TEXT NOT NULL DEFAULT '',
  youtube_channel_id TEXT NOT NULL DEFAULT '',
  youtube_token_file TEXT NOT NULL DEFAULT 'youtube_token.json',
  podcast_title TEXT NOT NULL DEFAULT '',
  footer_template TEXT NOT NULL DEFAULT '',
  accent_color TEXT NOT NULL DEFAULT '#E2BE78',
  analytics_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed Brand #1: Chronicles of Arda (linked to existing project_id so 100% of existing data migrates seamlessly!)
INSERT OR IGNORE INTO brands (
  id, project_id, name, tagline, niche, visual_bible, tone,
  website_url, shopify_url, youtube_handle, youtube_channel_id, youtube_token_file,
  podcast_title, footer_template, accent_color, analytics_json
) VALUES (
  'chronicles_of_arda',
  '5c5af5a5-878c-466f-b648-4421502771f7',
  'Chronicles of Arda',
  'Tolkien First Age Illustrated Series, Lore Explainers & Feature Cinema',
  'J.R.R. Tolkien Legendarium & High Fantasy Cinema',
  '65mm anamorphic mythic fantasy cinema, Alan Lee & Ted Nasmith painterly realism, dramatic chiaroscuro gold-and-obsidian lighting, atmospheric mist, zero text, zero watermark.',
  'Reverent, epic, deeply scholarly yet thrilling storytelling for Tolkien fans worldwide.',
  'https://chroniclesofarda.com',
  'https://shop.chroniclesofarda.com',
  '@ChroniclesOfArdaTV',
  'UCB-Sf1fANygNpee57LJLX5g',
  'youtube_token.json',
  'Chronicles of Arda — Tolkien First Age Lore & Illustrated Audio',
  '🗺️ Interactive Tolkien Atlas, 26 Books & Letters: https://chroniclesofarda.com\n🗣️ Free 8-Language Elvish Academy: https://chroniclesofarda.com/languages\n🎁 Free 17-Page Art Book + 1K Giveaway: https://chroniclesofarda.com/giveaway\n🛡️ Official Merch Store: https://shop.chroniclesofarda.com',
  '#E2BE78',
  '{"subscribers":9,"totalViews":6685,"videoCount":39,"bestShortDuration":"0-35s (4.6x avg views)","winningFormat":"Tight 25s Elvish/Lore Shorts + 1080p Explainers + 5-Hr Sleep Marathons"}'
);

-- Performance indexes for fast sub-10ms D1 reads
CREATE INDEX IF NOT EXISTS idx_media_assets_created ON media_assets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cast_profiles_col ON cast_profiles(collection, name);
CREATE INDEX IF NOT EXISTS idx_published_links_cat ON published_links(category, views DESC);
CREATE INDEX IF NOT EXISTS idx_studio_shots_ep ON studio_shots(episode_number, shot_number);

-- Saved Reusable Production Workflows (Global Studio-Wide OR Brand-Specific for Series, Explainers, Shorts, Feature Movies)
CREATE TABLE IF NOT EXISTS workflow_profiles (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL DEFAULT 'global', -- 'global' (shared across all channels!) or specific brand slug
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'series', -- 'series' | 'explainer' | 'short' | 'movie' | 'sleep'
  target_backend TEXT NOT NULL DEFAULT 'any',
  image_model TEXT NOT NULL DEFAULT 'Tongyi-MAI/Z-Image-Turbo',
  video_model TEXT NOT NULL DEFAULT 'dgrauet/ltx-2.3-mlx-q4',
  resolution TEXT NOT NULL DEFAULT '768x448',
  steps INTEGER NOT NULL DEFAULT 20,
  fps INTEGER NOT NULL DEFAULT 24,
  duration_sec REAL NOT NULL DEFAULT 5.0,
  voice_provider TEXT NOT NULL DEFAULT 'kokoro_local',
  foley_preset TEXT NOT NULL DEFAULT 'valinor_harp',
  prompt_template TEXT NOT NULL DEFAULT '',
  negative_prompt TEXT NOT NULL DEFAULT 'worst quality, blurry, jittery, distorted faces, watermark, text',
  is_default INTEGER NOT NULL DEFAULT 0,
  avg_human_score REAL,
  avg_ai_score REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Model Combination A/B Test Experiments & 3-Shot Episode Greenlight Gates
CREATE TABLE IF NOT EXISTS ab_experiments (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda',
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'explainer',
  mode TEXT NOT NULL DEFAULT 'image_to_video', -- 'image_to_video' | 'image_only' | 'greenlight_gate'
  base_prompt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  winner_variant_id TEXT,
  is_greenlight INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Individual Model Combination Runs with 4-Frame Filmstrip, Human Scoring, Closed-Loop Evolution & 3-Agent Council
CREATE TABLE IF NOT EXISTS ab_variants (
  id TEXT PRIMARY KEY,
  experiment_id TEXT NOT NULL,
  brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda',
  label TEXT NOT NULL,
  target_backend TEXT NOT NULL DEFAULT 'any',
  image_model TEXT NOT NULL DEFAULT '',
  video_model TEXT NOT NULL DEFAULT '',
  resolution TEXT NOT NULL DEFAULT '768x448',
  steps INTEGER NOT NULL DEFAULT 20,
  prompt_used TEXT NOT NULL DEFAULT '',
  job_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued', -- 'queued' | 'claimed' | 'completed' | 'failed'
  keyframe_r2_key TEXT,
  video_r2_key TEXT,
  filmstrip_r2_key TEXT,
  render_sec REAL,
  qa_score REAL,
  qa_pass INTEGER,
  human_score REAL,
  human_notes TEXT NOT NULL DEFAULT '',
  ai_overall_score REAL,
  quality_agent_json TEXT NOT NULL DEFAULT '{}',
  director_agent_json TEXT NOT NULL DEFAULT '{}',
  producer_agent_json TEXT NOT NULL DEFAULT '{}',
  optimized_prompt TEXT NOT NULL DEFAULT '',
  evolution_gen INTEGER NOT NULL DEFAULT 1,
  max_evolution INTEGER NOT NULL DEFAULT 1,
  parent_variant_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ab_variants_exp ON ab_variants(experiment_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ab_variants_job ON ab_variants(job_id);

-- External Mix-and-Match Cloud API Providers Vault (Kling, Seedance 2.5, ElevenLabs, HeyGen, Veo 3.1, Runway, fal.ai)
-- Encrypted, unapproved episode selections are isolated from the render queue.
CREATE TABLE IF NOT EXISTS episode_video_providers (
  episode_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  provider_id TEXT NOT NULL,
  model TEXT NOT NULL,
  sealed_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS api_providers (
  provider_id TEXT PRIMARY KEY,
  category TEXT NOT NULL, -- 'video' | 'voice' | 'avatar' | 'image' | 'gateway'
  display_name TEXT NOT NULL,
  api_key TEXT NOT NULL DEFAULT '',
  api_secret TEXT NOT NULL DEFAULT '',
  base_url TEXT NOT NULL DEFAULT '',
  default_model TEXT NOT NULL DEFAULT '',
  default_voice_or_avatar TEXT NOT NULL DEFAULT '',
  cost_per_unit TEXT NOT NULL DEFAULT '$0.00',
  docs_url TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 0,
  last_test_ok INTEGER,
  last_test_msg TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO api_providers (
  provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled
) VALUES
  ('fal_gateway', 'gateway', 'fal.ai Unified Cinema Gateway (Kling + Seedance + Veo + FLUX Pro)', 'https://queue.fal.run', 'fal-ai/kling-video/v2.1/pro/image-to-video', '', '~$0.25–$0.50 / 5s clip', 'https://fal.ai/dashboard/keys', 0),
  ('vivix_direct', 'video', 'Vivix W1.2 + A1 Cinema API (5–15s · 1080p/2K · First+Last Frame · Lip-Sync)', 'https://api.vivix.ai', 'vivix-w1.2', 'vivix-a1', '$0.005–$0.015 / sec', 'https://docs.vivix.ai', 0),
  ('kling_direct', 'video', 'Kling AI Direct API (Kling 2.1 / 1.6 Pro Cinema I2V)', 'https://api.klingai.com', 'kling-v2-1-master', '', '~$0.35 / 5s clip', 'https://app.klingai.com/global/dev/api-key', 0),
  ('seedance_direct', 'video', 'ByteDance Seedance 2.5 / 1.5 Pro (BytePlus Ark / fal.ai)', 'https://ark.ap-southeast.bytepluses.com/api/v3', 'seedance-2-5-pro', '', '~$0.30–$0.45 / 5s clip', 'https://console.byteplus.com', 0),
  ('veo_gemini', 'video', 'Google Veo 3.1 & Imagen 4 (Gemini / Vertex API)', 'https://generativelanguage.googleapis.com/v1beta', 'veo-3.1-generate-preview', '', '~$0.40–$0.75 / 5s clip', 'https://aistudio.google.com/apikey', 0),
  ('runway', 'video', 'Runway Gen-4 Turbo (Cinema Camera Control)', 'https://api.dev.runwayml.com/v1', 'gen4_turbo', '', '~$0.25 / 5s clip', 'https://dev.runwayml.com', 0),
  ('elevenlabs', 'voice', 'ElevenLabs Pro (Multilingual v2 Voices, Cloning & Cinema SFX)', 'https://api.elevenlabs.io/v1', 'eleven_multilingual_v2', 'JBFqnCBsd6RMkjVDRZzb', '~$0.08 / min audio', 'https://elevenlabs.io/app/settings/api-keys', 0),
  ('heygen', 'avatar', 'HeyGen API v2 (AI Presenter Avatars & Lip-Sync Explainers)', 'https://api.heygen.com/v2', 'heygen-avatar-v2', '', '~$0.50–$1.00 / min video', 'https://app.heygen.com/settings?nav=API', 0),
  ('openai_media', 'image', 'OpenAI GPT Image 1 & HD Voices', 'https://api.openai.com/v1', 'gpt-image-1', 'onyx', '~$0.04 / image', 'https://platform.openai.com/api-keys', 0),
  ('hedra', 'avatar', 'Hedra Character-3 (Expressive Talking Mythic Portraits)', 'https://api.hedra.com/web-app/public', 'character-3', '', '~$0.20 / 10s talking portrait', 'https://www.hedra.com/api', 0),
  ('social_gateway', 'social', 'Ayrshare / Unified Social Auto-Poster (1 Key -> TikTok + IG + X + FB + Pinterest + Bluesky)', 'https://app.ayrshare.com/api', 'unified-post', '', '~$0–$49/mo flat', 'https://www.ayrshare.com/docs/introduction/overview', 0),
  ('bluesky_atproto', 'social', 'Bluesky Native ATProto API (100% Free Auto-Post via App Password)', 'https://bsky.social', 'app.bsky.feed.post', '', '$0.00 FREE', 'https://bsky.app/settings/app-passwords', 0),
  ('x_api', 'social', 'X / Twitter API v2 (Auto 2-Tweet Video Thread + Reply Link)', 'https://api.x.com/2', 'tweets-v2', '', '$0 Free Tier (500 posts/mo)', 'https://developer.x.com/en/portal/dashboard', 0),
  ('meta_graph', 'social', 'Meta Graph API (Instagram Reels + Facebook Reels Auto-Publish)', 'https://graph.facebook.com/v21.0', 'reels-publish', '', '$0.00 FREE API', 'https://developers.facebook.com/apps/', 0),
  ('tiktok_api', 'social', 'TikTok Content Posting API v2 (Direct R2 Video Pull)', 'https://open.tiktokapis.com/v2', 'inbox-video-pull', '', '$0.00 FREE API', 'https://developers.tiktok.com/', 0),
  ('pinterest_api', 'social', 'Pinterest API v5 (Video/Idea Pins + Live Follower Sync)', 'https://api.pinterest.com/v5', 'pins-v5', '', '$0.00 FREE API', 'https://developers.pinterest.com/apps/', 0),
  ('social_webhook', 'social', 'Make.com / n8n / Postiz / Zapier Webhook Auto-Syndicator', 'https://hook.eu2.make.com/your-webhook', 'webhook-json', '', '$0–$9/mo', 'https://www.make.com/', 0);

-- Multi-Platform Social Profiles & Proven Paid Promotion Campaigns (v2.7.0)
CREATE TABLE IF NOT EXISTS social_profiles (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda',
  platform TEXT NOT NULL,
  handle TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  link_in_bio_url TEXT NOT NULL DEFAULT '',
  cadence TEXT NOT NULL DEFAULT '2x/day',
  status TEXT NOT NULL DEFAULT 'setup_ready',
  followers INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS paid_campaigns (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda',
  platform TEXT NOT NULL,
  campaign_type TEXT NOT NULL,
  name TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  daily_budget_usd REAL NOT NULL DEFAULT 5.0,
  targeting_summary TEXT NOT NULL DEFAULT '',
  destination_url TEXT NOT NULL DEFAULT '',
  creative_r2_key TEXT NOT NULL DEFAULT '',
  ad_copy TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ready',
  spend_usd REAL NOT NULL DEFAULT 0.0,
  clicks INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_social_profiles_brand ON social_profiles(brand_id, platform);
CREATE INDEX IF NOT EXISTS idx_paid_campaigns_brand ON paid_campaigns(brand_id, status);

-- Pre-seed 4 proven starter production workflows (safe idempotent inserts!)
INSERT OR IGNORE INTO workflow_profiles (
  id, name, category, target_backend, image_model, video_model, resolution, steps, fps, duration_sec,
  voice_provider, foley_preset, prompt_template, is_default, notes
) VALUES
  ('wf_series_default', 'Silmarillion Animated Series (Locked Canon)', 'series', 'apple_mlx_mps',
   'Tongyi-MAI/Z-Image-Turbo', 'dgrauet/ltx-2.3-mlx-q4', '768x448', 20, 24, 5.0,
   'kokoro_local', 'valinor_harp',
   '65mm anamorphic illustrated mythic fantasy cinema frame: {SCENE}. Painterly oil realism, Alan Lee & Ted Nasmith atmosphere, dramatic volumetric gold-and-obsidian lighting, slow sweeping camera, zero text, zero watermark.',
   1, 'Active daily series workflow — keeps Animated Series Canon locked & consistent.'),
  ('wf_explainer_default', 'Next-Gen Lore Explainer (RTX 3090 HD)', 'explainer', 'nvidia_cuda',
   'black-forest-labs/FLUX.1-dev', 'Wan-AI/Wan2.1-I2V-14B-480P-Diffusers', '1024x576', 24, 24, 5.0,
   'elevenlabs_or_kokoro', 'valinor_harp',
   'Ultra-detailed 65mm cinematic documentary frame: {SCENE}. Crisp chiaroscuro rim lighting, museum-grade Tolkien lore realism, expressive eyes, deep atmospheric depth, zero text.',
   1, 'Uses isolated explainer_hd cast vault + -14 LUFS Valinor Harp sidechain audio.'),
  ('wf_short_default', 'Viral 25s Vertical Short (High CTR)', 'short', 'any',
   'black-forest-labs/FLUX.1-schnell', 'Lightricks/LTX-Video-0.9.7-distilled', '576x1024', 12, 24, 5.0,
   'kokoro_local', 'battle_wind',
   'High-contrast vertical 9:16 mythic cinema hook: {SCENE}. Immediate foreground drama, luminous focal light, dynamic camera push-in, ultra-sharp focal subject, zero text.',
   1, 'Optimized for 0-35s Shorts (4.6x higher view velocity on @ChroniclesOfArdaTV).'),
  ('wf_movie_default', 'Phase 3 Feature Movie Master (Cinema Tier)', 'movie', 'nvidia_cuda',
   'black-forest-labs/FLUX.1-dev', 'MiniMaxAI/MiniMax-H3', '1280x720', 28, 24, 5.0,
   'elevenlabs_pro', 'valinor_harp',
   '65mm IMAX theatrical fantasy motion picture still: {SCENE}. Shot on ARRI Alexa 65, anamorphic lens flare, photorealistic textures, Howard Shore epic mood, subtle natural film grain, zero text.',
   1, 'Flagship RTX 3090 3-tier VRAM+RAM+SSD cinema recipe (upgradeable to Veo 3.1 / Seedance Hero shots).');
