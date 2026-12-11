// Cloudflare Worker entry for Chronicles of Arda (Static Assets + D1 SQLite API + Dynamic OG SVG)
// Serves all 34 static pages at edge speed (unmetered bandwidth) & handles /api/* in <1ms.

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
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

async function handleUtmClick(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json().catch(() => ({}));
    const source = String(body.source || "direct").slice(0, 64);
    const medium = String(body.medium || "bio").slice(0, 64);
    const campaign = String(body.campaign || "links_hub").slice(0, 120);
    const targetId = String(body.targetId || "page_view").slice(0, 80);
    const path = String(body.path || "/links").slice(0, 120);
    const now = new Date().toISOString();
    if (env.DB) {
      await env.DB.prepare(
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
      await env.DB.prepare(
        "INSERT INTO utm_events (source, medium, campaign, target_id, path, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
        .bind(source, medium, campaign, targetId, path, now)
        .run();
    }
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "utm log failed" }, 500);
  }
}

async function handleUtmStats(env) {
  if (!env.DB) return json({ ok: true, bySource: [], byTarget: [] });
  try {
    await env.DB.prepare(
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
    const [bySource, byTarget] = await Promise.all([
      env.DB.prepare(
        "SELECT source, medium, COUNT(*) AS hits FROM utm_events GROUP BY source, medium ORDER BY hits DESC LIMIT 30"
      ).all(),
      env.DB.prepare(
        "SELECT target_id, COUNT(*) AS clicks FROM utm_events GROUP BY target_id ORDER BY clicks DESC LIMIT 30"
      ).all(),
    ]);
    return json({ ok: true, bySource: bySource.results || [], byTarget: byTarget.results || [] });
  } catch {
    return json({ ok: true, bySource: [], byTarget: [] });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/og") return handleOg(url);
    if (url.pathname === "/api/leads") return handleLeads(request, env);
    if (url.pathname === "/api/members") return handleMembers(request, env);
    if (url.pathname === "/api/giveaway") return handleGiveaway(request, env);
    if (url.pathname === "/api/utm-click") return handleUtmClick(request, env);
    if (url.pathname === "/api/utm-stats") return handleUtmStats(env);
    return env.ASSETS.fetch(request);
  },
};
