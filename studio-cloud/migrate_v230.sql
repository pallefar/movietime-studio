-- Incremental v2.3.0 migration for existing remote D1 movietime-studio-db
ALTER TABLE workflow_profiles ADD COLUMN brand_id TEXT NOT NULL DEFAULT 'global';
ALTER TABLE ab_experiments ADD COLUMN brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda';
ALTER TABLE ab_experiments ADD COLUMN is_greenlight INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ab_variants ADD COLUMN brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda';
ALTER TABLE ab_variants ADD COLUMN filmstrip_r2_key TEXT;
ALTER TABLE ab_variants ADD COLUMN evolution_gen INTEGER NOT NULL DEFAULT 1;
ALTER TABLE ab_variants ADD COLUMN max_evolution INTEGER NOT NULL DEFAULT 1;
ALTER TABLE ab_variants ADD COLUMN parent_variant_id TEXT;
CREATE INDEX IF NOT EXISTS idx_ab_exp_brand ON ab_experiments(brand_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wf_prof_brand ON workflow_profiles(brand_id, category);
