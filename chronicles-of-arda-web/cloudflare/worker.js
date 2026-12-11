// Cloudflare Worker entry for Chronicles of Arda (Static Assets + D1 SQLite API + Dynamic OG SVG)
// Serves all 34 static pages at edge speed (unmetered bandwidth) & handles /api/* in <1ms.

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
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

async function handleGiveaway(request, env) {
  if (request.method === "GET") {
    try {
      const row = env.DB
        ? await env.DB.prepare("SELECT COUNT(*) as entrants, COALESCE(SUM(entries), 0) as tickets FROM giveaway_entries").first()
        : { entrants: 0, tickets: 0 };
      return json({ ok: true, entrants: Number(row?.entrants || 0), tickets: Number(row?.tickets || 0) });
    } catch {
      return json({ ok: true, entrants: 0, tickets: 0 });
    }
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const handle = String(body.youtubeHandle || "").trim();
    const prizeChoice = String(body.prizeChoice || "hoodie").trim();
    const bonusActions = Array.isArray(body.bonusActions) ? body.bonusActions.map(String) : [];

    if (!email || !email.includes("@")) {
      return json({ error: "Please enter a valid email address so we can contact you if you win." }, 400);
    }
    if (!handle || handle.length < 2) {
      return json({ error: "Please enter your YouTube @handle (e.g., @YourName) to verify your entry." }, 400);
    }

    const weights = { subscribe: 3, share: 2, languages: 2, games: 2 };
    const uniqueBonuses = Array.from(new Set(bonusActions.filter((b) => b in weights)));
    const totalEntries = 1 + uniqueBonuses.reduce((acc, b) => acc + (weights[b] || 0), 0);
    const now = new Date().toISOString();

    if (env.DB) {
      await env.DB.prepare(
        `INSERT INTO giveaway_entries (email, youtube_handle, prize_choice, bonus_actions, entries, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           youtube_handle = excluded.youtube_handle,
           prize_choice = excluded.prize_choice,
           bonus_actions = excluded.bonus_actions,
           entries = excluded.entries`
      )
        .bind(email, handle, prizeChoice, JSON.stringify(uniqueBonuses), totalEntries, now)
        .run();

      await env.DB.prepare(
        "INSERT OR IGNORE INTO leads (email, name, source, created_at) VALUES (?, ?, ?, ?)"
      )
        .bind(email, handle, "1k-giveaway", now)
        .run();
    }

    console.log(JSON.stringify({ event: "giveaway_entry", prizeChoice, entries: totalEntries }));
    return json({
      ok: true,
      entries: totalEntries,
      bonusActions: uniqueBonuses,
      pdfUrl: "/downloads/Chronicles_of_Arda_First_Age_Art_Book_Collector_Edition.pdf",
      wallpapersUrl: "/downloads/Chronicles_of_Arda_Wallpapers_Pack.zip",
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Could not record entry" }, 500);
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

  if (slug === "yt" || slug === "youtube" || slug === "sub") {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/go" || url.pathname.startsWith("/go/")) return handleShortRedirect(request, env, url);
    if (url.pathname === "/api/og") return handleOg(url);
    if (url.pathname === "/api/leads") return handleLeads(request, env);
    if (url.pathname === "/api/members") return handleMembers(request, env);
    if (url.pathname === "/api/giveaway") return handleGiveaway(request, env);
    if (url.pathname === "/api/utm-click") return handleUtmClick(request, env);
    if (url.pathname === "/api/utm-stats") return handleUtmStats(env);
    return env.ASSETS.fetch(request);
  },
};
