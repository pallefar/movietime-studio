-- v2.7.0 Migration: Multi-Platform Social Profiles, Proven Paid Promotion Campaigns & Social Auto-Posting APIs
CREATE TABLE IF NOT EXISTS social_profiles (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL DEFAULT 'chronicles_of_arda',
  platform TEXT NOT NULL,
  handle TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  link_in_bio_url TEXT NOT NULL DEFAULT '',
  cadence TEXT NOT NULL DEFAULT '2x/day',
  status TEXT NOT NULL DEFAULT 'setup_ready', -- 'setup_ready' | 'live' | 'api_connected'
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
  status TEXT NOT NULL DEFAULT 'ready', -- 'ready' | 'testing' | 'scaling' | 'paused'
  spend_usd REAL NOT NULL DEFAULT 0.0,
  clicks INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_social_profiles_brand ON social_profiles(brand_id, platform);
CREATE INDEX IF NOT EXISTS idx_paid_campaigns_brand ON paid_campaigns(brand_id, status);

INSERT OR IGNORE INTO api_providers (
  provider_id, category, display_name, base_url, default_model, default_voice_or_avatar, cost_per_unit, docs_url, enabled
) VALUES
  ('social_gateway', 'social', 'Ayrshare / Unified Social Auto-Poster (1 Key -> TikTok + IG + X + FB + Pinterest + Bluesky)', 'https://app.ayrshare.com/api', 'unified-post', '', '~$0–$49/mo flat', 'https://www.ayrshare.com/docs/introduction/overview', 0),
  ('bluesky_atproto', 'social', 'Bluesky Native ATProto API (100% Free Auto-Post via App Password)', 'https://bsky.social', 'app.bsky.feed.post', '', '$0.00 FREE', 'https://bsky.app/settings/app-passwords', 0),
  ('x_api', 'social', 'X / Twitter API v2 (Auto 2-Tweet Video Thread + Reply Link)', 'https://api.x.com/2', 'tweets-v2', '', '$0 Free Tier (500 posts/mo)', 'https://developer.x.com/en/portal/dashboard', 0),
  ('meta_graph', 'social', 'Meta Graph API (Instagram Reels + Facebook Reels Auto-Publish)', 'https://graph.facebook.com/v21.0', 'reels-publish', '', '$0.00 FREE API', 'https://developers.facebook.com/apps/', 0),
  ('tiktok_api', 'social', 'TikTok Content Posting API v2 (Direct R2 Video Pull)', 'https://open.tiktokapis.com/v2', 'inbox-video-pull', '', '$0.00 FREE API', 'https://developers.tiktok.com/', 0),
  ('social_webhook', 'social', 'Make.com / n8n / Postiz / Zapier Webhook Auto-Syndicator', 'https://hook.eu2.make.com/your-webhook', 'webhook-json', '', '$0–$9/mo', 'https://www.make.com/', 0);

INSERT OR IGNORE INTO social_profiles (
  id, brand_id, platform, handle, profile_url, bio, link_in_bio_url, cadence, status, followers, notes
) VALUES
  ('sp_arda_tiktok', 'chronicles_of_arda', 'TikTok', '@chroniclesofardatv', 'https://www.tiktok.com/@chroniclesofardatv',
   'Animating Tolkien''s Silmarillion & Untold First Age Lore ⚔️✨ Free 17-Page Art Book & Elvish Academy 👇',
   'https://chroniclesofarda.com/giveaway?utm_source=tiktok&utm_medium=bio&utm_campaign=shorts_funnel',
   '2x/day (25-35s S2 Lore + Elvish)', 'setup_ready', 0, 'Pin top 3 winners; boost >30% completion winners with TikTok Spark Ads!'),
  ('sp_arda_instagram', 'chronicles_of_arda', 'Instagram Reels', '@chroniclesofardatv', 'https://www.instagram.com/chroniclesofardatv/',
   'The Silmarillion Illustrated · Tolkien Deep Lore · Learn Real Elvish ⚔️📖 Free First Age Art Book + 1K Giveaway 👇',
   'https://chroniclesofarda.com/giveaway?utm_source=instagram&utm_medium=bio&utm_campaign=reels_funnel',
   '1-2 Reels/day + 1 Story', 'setup_ready', 0, 'Use Save/Debate CTA; connect Meta Business Suite for direct Reels API & Meta Ads.'),
  ('sp_arda_x', 'chronicles_of_arda', 'X (Twitter)', '@ChroniclesArda', 'https://x.com/ChroniclesArda',
   'Cinematic animated chronicles of Tolkien''s First Age, Silmarillion lore threads & real Quenya/Sindarin Elvish. Watch full films & free Art Book 👇',
   'https://chroniclesofarda.com?utm_source=x&utm_medium=bio&utm_campaign=lore_threads',
   '2x/day (Video + Poll/Thread)', 'setup_ready', 0, 'RULE: ZERO links in Tweet 1 — always put YouTube + UTM link in Reply Tweet 2!'),
  ('sp_arda_facebook', 'chronicles_of_arda', 'Facebook Reels', 'Chronicles of Arda', 'https://www.facebook.com/ChroniclesOfArdaTV',
   'Illustrated Tolkien Lore, The Silmarillion Animated Series & First Age Documentaries. Free Art Book & Interactive Atlas: chroniclesofarda.com',
   'https://chroniclesofarda.com/giveaway?utm_source=facebook&utm_medium=bio&utm_campaign=fb_reels',
   '1-2 Reels/day', 'setup_ready', 0, 'Massive 35-65 Tolkien book demographic — cross-post from Meta Business Suite.'),
  ('sp_arda_pinterest', 'chronicles_of_arda', 'Pinterest', '@chroniclesofarda', 'https://www.pinterest.com/chroniclesofarda/',
   'Museum-grade Tolkien First Age art, The Silmarillion illustrated clips, interactive Arda Atlas & fantasy apparel.',
   'https://chroniclesofarda.com/languages?utm_source=pinterest&utm_medium=bio&utm_campaign=evergreen',
   '2-3 Idea/Video Pins/day', 'setup_ready', 0, '6-18 month evergreen search tail -> highest free traffic to Elvish Academy & Shopify.'),
  ('sp_arda_bluesky', 'chronicles_of_arda', 'Bluesky', '@chroniclesofarda.bsky.social', 'https://bsky.app/profile/chroniclesofarda.bsky.social',
   'Animating Tolkien''s Silmarillion & First Age Lore. Free Art Book, Interactive Atlas & Elvish Academy -> chroniclesofarda.com',
   'https://chroniclesofarda.com?utm_source=bluesky&utm_medium=bio&utm_campaign=native_video',
   '1-2x/day (FREE Native API)', 'setup_ready', 0, '100% FREE auto-posting via App Password in MovieTime API Hub!'),
  ('sp_arda_reddit', 'chronicles_of_arda', 'Reddit', 'u/ChroniclesOfArda', 'https://www.reddit.com/user/ChroniclesOfArda',
   'Organic scholar profile for r/lotr, r/tolkienfans & r/TheSilmarillion — share original art & lore breakdowns value-first (use Reddit Ads for direct CTAs).',
   'https://chroniclesofarda.com?utm_source=reddit&utm_medium=profile',
   '2-3 value posts/week', 'setup_ready', 0, 'Never spam links in organic posts; run targeted Subreddit Ads for direct funnel clicks.');

INSERT OR IGNORE INTO paid_campaigns (
  id, brand_id, platform, campaign_type, name, objective, daily_budget_usd, targeting_summary, destination_url, creative_r2_key, ad_copy, status, notes
) VALUES
  ('pc_arda_google_views', 'chronicles_of_arda', 'Google Ads (YouTube)', 'Manual Video Views (In-Feed ONLY)',
   'Tolkien Channel Placement — Silmarillion Part 1A & Galadriel Doc',
   'High-AVD YouTube Subscribers ($0.015-$0.04 CPV, $0.35-$0.90/sub)', 8.0,
   'Placements: Nerd of the Rings, In Deep Geek, Men of the West, Tolkien Untangled + Search: "the silmarillion explained", "morgoth vs sauron" (US/UK/CA/AU/Nordics). Turn OFF Display Network & TV!',
   'https://youtu.be/AWxWq-Bu0I4', 'promotion/shorts/en/en_short02_galadriel_3_hairs.mp4',
   'Never use the YouTube Studio Promote button! Run Manual Video Views (In-Feed) on Galadriel 8,300-Year Doc & Silmarillion Part 1A. Kill if CPV > $0.05 after $15.',
   'ready', 'Highest-intent direct YouTube subscriber growth lever.'),
  ('pc_arda_meta_reels', 'chronicles_of_arda', 'Meta Ads (IG + FB Reels)', 'Reels Lead Funnel -> Free Art Book',
   'Meta Reels — Free 17-Page First Age Art Book Lead Magnet',
   'Email Subscribers ($0.35-$0.85/lead) + Retargeting Pool for YouTube & Shopify', 10.0,
   'Placements: IG Reels & FB Reels ONLY. Interests: J.R.R. Tolkien, The Silmarillion, Lord of the Rings, Fantasy Audiobooks, Brandon Sanderson (Ages 22-60, Tier-1 English).',
   'https://chroniclesofarda.com/giveaway?utm_source=meta_ads&utm_medium=reels&utm_campaign=artbook_lead',
   'promotion/shorts/en/en_short01_gandalf_ring.mp4',
   'Before Sauron existed, Morgoth shattered the world — and we are animating J.R.R. Tolkien''s entire Silmarillion. Grab our FREE 17-Page Illustrated First Age Art Book + explore the interactive Atlas free 👇',
   'ready', 'Retarget 50%+ Reels viewers into shop.chroniclesofarda.com apparel & YouTube.'),
  ('pc_arda_tiktok_spark', 'chronicles_of_arda', 'TikTok Ads', 'TikTok Spark Ads (Organic Winner Boost)',
   'Spark Ad Boost — Top Organic Short (>30% Completion Winner)',
   'Explosive Viral Reach & Profile Bio Clicks ($0.01-$0.03 ThruPlay)', 5.0,
   'ONLY boost organic posts that ALREADY hit >30% completion rate & >1,500 organic views! Interests: Fantasy Books, Lord of the Rings, Mythology, Animation.',
   'https://chroniclesofarda.com/giveaway?utm_source=tiktok_spark&utm_medium=paid&utm_campaign=winner_boost',
   'promotion/shorts/en/04_s2_lorecorrection_beforesauron_1a.mp4',
   'Use Spark Ad authorization code on your #1 organic TikTok ("Before Sauron... There Was Melkor" — our 1,206-view YouTube Shorts winner!) so likes & comments compound on the native post.',
   'ready', 'Never Spark-boost cold unvalidated videos — validate organically Days 1-7 first!'),
  ('pc_arda_reddit_subs', 'chronicles_of_arda', 'Reddit Ads', 'Subreddit Feed Native Post',
   'Reddit Subreddit Targeting — r/lotr · r/tolkienfans · r/TheSilmarillion',
   'Hyper-Niche Fantasy Readers ($3.50-$7.50 CPM · $0.25-$0.65 CPC)', 7.0,
   'Subreddits: r/lotr, r/tolkienfans, r/TheSilmarillion, r/fantasy, r/audiobooks, r/worldbuilding (US/UK/CA/EU).',
   'https://chroniclesofarda.com?utm_source=reddit_ads&utm_medium=feed&utm_campaign=silmarillion_atlas',
   'promotion/shorts/en/en_short03_balrog_fallen_angel.mp4',
   'We spent months animating J.R.R. Tolkien''s Silmarillion from the Music of the Ainur — plus built a free interactive First Age Atlas & Quenya/Sindarin Elvish trainer. Come test your First Age lore!',
   'ready', 'Write native creator-style copy (never corporate ad-speak!).'),
  ('pc_arda_pinterest_evergreen', 'chronicles_of_arda', 'Pinterest Ads', 'Promoted Idea / Video Pin',
   'Evergreen Tolkien Art & Elvish Academy -> Merch + Website',
   'Long-Tail Evergreen Clicks ($0.15-$0.40 CPC + 12-Month Organic Tail)', 5.0,
   'Keywords: tolkien art, lord of the rings aesthetic, middle earth map, learn elvish, fantasy wall art, silmarillion art.',
   'https://chroniclesofarda.com/languages?utm_source=pinterest_ads&utm_medium=video_pin&utm_campaign=elvish_academy',
   'promotion/shorts/en/elvish02_aure_entuluva_hurin.mp4',
   'Learn real Quenya & Sindarin Elvish free — plus browse museum-grade First Age Tolkien art prints & apparel from Chronicles of Arda.',
   'ready', 'Pins keep generating free compounding clicks for 6-18 months after ad spend ends.');
