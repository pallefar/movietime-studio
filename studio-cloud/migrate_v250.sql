-- Incremental v2.5.0 migration: Mix-and-Match Cloud API Providers + Hybrid Workflow Fields
ALTER TABLE workflow_profiles ADD COLUMN avatar_provider TEXT NOT NULL DEFAULT 'none';
ALTER TABLE workflow_profiles ADD COLUMN video_provider TEXT NOT NULL DEFAULT 'local_gpu';
ALTER TABLE workflow_profiles ADD COLUMN image_provider TEXT NOT NULL DEFAULT 'local_gpu';
ALTER TABLE workflow_profiles ADD COLUMN est_cost_per_min REAL NOT NULL DEFAULT 0.0;
ALTER TABLE ab_variants ADD COLUMN video_provider TEXT NOT NULL DEFAULT 'local_gpu';
ALTER TABLE ab_variants ADD COLUMN est_cost_usd REAL NOT NULL DEFAULT 0.0;
