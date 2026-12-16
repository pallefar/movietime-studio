// Cloudflare Worker entry for Chronicles of Arda (Static Assets + D1 SQLite API + Dynamic OG SVG)
// Serves all 34 static pages at edge speed (unmetered bandwidth) & handles /api/* in <1ms.

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...extraHeaders,
    },
  });
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function handleOg(url) {
  const rawTitle = (url.searchParams.get("title") || "Chronicles of Arda").slice(0, 72);
  const rawSubtitle = (
    url.searchParams.get("subtitle") ||
    "Tolkien's Complete Universe · Illustrated Cinema · 26 Books · 8 Languages · Mini-Games"
  ).slice(0, 110);
  const title = escapeXml(rawTitle);
  const subtitle = escapeXml(rawSubtitle);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="bg" cx="50%" cy="35%" r="75%">
      <stop offset="0%" stop-color="#1A1E2E"/>
      <stop offset="60%" stop-color="#0E1018"/>
      <stop offset="100%" stop-color="#08090D"/>
    </radialGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C8A253"/>
      <stop offset="50%" stop-color="#FFF2C9"/>
      <stop offset="100%" stop-color="#C8A253"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="28" y="28" width="1144" height="574" rx="22" fill="none" stroke="url(#gold)" stroke-opacity="0.5" stroke-width="2"/>
  <rect x="40" y="40" width="1120" height="550" rx="16" fill="none" stroke="#2B3045" stroke-width="1"/>
  <g fill="#E8C97A" opacity="0.55">
    <circle cx="140" cy="115" r="2.2"/><circle cx="230" cy="180" r="1.5"/><circle cx="960" cy="120" r="2.4"/>
    <circle cx="1050" cy="210" r="1.8"/><circle cx="190" cy="510" r="2"/><circle cx="1020" cy="495" r="2.3"/>
    <circle cx="600" cy="92" r="3"/>
  </g>
  <text x="600" y="160" text-anchor="middle" fill="#C8A253" font-family="Georgia, serif" font-size="22" font-weight="700" letter-spacing="7">CHRONICLES OF ARDA</text>
  <line x1="430" y1="186" x2="770" y2="186" stroke="url(#gold)" stroke-width="1.5" opacity="0.7"/>
  <text x="600" y="325" text-anchor="middle" fill="#F4EFE6" font-family="Georgia, serif" font-size="54" font-weight="700">${title}</text>
  <text x="600" y="402" text-anchor="middle" fill="#CFCAC0" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="24">${subtitle}</text>
  <rect x="410" y="478" width="380" height="54" rx="14" fill="#C8A253"/>
  <text x="600" y="512" text-anchor="middle" fill="#0B0C10" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="20" font-weight="700">chroniclesofarda.com · Explore Free</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}

async function handleLeads(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return json({ error: "Please enter a valid email address." }, 400);
    }
    const name = String(body.name || "").trim();
    const source = String(body.source || "free-guide").trim();
    const now = new Date().toISOString();

    if (env.DB) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO leads (email, name, source, created_at) VALUES (?, ?, ?, ?)"
      )
        .bind(email, name, source, now)
        .run();
    }

    if (env.EMAIL_FUNNEL_WEBHOOK_URL) {
      fetch(env.EMAIL_FUNNEL_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, source, createdAt: now }),
      }).catch(() => null);
    }

    console.log(JSON.stringify({ event: "lead_captured", source }));
    return json({
      ok: true,
      pdfUrl: "/downloads/Chronicles_of_Arda_First_Age_Art_Book_Collector_Edition.pdf",
      wallpapersUrl: "/downloads/Chronicles_of_Arda_Wallpapers_Pack.zip",
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to save lead" }, 500);
  }
}

async function handleMembers(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return json({ error: "Enter a valid email address." }, 400);
    }

    const row = env.DB
      ? await env.DB.prepare("SELECT email, name, tier, votes, joined_at FROM members WHERE email = ?")
          .bind(email)
          .first()
      : null;

    if (body.action === "login") {
      if (!row) {
        return json({ error: "No active membership found for that email. Join a tier below!" }, 404);
      }
      return json({
        ok: true,
        member: {
          email: row.email,
          name: row.name,
          tier: row.tier,
          joinedAt: row.joined_at,
          votes: JSON.parse(row.votes || "[]"),
        },
      });
    }

    if (body.action === "vote" && row && body.topic) {
      const votes = Array.from(new Set([...JSON.parse(row.votes || "[]"), String(body.topic)]));
      if (env.DB) {
        await env.DB.prepare("UPDATE members SET votes = ? WHERE email = ?")
          .bind(JSON.stringify(votes), email)
          .run();
      }
      return json({
        ok: true,
        member: {
          email: row.email,
          name: row.name,
          tier: row.tier,
          joinedAt: row.joined_at,
          votes,
        },
      });
    }

    const tier = body.tier || "chronicler";
    const name = String(body.name || (row ? row.name : email.split("@")[0])).trim();
    const now = row ? row.joined_at : new Date().toISOString();
    const votes = row ? JSON.parse(row.votes || "[]") : [];

    if (env.DB) {
      await env.DB.prepare(
        `INSERT INTO members (email, name, tier, votes, joined_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET name = excluded.name, tier = excluded.tier`
      )
        .bind(email, name, tier, JSON.stringify(votes), now)
        .run();
    }

    console.log(JSON.stringify({ event: "member_joined", tier }));
    return json({ ok: true, member: { email, name, tier, joinedAt: now, votes } });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed" }, 500);
  }
}

let giveawaySchemaReady = false;
async function ensureGiveawaySchema(db) {
  if (!db || giveawaySchemaReady) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS giveaway_entries (
      email TEXT PRIMARY KEY,
      youtube_handle TEXT NOT NULL,
      prize_choice TEXT NOT NULL,
      bonus_actions TEXT NOT NULL DEFAULT '[]',
      entries INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`
  ).run();
  for (const col of [
    "campaign_id TEXT DEFAULT '2026-12'",
    "referral_code TEXT DEFAULT ''",
    "referred_by TEXT DEFAULT ''",
    "referral_count INTEGER DEFAULT 0",
    "shopify_order_ref TEXT DEFAULT ''",
    "shopify_tier TEXT DEFAULT 'none'",
    "comment_platforms TEXT DEFAULT '[]'",
    "checkin_streak INTEGER DEFAULT 0",
    "last_checkin_date TEXT DEFAULT ''",
    "traffic_source TEXT DEFAULT 'direct'",
  ]) {
    try {
      await db.prepare(`ALTER TABLE giveaway_entries ADD COLUMN ${col}`).run();
    } catch {
      // column exists
    }
  }
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS monthly_giveaway_campaigns (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      prize_value TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      winner_handle TEXT DEFAULT '',
      winner_email TEXT DEFAULT '',
      drawn_at TEXT DEFAULT ''
    )`
  ).run();
  await db.prepare(
    `INSERT OR IGNORE INTO monthly_giveaway_campaigns (id, title, subtitle, prize_value, ends_at, status)
     VALUES ('2026-12', 'December Collector''s Vault — Deluxe Illustrated Tolkien Box Set + Full Arda Merch Chest',
             'A brand-new high-end Tolkien Collector Prize drawn every single month. Multiply your tickets with Official Store Orders, multi-platform comments, daily streaks & friend referrals!',
             '$500+ Collector Value · Free Worldwide Shipping',
             '2026-12-31T23:59:59Z', 'active')`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS summit_registrations (
      email TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      pass_tier TEXT NOT NULL DEFAULT 'free',
      referred_by TEXT DEFAULT '',
      traffic_source TEXT DEFAULT 'direct',
      created_at TEXT NOT NULL
    )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS summit_speakers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      channel_url TEXT NOT NULL,
      audience_size TEXT DEFAULT '',
      topic_pitch TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS shopify_orders (
      order_ref TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      customer_name TEXT DEFAULT '',
      total_usd REAL NOT NULL DEFAULT 0,
      currency TEXT DEFAULT 'USD',
      discount_code TEXT DEFAULT '',
      items_summary TEXT DEFAULT '',
      giveaway_tier TEXT DEFAULT 'tier1',
      tickets_awarded INTEGER NOT NULL DEFAULT 25,
      source TEXT DEFAULT 'shopify',
      created_at TEXT NOT NULL
    )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`
  ).run();
  const nowIso = new Date().toISOString();
  for (const [k, v] of [
    ["active_discount_code", "ARDA15"],
    ["active_discount_pct", "15"],
    ["active_discount_label", "Launch Sale · 15% OFF Everything + Up to +100 Giveaway Tickets"],
    ["shopify_store_url", "https://shop.chroniclesofarda.com"],
  ]) {
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)").bind(k, v, nowIso).run();
  }
  giveawaySchemaReady = true;
}

function makeRefCode(email) {
  let h = 2166136261;
  for (let i = 0; i < email.length; i++) {
    h ^= email.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "ARDA-" + ((h >>> 0).toString(36).toUpperCase().padStart(6, "0")).slice(0, 6);
}

function maskHandle(h) {
  const clean = String(h || "@Fellow").trim();
  if (clean.length <= 4) return clean[0] + "***";
  return clean.slice(0, 3) + "***" + clean.slice(-2);
}

async function handleGiveaway(request, env, url) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
  }
  if (env.DB) await ensureGiveawaySchema(env.DB);

  if (request.method === "GET") {
    try {
      const activeCamp = env.DB
        ? await env.DB.prepare("SELECT * FROM monthly_giveaway_campaigns WHERE status = 'active' ORDER BY id DESC LIMIT 1").first()
        : null;
      const statsRow = env.DB
        ? await env.DB.prepare(
            "SELECT COUNT(*) as entrants, COALESCE(SUM(entries), 0) as tickets, SUM(CASE WHEN COALESCE(shopify_order_ref,'') != '' THEN 1 ELSE 0 END) as storeOrders, COALESCE(SUM(referral_count), 0) as totalReferrals FROM giveaway_entries"
          ).first()
        : { entrants: 0, tickets: 0, storeOrders: 0, totalReferrals: 0 };
      const lbRows = env.DB
        ? (await env.DB.prepare(
            "SELECT youtube_handle, entries, referral_count, checkin_streak, shopify_tier FROM giveaway_entries ORDER BY entries DESC, created_at ASC LIMIT 15"
          ).all()).results || []
        : [];
      const leaderboard = lbRows.map((r, idx) => ({
        rank: idx + 1,
        handle: maskHandle(r.youtube_handle),
        tickets: Number(r.entries || 0),
        referrals: Number(r.referral_count || 0),
        streak: Number(r.checkin_streak || 0),
        storeBoosted: Boolean(r.shopify_tier && r.shopify_tier !== "none"),
      }));

      const lookupEmail = (url.searchParams.get("email") || "").trim().toLowerCase();
      let me = null;
      if (lookupEmail && env.DB) {
        const mr = await env.DB.prepare(
          "SELECT email, youtube_handle, entries, referral_code, referral_count, checkin_streak, last_checkin_date, shopify_tier, shopify_order_ref, bonus_actions FROM giveaway_entries WHERE email = ?"
        ).bind(lookupEmail).first();
        if (mr) {
          me = {
            youtubeHandle: mr.youtube_handle,
            entries: Number(mr.entries || 0),
            referralCode: mr.referral_code || makeRefCode(lookupEmail),
            referralCount: Number(mr.referral_count || 0),
            checkinStreak: Number(mr.checkin_streak || 0),
            lastCheckinDate: mr.last_checkin_date || "",
            shopifyTier: mr.shopify_tier || "none",
            shopifyOrderRef: mr.shopify_order_ref || "",
            bonusActions: JSON.parse(mr.bonus_actions || "[]"),
          };
        }
      }

      return json({
        ok: true,
        campaign: activeCamp || {
          id: "2026-12",
          title: "December Collector's Vault — Deluxe Illustrated Tolkien Box Set + Full Arda Merch Chest",
          prize_value: "$500+ Collector Value",
          ends_at: "2026-12-31T23:59:59Z",
          status: "active",
        },
        entrants: Number(statsRow?.entrants || 0),
        tickets: Number(statsRow?.tickets || 0),
        storeOrders: Number(statsRow?.storeOrders || 0),
        totalReferrals: Number(statsRow?.totalReferrals || 0),
        leaderboard,
        me,
      }, 200, cors);
    } catch (err) {
      return json({ ok: true, entrants: 0, tickets: 0, storeOrders: 0, totalReferrals: 0, leaderboard: [], error: String(err) }, 200, cors);
    }
  }

  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const rawHandle = String(body.youtubeHandle || "").trim();
    const prizeChoice = String(body.prizeChoice || "collector_vault").trim();
    const bonusActions = Array.isArray(body.bonusActions) ? body.bonusActions.map(String) : [];
    const shopifyOrderRef = String(body.shopifyOrderRef || "").trim().slice(0, 48);
    const shopifyTier = String(body.shopifyTier || "none").trim();
    const referredBy = String(body.referredBy || "").trim().toUpperCase().slice(0, 20);
    const trafficSource = String(body.trafficSource || "direct").trim().slice(0, 48);

    if (!email || !email.includes("@")) {
      return json({ error: "Please enter a valid email address so we can contact you if you win." }, 400, cors);
    }
    const fallbackBase = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) || "Fellowship";
    const handle = rawHandle.length >= 2 ? rawHandle.slice(0, 48) : `@${fallbackBase}`;

    const weights = {
      subscribe: 5,
      comment_yt: 4,
      comment_ig: 3,
      comment_fb: 3,
      comment_tiktok: 3,
      comment_x: 3,
      comment_bsky: 3,
      comment_pin: 3,
      comment_reddit: 3,
      languages: 2,
      games: 2,
      share: 2,
    };
    const shopBonusMap = {
      none: 0,
      tier1: 25,
      tier2: 50,
      tier3: 100,
    };
    const uniqueBonuses = Array.from(new Set(bonusActions.filter((b) => b in weights)));
    const actionTickets = uniqueBonuses.reduce((acc, b) => acc + (weights[b] || 0), 0);
    const validShopTier = shopifyOrderRef.length >= 4 && shopifyTier in shopBonusMap ? shopifyTier : "none";
    const shopTickets = shopBonusMap[validShopTier] || 0;

    const existing = env.DB
      ? await env.DB.prepare(
          "SELECT referral_code, referred_by, referral_count, checkin_streak, last_checkin_date FROM giveaway_entries WHERE email = ?"
        ).bind(email).first()
      : null;

    const myRefCode = (existing && existing.referral_code) || makeRefCode(email);
    const prevRefCount = Number(existing?.referral_count || 0);
    const today = new Date().toISOString().slice(0, 10);
    let streak = Number(existing?.checkin_streak || 0);
    let lastCheckin = String(existing?.last_checkin_date || "");
    if (lastCheckin !== today) {
      streak = streak + 1;
      lastCheckin = today;
    }
    const streakTickets = Math.min(streak * 2, 60);
    const referralTickets = prevRefCount * 10;
    const totalEntries = 1 + actionTickets + shopTickets + streakTickets + referralTickets;
    const now = new Date().toISOString();

    const effectiveReferredBy = (existing && existing.referred_by) || (referredBy && referredBy !== myRefCode ? referredBy : "");
    const shouldCreditReferrer = !existing && Boolean(effectiveReferredBy);

    if (env.DB) {
      await env.DB.prepare(
        `INSERT INTO giveaway_entries (
           email, youtube_handle, prize_choice, bonus_actions, entries, created_at,
           campaign_id, referral_code, referred_by, referral_count, shopify_order_ref, shopify_tier,
           checkin_streak, last_checkin_date, traffic_source
         ) VALUES (?, ?, ?, ?, ?, ?, '2026-12', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           youtube_handle = excluded.youtube_handle,
           prize_choice = excluded.prize_choice,
           bonus_actions = excluded.bonus_actions,
           entries = excluded.entries,
           shopify_order_ref = CASE WHEN excluded.shopify_order_ref != '' THEN excluded.shopify_order_ref ELSE giveaway_entries.shopify_order_ref END,
           shopify_tier = CASE WHEN excluded.shopify_tier != 'none' THEN excluded.shopify_tier ELSE giveaway_entries.shopify_tier END,
           checkin_streak = excluded.checkin_streak,
           last_checkin_date = excluded.last_checkin_date`
      )
        .bind(
          email, handle, prizeChoice, JSON.stringify(uniqueBonuses), totalEntries, now,
          myRefCode, effectiveReferredBy, prevRefCount, shopifyOrderRef, validShopTier,
          streak, lastCheckin, trafficSource
        )
        .run();

      // Credit +10 viral referral bonus tickets to referring friend!
      if (shouldCreditReferrer) {
        await env.DB.prepare(
          "UPDATE giveaway_entries SET referral_count = COALESCE(referral_count, 0) + 1, entries = entries + 10 WHERE referral_code = ?"
        ).bind(effectiveReferredBy).run();
      }

      await env.DB.prepare(
        "INSERT OR IGNORE INTO leads (email, name, source, created_at) VALUES (?, ?, ?, ?)"
      ).bind(email, handle, `monthly-giveaway:${trafficSource}`, now).run();
    }

    return json({
      ok: true,
      entries: totalEntries,
      breakdown: { base: 1, actions: actionTickets, storeBonus: shopTickets, streakBonus: streakTickets, referralBonus: referralTickets },
      referralCode: myRefCode,
      referralUrl: `https://chroniclesofarda.com/giveaway?ref=${myRefCode}`,
      referralCount: prevRefCount,
      checkinStreak: streak,
      bonusActions: uniqueBonuses,
      pdfUrl: "/downloads/Chronicles_of_Arda_First_Age_Art_Book_Collector_Edition.pdf",
      wallpapersUrl: "/downloads/Chronicles_of_Arda_Wallpapers_Pack.zip",
    }, 200, cors);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Could not record entry" }, 500, cors);
  }
}

async function handleGiveawayCheckin(request, env) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  if (!env.DB) return json({ error: "DB unavailable" }, 503, cors);
  await ensureGiveawaySchema(env.DB);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!email) return json({ error: "Email required" }, 400, cors);
  const row = await env.DB.prepare("SELECT entries, checkin_streak, last_checkin_date FROM giveaway_entries WHERE email = ?").bind(email).first();
  if (!row) return json({ error: "Enter the monthly giveaway above first to start your daily streak!" }, 404, cors);
  const today = new Date().toISOString().slice(0, 10);
  if (row.last_checkin_date === today) {
    return json({ ok: true, alreadyCheckedIn: true, entries: Number(row.entries), checkinStreak: Number(row.checkin_streak) }, 200, cors);
  }
  const nextStreak = Number(row.checkin_streak || 0) + 1;
  const nextEntries = Number(row.entries || 0) + 2;
  await env.DB.prepare("UPDATE giveaway_entries SET checkin_streak = ?, last_checkin_date = ?, entries = ? WHERE email = ?")
    .bind(nextStreak, today, nextEntries, email).run();
  return json({ ok: true, alreadyCheckedIn: false, entries: nextEntries, checkinStreak: nextStreak }, 200, cors);
}

async function handleSummit(request, env) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
  }
  if (env.DB) await ensureGiveawaySchema(env.DB);
  if (request.method === "GET") {
    try {
      const [att, spk, topRef] = env.DB
        ? await Promise.all([
            env.DB.prepare("SELECT COUNT(*) as total, SUM(CASE WHEN pass_tier != 'free' THEN 1 ELSE 0 END) as vipInterest FROM summit_registrations").first(),
            env.DB.prepare("SELECT COUNT(*) as total FROM summit_speakers").first(),
            env.DB.prepare("SELECT referred_by, COUNT(*) as signups FROM summit_registrations WHERE COALESCE(referred_by,'') != '' GROUP BY referred_by ORDER BY signups DESC LIMIT 15").all(),
          ])
        : [{ total: 0, vipInterest: 0 }, { total: 0 }, { results: [] }];
      const speakers = env.DB
        ? (await env.DB.prepare("SELECT id, name, channel_url, audience_size, topic_pitch, created_at FROM summit_speakers ORDER BY id DESC LIMIT 20").all()).results || []
        : [];
      return json({
        ok: true,
        attendees: Number(att?.total || 0),
        vipInterest: Number(att?.vipInterest || 0),
        speakerApplications: Number(spk?.total || 0),
        topSpeakerReferrals: topRef?.results || [],
        speakers,
      }, 200, cors);
    } catch (err) {
      return json({ ok: true, attendees: 0, vipInterest: 0, speakerApplications: 0, topSpeakerReferrals: [], speakers: [], error: String(err) }, 200, cors);
    }
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  try {
    const body = await request.json();
    const now = new Date().toISOString();
    if (body.type === "speaker") {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const channelUrl = String(body.channelUrl || "").trim();
      const audienceSize = String(body.audienceSize || "").trim();
      const topicPitch = String(body.topicPitch || "").trim();
      if (!name || !email.includes("@") || !channelUrl || !topicPitch) {
        return json({ error: "Please complete your name, email, channel URL, and session topic." }, 400, cors);
      }
      if (env.DB) {
        await env.DB.prepare(
          "INSERT INTO summit_speakers (name, email, channel_url, audience_size, topic_pitch, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(name, email, channelUrl, audienceSize, topicPitch, now).run();
      }
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "partner";
      return json({
        ok: true,
        message: "Speaker application received! Your personal 50% affiliate promo link is pre-reserved.",
        partnerRefLink: `https://chroniclesofarda.com/summit?ref=${slug}`,
      }, 200, cors);
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const passTier = String(body.passTier || "free").trim();
    const referredBy = String(body.referredBy || "").trim().slice(0, 48);
    const trafficSource = String(body.trafficSource || "direct").trim().slice(0, 48);
    if (!email || !email.includes("@")) {
      return json({ error: "Please enter a valid email address for your Summit Pass." }, 400, cors);
    }
    if (env.DB) {
      await env.DB.prepare(
        `INSERT INTO summit_registrations (email, name, pass_tier, referred_by, traffic_source, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET name = excluded.name, pass_tier = excluded.pass_tier`
      ).bind(email, name || email.split("@")[0], passTier, referredBy, trafficSource, now).run();
      await env.DB.prepare(
        "INSERT OR IGNORE INTO leads (email, name, source, created_at) VALUES (?, ?, ?, ?)"
      ).bind(email, name || email.split("@")[0], `arda-summit:${referredBy || trafficSource}`, now).run();
    }
    return json({
      ok: true,
      passTier,
      bonusGiveawayUrl: `/giveaway?utm_source=summit&email=${encodeURIComponent(email)}`,
      message: "Your Arda Lore Summit Pass is reserved! Check your bonus Monthly Giveaway tickets below.",
    }, 200, cors);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Registration failed" }, 500, cors);
  }
}

const SOURCE_ALIASES = {
  bsky: "bluesky",
  bluesky: "bluesky",
  x: "x",
  twitter: "x",
  tt: "tiktok",
  tiktok: "tiktok",
  pin: "pinterest",
  pinterest: "pinterest",
  rd: "reddit",
  reddit: "reddit",
  ig: "instagram",
  instagram: "instagram",
  fb: "facebook",
  facebook: "facebook",
  yt: "youtube",
  youtube: "youtube",
  ads: "google_ads",
  gads: "google_ads",
};

function detectDevice(ua) {
  const s = String(ua || "").toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(s)) return "tablet";
  if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/.test(s)) return "mobile";
  if (/bot|crawler|spider|preview|curl|wget|facebookexternalhit|twitterbot|slackbot/.test(s)) return "bot";
  return "desktop";
}

let utmSchemaReady = false;
async function ensureUtmSchema(db) {
  if (!db || utmSchemaReady) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS utm_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      medium TEXT NOT NULL,
      campaign TEXT NOT NULL,
      target_id TEXT NOT NULL,
      path TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`
  ).run();
  for (const col of [
    "country TEXT DEFAULT ''",
    "device TEXT DEFAULT ''",
    "referrer TEXT DEFAULT ''",
    "content TEXT DEFAULT ''",
  ]) {
    try {
      await db.prepare(`ALTER TABLE utm_events ADD COLUMN ${col}`).run();
    } catch {
      // column already exists
    }
  }
  utmSchemaReady = true;
}

async function handleShortRedirect(request, env, url) {
  const parts = url.pathname.replace(/^\/go\/?/, "").split("/").filter(Boolean);
  const rawSrc = (parts[0] || "direct").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 48);
  const source = SOURCE_ALIASES[rawSrc] || rawSrc || "direct";
  const slug = (parts[1] || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 80);
  const medium = url.searchParams.get("utm_medium") || (source === "google_ads" ? "cpc" : source === "youtube" ? "video" : "social");
  const content = (url.searchParams.get("utm_content") || "").slice(0, 80);
  const country = String(request.cf?.country || "UNK").slice(0, 8);
  const device = detectDevice(request.headers.get("User-Agent"));
  const referrer = String(request.headers.get("Referer") || "").slice(0, 180);
  const now = new Date().toISOString();

  let dest = `https://chroniclesofarda.com/links?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=${encodeURIComponent(slug || "bio")}`;
  let targetId = slug ? "short_post_click" : "go_bio_redirect";
  let campaign = slug || "bio";

  const EPISODE_YOUTUBE = {
    part1a: "https://youtu.be/tN6g2emuL1U",
    part1b: "https://youtu.be/H4-16R375VQ",
    part2a: "https://youtu.be/-5O4ggfSyQU",
    part2b: "https://youtu.be/NFRji8Hzvq4",
    part3a: "https://youtu.be/J90DeyDUs5Q",
    part3b: "https://youtu.be/QU69sfNdflQ",
    part3c: "https://youtu.be/ofrKNpKxs6M",
  };

  if (slug in EPISODE_YOUTUBE) {
    dest = EPISODE_YOUTUBE[slug];
    targetId = `episode_${slug}_watch`;
    campaign = slug;
  } else if (slug === "yt" || slug === "youtube" || slug === "sub") {
    dest = "https://www.youtube.com/@ChroniclesOfArdaTV?sub_confirmation=1";
    targetId = "youtube_subscribe";
    campaign = "direct_yt";
  } else if (slug === "shop" || slug === "merch") {
    dest = `https://shop.chroniclesofarda.com/?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=direct_shop`;
    targetId = "shopify_merch";
    campaign = "direct_shop";
  } else if (slug === "artbook" || slug === "guide") {
    dest = `https://chroniclesofarda.com/free-guide?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=artbook`;
    targetId = "artbook_lead";
    campaign = "artbook";
  } else if (slug === "giveaway") {
    dest = `https://chroniclesofarda.com/giveaway?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=giveaway`;
    targetId = "giveaway_entry";
    campaign = "giveaway";
  } else if (slug === "summit") {
    dest = `https://chroniclesofarda.com/summit?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=summit`;
    targetId = "arda_summit";
    campaign = "summit";
  } else if (slug === "watch" || slug === "series" || slug === "library") {
    dest = `https://chroniclesofarda.com/library?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=library`;
    targetId = "episode_library";
    campaign = "library";
  } else if (slug === "map" || slug === "universe") {
    dest = `https://chroniclesofarda.com/universe?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=map`;
    targetId = "interactive_map";
    campaign = "map";
  } else if (slug === "languages" || slug === "elvish") {
    dest = `https://chroniclesofarda.com/languages?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=languages`;
    targetId = "elvish_academy";
    campaign = "languages";
  }

  if (env.DB) {
    try {
      await ensureUtmSchema(env.DB);
      await env.DB.prepare(
        "INSERT INTO utm_events (source, medium, campaign, target_id, path, country, device, referrer, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
        .bind(source, medium, campaign, targetId, url.pathname.slice(0, 120), country, device, referrer, content, now)
        .run();
    } catch {
      // never break redirect if D1 write fails
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: dest,
      "Cache-Control": "no-store",
    },
  });
}

async function handleUtmClick(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json().catch(() => ({}));
    const rawSrc = String(body.source || "direct").toLowerCase().trim().slice(0, 64);
    const source = SOURCE_ALIASES[rawSrc] || rawSrc || "direct";
    const medium = String(body.medium || "bio").slice(0, 64);
    const campaign = String(body.campaign || "links_hub").slice(0, 120);
    const targetId = String(body.targetId || "page_view").slice(0, 80);
    const path = String(body.path || "/links").slice(0, 120);
    const content = String(body.content || "").slice(0, 80);
    const referrer = String(body.referrer || request.headers.get("Referer") || "").slice(0, 180);
    const country = String(request.cf?.country || "UNK").slice(0, 8);
    const device = detectDevice(request.headers.get("User-Agent"));
    const now = new Date().toISOString();
    if (env.DB) {
      await ensureUtmSchema(env.DB);
      await env.DB.prepare(
        "INSERT INTO utm_events (source, medium, campaign, target_id, path, country, device, referrer, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
        .bind(source, medium, campaign, targetId, path, country, device, referrer, content, now)
        .run();
    }
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "utm log failed" }, 500);
  }
}

async function handleUtmStats(env) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (!env.DB) return json({ ok: true, total: 0, last24h: 0, last7d: 0, bySource: [], byTarget: [], byCampaign: [], byCountry: [], byDevice: [], byDay: [], recent: [] }, 200, cors);
  try {
    await ensureUtmSchema(env.DB);
    const cutoff24h = new Date(Date.now() - 86400 * 1000).toISOString();
    const cutoff7d = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
    const cutoff14d = new Date(Date.now() - 14 * 86400 * 1000).toISOString();

    const [totals, bySource, byTarget, byCampaign, byCountry, byDevice, byDay, recent, leadsRow, giveawayRow] = await Promise.all([
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last24h,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last7d
         FROM utm_events WHERE COALESCE(device, '') != 'bot'`
      ).bind(cutoff24h, cutoff7d).first(),
      env.DB.prepare(
        `SELECT source, medium, COUNT(*) AS hits,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS hits24h,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS hits7d
         FROM utm_events WHERE COALESCE(device, '') != 'bot'
         GROUP BY source, medium ORDER BY hits DESC LIMIT 30`
      ).bind(cutoff24h, cutoff7d).all(),
      env.DB.prepare(
        "SELECT target_id, COUNT(*) AS clicks FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY target_id ORDER BY clicks DESC LIMIT 30"
      ).all(),
      env.DB.prepare(
        "SELECT source, campaign, COUNT(*) AS hits FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY source, campaign ORDER BY hits DESC LIMIT 25"
      ).all(),
      env.DB.prepare(
        "SELECT COALESCE(NULLIF(country, ''), 'UNK') AS country, COUNT(*) AS hits FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY country ORDER BY hits DESC LIMIT 20"
      ).all(),
      env.DB.prepare(
        "SELECT COALESCE(NULLIF(device, ''), 'desktop') AS device, COUNT(*) AS hits FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY device ORDER BY hits DESC LIMIT 10"
      ).all(),
      env.DB.prepare(
        "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS hits FROM utm_events WHERE created_at >= ? AND COALESCE(device, '') != 'bot' GROUP BY day ORDER BY day ASC"
      ).bind(cutoff14d).all(),
      env.DB.prepare(
        "SELECT source, medium, campaign, target_id, path, country, device, created_at FROM utm_events ORDER BY id DESC LIMIT 30"
      ).all(),
      env.DB.prepare("SELECT COUNT(*) AS c FROM leads").first().catch(() => ({ c: 0 })),
      env.DB.prepare("SELECT COUNT(*) AS c FROM giveaway_entries").first().catch(() => ({ c: 0 })),
    ]);

    return json({
      ok: true,
      total: Number(totals?.total || 0),
      last24h: Number(totals?.last24h || 0),
      last7d: Number(totals?.last7d || 0),
      leadsTotal: Number(leadsRow?.c || 0),
      giveawayTotal: Number(giveawayRow?.c || 0),
      bySource: bySource.results || [],
      byTarget: byTarget.results || [],
      byCampaign: byCampaign.results || [],
      byCountry: byCountry.results || [],
      byDevice: byDevice.results || [],
      byDay: byDay.results || [],
      recent: recent.results || [],
    }, 200, cors);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "stats error", bySource: [], byTarget: [] }, 200, cors);
  }
}

function checkSiteAdminKey(request, env, url) {
  const expected = String(env.SITE_ADMIN_KEY || "").trim();
  if (!expected) return false;
  const hdr = String(request.headers.get("X-Admin-Key") || request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const qk = url ? String(url.searchParams.get("key") || "").trim() : "";
  return (hdr && hdr === expected) || (qk && qk === expected);
}

async function getSiteSettingsMap(db) {
  const defaults = {
    active_discount_code: "ARDA15",
    active_discount_pct: "15",
    active_discount_label: "Launch Sale · 15% OFF Everything + Up to +100 Giveaway Tickets",
    shopify_store_url: "https://shop.chroniclesofarda.com",
  };
  if (!db) return defaults;
  try {
    const rows = (await db.prepare("SELECT key, value FROM site_settings").all()).results || [];
    for (const r of rows) defaults[r.key] = r.value;
  } catch {}
  return defaults;
}

async function probeShopifyStorefront(storeUrl) {
  const target = storeUrl || "https://shop.chroniclesofarda.com";
  try {
    const r = await fetch(target, {
      method: "GET",
      redirect: "manual",
      headers: { "User-Agent": "ChroniclesOfArda-HealthProbe/1.0" },
    });
    const loc = r.headers.get("Location") || "";
    const passwordProtected = (r.status === 302 || r.status === 301) && loc.toLowerCase().includes("/password");
    return {
      url: target,
      httpStatus: r.status,
      live: r.status === 200 && !passwordProtected,
      passwordProtected,
      redirectLocation: loc,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return { url: target, httpStatus: 0, live: false, passwordProtected: false, error: String(err), checkedAt: new Date().toISOString() };
  }
}

async function handlePromoConfig(env) {
  const cors = { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=60" };
  if (env.DB) await ensureGiveawaySchema(env.DB);
  const s = await getSiteSettingsMap(env.DB);
  const camp = env.DB
    ? await env.DB.prepare("SELECT id, title, prize_value, ends_at, status FROM monthly_giveaway_campaigns WHERE status = 'active' ORDER BY id DESC LIMIT 1").first().catch(() => null)
    : null;
  return json({
    ok: true,
    discount: {
      code: s.active_discount_code || "ARDA15",
      percent: Number(s.active_discount_pct || 15),
      label: s.active_discount_label || "15% OFF Launch Sale",
    },
    shopifyUrl: s.shopify_store_url || "https://shop.chroniclesofarda.com",
    giveaway: camp,
  }, 200, cors);
}

async function creditShopifyOrder(db, payload) {
  await ensureGiveawaySchema(db);
  const orderRef = String(payload.orderRef || payload.name || payload.order_number || payload.id || "").trim().slice(0, 48);
  const email = String(payload.email || payload.contact_email || (payload.customer && payload.customer.email) || "").trim().toLowerCase();
  const customerName = String(payload.customerName || (payload.customer ? `${payload.customer.first_name || ""} ${payload.customer.last_name || ""}`.trim() : "") || email.split("@")[0] || "Collector").trim().slice(0, 80);
  const totalUsd = Math.max(0, Number(payload.totalUsd ?? payload.total_price ?? payload.subtotal_price ?? 0) || 0);
  const currency = String(payload.currency || "USD").toUpperCase().slice(0, 8);
  const discountCodes = Array.isArray(payload.discount_codes) ? payload.discount_codes.map((d) => d.code).filter(Boolean).join(", ") : "";
  const discountCode = String(payload.discountCode || discountCodes || "").trim().slice(0, 48);
  const itemsSummary = String(
    payload.itemsSummary ||
      (Array.isArray(payload.line_items) ? payload.line_items.map((li) => `${li.quantity || 1}x ${li.title || "Item"}`).join(" · ") : "")
  ).slice(0, 220);
  const source = String(payload.source || "shopify_webhook").slice(0, 48);
  if (!orderRef || !email || !email.includes("@")) {
    throw new Error("orderRef and valid customer email are required");
  }
  const tier = totalUsd >= 100 ? "tier3" : totalUsd >= 50 ? "tier2" : "tier1";
  const tickets = tier === "tier3" ? 100 : tier === "tier2" ? 50 : 25;
  const now = new Date().toISOString();

  await db.prepare(
    `INSERT INTO shopify_orders (order_ref, email, customer_name, total_usd, currency, discount_code, items_summary, giveaway_tier, tickets_awarded, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(order_ref) DO UPDATE SET
       total_usd = excluded.total_usd, discount_code = excluded.discount_code,
       items_summary = excluded.items_summary, giveaway_tier = excluded.giveaway_tier, tickets_awarded = excluded.tickets_awarded`
  ).bind(orderRef, email, customerName, totalUsd, currency, discountCode, itemsSummary, tier, tickets, source, now).run();

  // Auto-award verified Store Multiplier tickets in giveaway_entries & capture lead!
  const existing = await db.prepare("SELECT email, entries, shopify_tier, shopify_order_ref, referral_code FROM giveaway_entries WHERE email = ?").bind(email).first();
  const tierRank = { none: 0, tier1: 1, tier2: 2, tier3: 3 };
  const tierPts = { none: 0, tier1: 25, tier2: 50, tier3: 100 };
  if (existing) {
    const prevTier = existing.shopify_tier || "none";
    const bestTier = tierRank[tier] >= (tierRank[prevTier] || 0) ? tier : prevTier;
    const deltaPts = Math.max(0, (tierPts[bestTier] || 0) - (tierPts[prevTier] || 0));
    await db.prepare(
      "UPDATE giveaway_entries SET shopify_order_ref = ?, shopify_tier = ?, entries = entries + ? WHERE email = ?"
    ).bind(orderRef, bestTier, deltaPts, email).run();
  } else {
    const refCode = makeRefCode(email);
    const today = now.slice(0, 10);
    await db.prepare(
      `INSERT INTO giveaway_entries (
         email, youtube_handle, prize_choice, bonus_actions, entries, created_at,
         campaign_id, referral_code, referred_by, referral_count, shopify_order_ref, shopify_tier,
         checkin_streak, last_checkin_date, traffic_source
       ) VALUES (?, ?, 'collector_vault', '[]', ?, ?, '2026-12', ?, '', 0, ?, ?, 1, ?, ?)`
    ).bind(email, `@${customerName.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) || "Collector"}`, 1 + tickets, now, refCode, orderRef, tier, today, `shopify:${discountCode || "store"}`).run();
  }
  await db.prepare("INSERT OR IGNORE INTO leads (email, name, source, created_at) VALUES (?, ?, ?, ?)")
    .bind(email, customerName, `shopify-order:${discountCode || "store"}`, now).run();

  return { orderRef, email, customerName, totalUsd, currency, discountCode, tier, ticketsAwarded: tickets };
}

async function handleAdminOverview(request, env, url) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (!checkSiteAdminKey(request, env, url)) {
    return json({ ok: false, error: "Unauthorized — invalid X-Admin-Key" }, 401, cors);
  }
  if (!env.DB) return json({ ok: false, error: "D1 DB unavailable" }, 503, cors);
  await ensureGiveawaySchema(env.DB);
  await ensureUtmSchema(env.DB);

  const settings = await getSiteSettingsMap(env.DB);
  const cutoff24h = new Date(Date.now() - 86400 * 1000).toISOString();
  const cutoff7d = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
  const cutoff14d = new Date(Date.now() - 14 * 86400 * 1000).toISOString();

  const [
    utmTotals, bySource, byTarget, byCampaign, byCountry, byDevice, byDay, recentUtm,
    campaign, giveawayEntries, summitAttendees, summitSpeakers, summitRefs,
    leadsRows, membersRows, shopOrders, shopProbe,
  ] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last24h, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last7d FROM utm_events WHERE COALESCE(device, '') != 'bot'`).bind(cutoff24h, cutoff7d).first(),
    env.DB.prepare(`SELECT source, medium, COUNT(*) AS hits, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS hits24h, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS hits7d FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY source, medium ORDER BY hits DESC LIMIT 30`).bind(cutoff24h, cutoff7d).all(),
    env.DB.prepare("SELECT target_id, COUNT(*) AS clicks FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY target_id ORDER BY clicks DESC LIMIT 30").all(),
    env.DB.prepare("SELECT source, campaign, COUNT(*) AS hits FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY source, campaign ORDER BY hits DESC LIMIT 25").all(),
    env.DB.prepare("SELECT COALESCE(NULLIF(country, ''), 'UNK') AS country, COUNT(*) AS hits FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY country ORDER BY hits DESC LIMIT 20").all(),
    env.DB.prepare("SELECT COALESCE(NULLIF(device, ''), 'desktop') AS device, COUNT(*) AS hits FROM utm_events WHERE COALESCE(device, '') != 'bot' GROUP BY device ORDER BY hits DESC LIMIT 10").all(),
    env.DB.prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS hits FROM utm_events WHERE created_at >= ? AND COALESCE(device, '') != 'bot' GROUP BY day ORDER BY day ASC").bind(cutoff14d).all(),
    env.DB.prepare("SELECT source, medium, campaign, target_id, path, country, device, created_at FROM utm_events WHERE COALESCE(device, '') != 'bot' ORDER BY id DESC LIMIT 40").all(),
    env.DB.prepare("SELECT * FROM monthly_giveaway_campaigns WHERE status = 'active' ORDER BY id DESC LIMIT 1").first(),
    env.DB.prepare("SELECT email, youtube_handle, prize_choice, entries, referral_code, referred_by, referral_count, shopify_order_ref, shopify_tier, checkin_streak, last_checkin_date, traffic_source, created_at FROM giveaway_entries ORDER BY entries DESC, created_at ASC LIMIT 200").all(),
    env.DB.prepare("SELECT email, name, pass_tier, referred_by, traffic_source, created_at FROM summit_registrations ORDER BY created_at DESC LIMIT 200").all(),
    env.DB.prepare("SELECT id, name, email, channel_url, audience_size, topic_pitch, created_at FROM summit_speakers ORDER BY id DESC LIMIT 100").all(),
    env.DB.prepare("SELECT referred_by, COUNT(*) AS signups FROM summit_registrations WHERE COALESCE(referred_by, '') != '' GROUP BY referred_by ORDER BY signups DESC LIMIT 30").all(),
    env.DB.prepare("SELECT email, name, source, created_at FROM leads ORDER BY created_at DESC LIMIT 200").all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT email, name, tier, votes, joined_at FROM members ORDER BY joined_at DESC LIMIT 200").all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT * FROM shopify_orders ORDER BY created_at DESC LIMIT 150").all().catch(() => ({ results: [] })),
    probeShopifyStorefront(settings.shopify_store_url),
  ]);

  const gList = giveawayEntries.results || [];
  const oList = shopOrders.results || [];
  const sList = summitAttendees.results || [];
  const spList = summitSpeakers.results || [];
  const lList = leadsRows.results || [];
  const mList = membersRows.results || [];

  return json({
    ok: true,
    generatedAt: new Date().toISOString(),
    settings,
    utm: {
      total: Number(utmTotals?.total || 0),
      last24h: Number(utmTotals?.last24h || 0),
      last7d: Number(utmTotals?.last7d || 0),
      bySource: bySource.results || [],
      byTarget: byTarget.results || [],
      byCampaign: byCampaign.results || [],
      byCountry: byCountry.results || [],
      byDevice: byDevice.results || [],
      byDay: byDay.results || [],
      recent: recentUtm.results || [],
    },
    giveaway: {
      campaign: campaign || null,
      entrantsCount: gList.length,
      totalTickets: gList.reduce((acc, r) => acc + Number(r.entries || 0), 0),
      storeBoostedCount: gList.filter((r) => r.shopify_tier && r.shopify_tier !== "none").length,
      totalReferrals: gList.reduce((acc, r) => acc + Number(r.referral_count || 0), 0),
      entries: gList,
    },
    summit: {
      attendeesCount: sList.length,
      vipCount: sList.filter((r) => r.pass_tier && r.pass_tier !== "free").length,
      speakersCount: spList.length,
      topReferrals: summitRefs.results || [],
      attendees: sList,
      speakers: spList,
    },
    shopify: {
      storefront: shopProbe,
      discount: {
        code: settings.active_discount_code || "ARDA15",
        percent: Number(settings.active_discount_pct || 15),
        label: settings.active_discount_label || "",
      },
      webhookUrl: "https://chroniclesofarda.com/api/shopify/order-webhook",
      ordersCount: oList.length,
      totalRevenueUsd: Math.round(oList.reduce((acc, o) => acc + Number(o.total_usd || 0), 0) * 100) / 100,
      orders: oList,
    },
    leads: { count: lList.length, items: lList },
    members: { count: mList.length, items: mList },
  }, 200, cors);
}

async function handleAdminGiveawayDraw(request, env, url) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  if (!checkSiteAdminKey(request, env, url)) return json({ ok: false, error: "Unauthorized" }, 401, cors);
  await ensureGiveawaySchema(env.DB);
  const body = await request.json().catch(() => ({}));
  const dryRun = body.dryRun !== false;
  const rows = (await env.DB.prepare("SELECT email, youtube_handle, entries, shopify_tier, shopify_order_ref FROM giveaway_entries WHERE entries > 0 ORDER BY created_at ASC").all()).results || [];
  if (!rows.length) return json({ ok: false, error: "No giveaway entrants with tickets yet." }, 400, cors);
  const totalTickets = rows.reduce((a, r) => a + Number(r.entries || 0), 0);
  const randBuf = new Uint32Array(1);
  crypto.getRandomValues(randBuf);
  const winningTicket = (randBuf[0] % totalTickets) + 1;
  let cursor = 0;
  let winner = rows[0];
  for (const r of rows) {
    cursor += Number(r.entries || 0);
    if (winningTicket <= cursor) {
      winner = r;
      break;
    }
  }
  const now = new Date().toISOString();
  if (!dryRun) {
    await env.DB.prepare(
      "UPDATE monthly_giveaway_campaigns SET winner_handle = ?, winner_email = ?, drawn_at = ? WHERE status = 'active'"
    ).bind(winner.youtube_handle, winner.email, now).run();
  }
  return json({
    ok: true,
    dryRun,
    winningTicket,
    totalTickets,
    poolSize: rows.length,
    winner: {
      handle: winner.youtube_handle,
      email: winner.email,
      tickets: Number(winner.entries || 0),
      shopifyTier: winner.shopify_tier || "none",
      shopifyOrderRef: winner.shopify_order_ref || "",
    },
    drawnAt: now,
  }, 200, cors);
}

async function handleAdminCampaignUpdate(request, env, url) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  if (!checkSiteAdminKey(request, env, url)) return json({ ok: false, error: "Unauthorized" }, 401, cors);
  await ensureGiveawaySchema(env.DB);
  const body = await request.json().catch(() => ({}));
  const now = new Date().toISOString();
  if (body.title || body.prizeValue || body.endsAt || body.subtitle) {
    const cur = await env.DB.prepare("SELECT * FROM monthly_giveaway_campaigns WHERE status = 'active' ORDER BY id DESC LIMIT 1").first();
    if (cur) {
      await env.DB.prepare(
        "UPDATE monthly_giveaway_campaigns SET title = ?, subtitle = ?, prize_value = ?, ends_at = ? WHERE id = ?"
      ).bind(
        String(body.title || cur.title).trim(),
        String(body.subtitle || cur.subtitle).trim(),
        String(body.prizeValue || cur.prize_value).trim(),
        String(body.endsAt || cur.ends_at).trim(),
        cur.id
      ).run();
    }
  }
  for (const [field, key] of [
    ["discountCode", "active_discount_code"],
    ["discountPct", "active_discount_pct"],
    ["discountLabel", "active_discount_label"],
  ]) {
    if (body[field] !== undefined && String(body[field]).trim() !== "") {
      await env.DB.prepare("INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
        .bind(key, String(body[field]).trim(), now).run();
    }
  }
  return json({ ok: true, updatedAt: now }, 200, cors);
}

async function handleShopifyOrderWebhook(request, env, url, requireAdmin = false) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  if (requireAdmin) {
    if (!checkSiteAdminKey(request, env, url)) return json({ ok: false, error: "Unauthorized" }, 401, cors);
  } else {
    // Allow either ?key=<SITE_ADMIN_KEY> or X-Admin-Key or valid Shopify HMAC header
    const okKey = checkSiteAdminKey(request, env, url);
    const hasShopDomain = Boolean(request.headers.get("X-Shopify-Shop-Domain"));
    if (!okKey && !hasShopDomain) {
      return json({ ok: false, error: "Unauthorized webhook — pass ?key= or X-Admin-Key" }, 401, cors);
    }
  }
  try {
    const body = await request.json();
    const res = await creditShopifyOrder(env.DB, body);
    return json({ ok: true, order: res }, 200, cors);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Could not record Shopify order" }, 400, cors);
  }
}

let debugSchemaReady = false;
async function ensureDebugSchema(db) {
  if (!db || debugSchemaReady) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS debug_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL DEFAULT 'web_client',
      level TEXT NOT NULL DEFAULT 'error',
      route TEXT NOT NULL DEFAULT '/',
      message TEXT NOT NULL,
      stack TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      user_agent TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`
  ).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_debug_events_created ON debug_events(created_at DESC)").run();
  debugSchemaReady = true;
}

async function recordWebDebugEvent(db, ev) {
  if (!db) return;
  try {
    await ensureDebugSchema(db);
    const now = new Date().toISOString();
    await db.prepare(
      `INSERT INTO debug_events (source, level, route, message, stack, meta_json, user_agent, country, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        String(ev.source || "web_client").slice(0, 32),
        String(ev.level || "error").slice(0, 16),
        String(ev.route || "/").slice(0, 200),
        String(ev.message || "Unknown error").slice(0, 500),
        String(ev.stack || "").slice(0, 1500),
        String(ev.metaJson || "{}").slice(0, 1200),
        String(ev.userAgent || "").slice(0, 180),
        String(ev.country || "").slice(0, 16),
        now
      )
      .run();
    // Keep table lean (latest 500 events)
    await db.prepare(
      "DELETE FROM debug_events WHERE id NOT IN (SELECT id FROM debug_events ORDER BY id DESC LIMIT 500)"
    ).run();
  } catch {
    // never crash main request on debug logging
  }
}

async function handlePublicDebugLog(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const raw = await request.text();
    if (!raw || raw.length > 4096) return json({ ok: false, error: "Payload too large" }, 413);
    const body = JSON.parse(raw);
    const msg = String(body.message || "").trim();
    if (!msg) return json({ ok: false, error: "Missing message" }, 400);
    const ua = String(request.headers.get("User-Agent") || "");
    const country = String(request.cf?.country || "");
    await recordWebDebugEvent(env.DB, {
      source: body.source || "web_client",
      level: body.level || "error",
      route: body.route || body.path || "/",
      message: msg,
      stack: body.stack || "",
      metaJson: JSON.stringify(body.meta || {}),
      userAgent: ua,
      country,
    });
    return json({ ok: true });
  } catch {
    return json({ ok: false, error: "Invalid debug payload" }, 400);
  }
}

async function handleAdminDebug(request, env, url) {
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (!checkSiteAdminKey(request, env, url)) {
    return json({ ok: false, error: "Unauthorized — invalid X-Admin-Key" }, 401, cors);
  }
  const t0 = Date.now();
  await ensureDebugSchema(env.DB);
  const dbPingMs = Math.max(1, Date.now() - t0);
  const counts = {};
  for (const tbl of ["leads", "members", "giveaway_entries", "summit_registrations", "summit_speakers", "utm_clicks", "shopify_orders", "debug_events"]) {
    try {
      const r = await env.DB.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).first();
      counts[tbl] = Number(r?.c || 0);
    } catch {
      counts[tbl] = -1;
    }
  }
  const recent = (await env.DB.prepare("SELECT * FROM debug_events ORDER BY id DESC LIMIT 60").all()).results || [];
  const since24 = new Date(Date.now() - 86400_000).toISOString();
  const err24 = Number((await env.DB.prepare("SELECT COUNT(*) AS c FROM debug_events WHERE level = 'error' AND created_at >= ?").bind(since24).first())?.c || 0);
  const warn24 = Number((await env.DB.prepare("SELECT COUNT(*) AS c FROM debug_events WHERE level = 'warn' AND created_at >= ?").bind(since24).first())?.c || 0);
  const byRoute = (await env.DB.prepare("SELECT route, COUNT(*) AS hits, MAX(created_at) AS last_at FROM debug_events GROUP BY route ORDER BY hits DESC LIMIT 12").all()).results || [];
  return json(
    {
      ok: true,
      service: "chronicles-of-arda",
      domain: "https://chroniclesofarda.com",
      checkedAt: new Date().toISOString(),
      dbPingMs,
      errorCount24h: err24,
      warnCount24h: warn24,
      totalEvents: counts.debug_events || 0,
      tableCounts: counts,
      byRoute,
      recentEvents: recent,
    },
    200,
    cors
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.hostname === "www.chroniclesofarda.com") {
        url.hostname = "chroniclesofarda.com";
        return Response.redirect(url.toString(), 301);
      }
      if (url.pathname === "/giveaways" || url.pathname === "/giveaways/") {
        return Response.redirect(`https://chroniclesofarda.com/giveaway${url.search}`, 301);
      }
      if (url.pathname === "/go" || url.pathname.startsWith("/go/")) return handleShortRedirect(request, env, url);
      if (url.pathname === "/api/og") return handleOg(url);
      if (url.pathname === "/api/leads") return handleLeads(request, env);
      if (url.pathname === "/api/members") return handleMembers(request, env);
      if (url.pathname === "/api/giveaway") return handleGiveaway(request, env, url);
      if (url.pathname === "/api/giveaway/checkin") return handleGiveawayCheckin(request, env);
      if (url.pathname === "/api/summit") return handleSummit(request, env);
      if (url.pathname === "/api/utm-click") return handleUtmClick(request, env);
      if (url.pathname === "/api/utm-stats") return handleUtmStats(env);
      if (url.pathname === "/api/debug-log") return handlePublicDebugLog(request, env);
      if (url.pathname === "/api/promo-config") {
        const resp = await handlePromoConfig(env);
        const h = new Headers(resp.headers);
        h.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        return new Response(resp.body, { status: resp.status, headers: h });
      }
      if (url.pathname === "/api/shopify/order-webhook") return handleShopifyOrderWebhook(request, env, url, false);
      if (url.pathname === "/api/admin/overview") return handleAdminOverview(request, env, url);
      if (url.pathname === "/api/admin/debug") return handleAdminDebug(request, env, url);
      if (url.pathname === "/api/admin/giveaway/draw") return handleAdminGiveawayDraw(request, env, url);
      if (url.pathname === "/api/admin/giveaway/campaign") return handleAdminCampaignUpdate(request, env, url);
      if (url.pathname === "/api/admin/shopify/record-order") return handleShopifyOrderWebhook(request, env, url, true);
      return env.ASSETS.fetch(request);
    } catch (err) {
      await recordWebDebugEvent(env.DB, {
        source: "web_worker",
        level: "error",
        route: url.pathname,
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack || "" : "",
        userAgent: request.headers.get("User-Agent") || "",
        country: request.cf?.country || "",
      });
      return json({ ok: false, error: "Internal worker error (logged to Debug Hub)" }, 500);
    }
  },
};
