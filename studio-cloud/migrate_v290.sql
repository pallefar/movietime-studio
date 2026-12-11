-- v2.9.0 Migration: Add Pinterest API v5 provider for full 7-platform bi-directional sync & pin publishing
INSERT OR IGNORE INTO api_providers (
  provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled
) VALUES
  ('pinterest_api', 'social', 'Pinterest API v5 (Video/Idea Pins + Live Follower Sync)', 'https://api.pinterest.com/v5', 'pins-v5', '', '$0.00 FREE API', 'https://developers.pinterest.com/apps/', 0);
