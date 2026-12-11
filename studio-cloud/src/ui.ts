export const LOGIN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MovieTime Studio Cloud — Executive Sign In</title>
<style>
  * { box-sizing:border-box; }
  body {
    font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Inter','Segoe UI',sans-serif;
    background:
      radial-gradient(960px 520px at 50% -10%, rgba(226,190,120,0.16), transparent 62%),
      radial-gradient(640px 420px at 15% 100%, rgba(224,90,63,0.12), transparent 60%),
      #07080B;
    color:#F4F2EC; margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px;
    -webkit-font-smoothing:antialiased;
  }
  .card {
    width:100%; max-width:440px;
    background:linear-gradient(180deg, rgba(22,26,36,0.94) 0%, rgba(13,15,22,0.97) 100%);
    border:1px solid rgba(255,255,255,0.09); border-top-color:rgba(226,190,120,0.38);
    border-radius:20px; padding:36px 34px;
    box-shadow:0 28px 80px rgba(0,0,0,0.65);
    backdrop-filter:blur(18px);
  }
  .crest-row { display:flex; align-items:center; gap:12px; margin-bottom:20px; }
  .crest {
    width:40px; height:40px; border-radius:11px;
    background:linear-gradient(135deg, rgba(226,190,120,0.28), rgba(224,90,63,0.22));
    border:1px solid rgba(226,190,120,0.5);
    display:flex; align-items:center; justify-content:center;
    box-shadow:0 6px 24px rgba(226,190,120,0.2);
  }
  .badge {
    display:inline-block; font-family:ui-monospace,Consolas,monospace;
    font-size:10px; font-weight:700; letter-spacing:0.12em; text-transform:uppercase;
    color:#E2BE78; background:rgba(226,190,120,0.12); border:1px solid rgba(226,190,120,0.32);
    padding:4px 10px; border-radius:999px;
  }
  h1 { font-family:Georgia,'Times New Roman',serif; font-weight:400; font-size:28px; margin:0 0 8px; letter-spacing:-0.01em; color:#FFF; }
  p { font-size:13px; color:#9CA3B2; margin:0 0 24px; line-height:1.55; }
  label { display:block; font-family:ui-monospace,Consolas,monospace; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:0.1em; color:#687082; margin-bottom:7px; }
  input {
    width:100%; padding:12px 14px; border-radius:11px;
    border:1px solid rgba(255,255,255,0.1); background:#090B10;
    font-size:14px; color:#FFF; margin-bottom:18px; outline:none; transition:border-color 0.15s;
  }
  input:focus { border-color:#E2BE78; }
  button {
    width:100%; padding:13px; border-radius:11px; border:1px solid rgba(255,240,200,0.35);
    background:linear-gradient(135deg, #E2BE78 0%, #C89B4B 100%);
    color:#0A0B0F; font-size:14px; font-weight:700; cursor:pointer; transition:filter 0.15s;
  }
  button:hover { filter:brightness(1.08); }
  button:disabled { opacity:0.5; cursor:default; }
  .err { display:none; margin-bottom:16px; padding:11px 13px; border-radius:10px; background:rgba(248,113,113,0.14); border:1px solid rgba(248,113,113,0.35); color:#FCA5A5; font-size:12.5px; }
  .foot { margin-top:20px; text-align:center; font-size:11px; color:#687082; font-family:ui-monospace,Consolas,monospace; }
</style>
</head>
<body>
  <div class="card">
    <div class="crest-row">
      <div class="crest">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E2BE78" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      </div>
      <span class="badge">Cloudflare Workers + R2 · Studio Cloud</span>
    </div>
    <h1>MovieTime Studio</h1>
    <p>Executive control plane for Chronicles of Arda — orchestrate Mac M5 Max &amp; RTX 3090 GPU nodes, zero-egress R2 cinema media, and 9-platform distribution.</p>
    <div id="err" class="err"></div>
    <form id="loginForm">
      <label for="email">Admin Email</label>
      <input id="email" type="email" autocomplete="username" required placeholder="karsten.haldan@gmail.com" />
      <label for="password">Password</label>
      <input id="password" type="password" autocomplete="current-password" required placeholder="Enter admin password" />
      <button id="submitBtn" type="submit">Enter Studio Control Plane</button>
    </form>
    <div class="foot">PBKDF2-SHA256 · HttpOnly HMAC · Cloudflare Global Edge</div>
  </div>
<script>
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('err');
  const btn = document.getElementById('submitBtn');
  err.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Authenticating...';
  try {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('email').value.trim(),
        password: document.getElementById('password').value,
      }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) {
      throw new Error(d.error || 'Invalid credentials');
    }
    location.href = '/';
  } catch (ex) {
    err.textContent = ex.message || 'Sign in failed';
    err.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Enter Studio Control Plane';
  }
});
</script>
</body>
</html>`;

export function renderStudioDashboardHtml(adminEmail: string, mustChangePassword = false): string {
  const safeEmail = adminEmail.replace(/[<>&"']/g, "");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MovieTime Studio Cloud — Chronicles of Arda</title>
<style>
  :root {
    --bg: #07080B;
    --panel: #12151E;
    --panel-soft: #171B26;
    --border: rgba(255, 255, 255, 0.08);
    --border-hi: rgba(226, 190, 120, 0.36);
    --ink: #F4F2EC;
    --ink-soft: #9CA3B2;
    --ink-muted: #687082;
    --gold: #E2BE78;
    --gold-soft: rgba(226, 190, 120, 0.13);
    --ember: #E05A3F;
    --ember-soft: rgba(224, 90, 63, 0.15);
    --ok: #22C55E;
    --ok-bg: rgba(34, 197, 94, 0.14);
    --err: #F87171;
    --err-bg: rgba(248, 113, 113, 0.14);
  }
  * { box-sizing:border-box; }
  body {
    font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Inter','Segoe UI',sans-serif;
    background:
      radial-gradient(1000px 460px at 50% -12%, rgba(226,190,120,0.11), transparent 62%),
      radial-gradient(700px 400px at 85% 5%, rgba(224,90,63,0.08), transparent 60%),
      var(--bg);
    color:var(--ink); margin:0; min-height:100vh;
    -webkit-font-smoothing:antialiased;
  }
  header {
    position:sticky; top:0; z-index:25;
    background:rgba(8,9,13,0.84); backdrop-filter:blur(20px);
    border-bottom:1px solid var(--border); padding:13px 26px;
  }
  .head-in { max-width:1420px; margin:0 auto; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; }
  .brand { display:flex; align-items:center; gap:11px; }
  .crest {
    width:32px; height:32px; border-radius:9px;
    background:linear-gradient(135deg, rgba(226,190,120,0.26), rgba(224,90,63,0.22));
    border:1px solid rgba(226,190,120,0.46);
    display:flex; align-items:center; justify-content:center;
    box-shadow:0 4px 18px rgba(226,190,120,0.16);
  }
  .brand h1 { font-family:Georgia,'Times New Roman',serif; font-weight:400; font-size:19px; margin:0; color:#FFF; letter-spacing:0.01em; }
  .pill {
    font-family:ui-monospace,Consolas,monospace; font-size:9.5px; font-weight:700;
    text-transform:uppercase; letter-spacing:0.1em; padding:4px 10px; border-radius:999px;
    background:var(--gold-soft); color:var(--gold); border:1px solid rgba(226,190,120,0.32);
  }
  nav {
    display:flex; gap:3px; background:rgba(255,255,255,0.04);
    border:1px solid var(--border); padding:4px; border-radius:11px; flex-wrap:wrap;
  }
  nav button {
    border:1px solid transparent; background:transparent; color:var(--ink-soft);
    font-size:12.2px; font-weight:600; padding:7px 13px; border-radius:8px; cursor:pointer;
    transition:all 0.15s ease;
  }
  nav button:hover { color:#FFF; background:rgba(255,255,255,0.05); }
  nav button.active {
    background:linear-gradient(135deg, rgba(226,190,120,0.2), rgba(226,190,120,0.06));
    border-color:rgba(226,190,120,0.34); color:#FFF;
  }

  .main { max-width:1420px; margin:0 auto; padding:26px 26px 52px; display:flex; flex-direction:column; gap:20px; }
  .grid4 { display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:14px; }
  .grid2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(390px,1fr)); gap:16px; }

  .card {
    background:linear-gradient(180deg, rgba(23,27,38,0.93) 0%, rgba(15,18,26,0.96) 100%);
    border:1px solid var(--border); border-top-color:rgba(255,255,255,0.12);
    border-radius:15px; padding:22px 24px;
    box-shadow:0 16px 40px rgba(0,0,0,0.32);
  }
  .stat {
    background:linear-gradient(180deg, rgba(23,27,38,0.95) 0%, rgba(14,17,24,0.97) 100%);
    border:1px solid var(--border); border-top-color:rgba(255,255,255,0.11);
    border-radius:15px; padding:18px 20px; position:relative; overflow:hidden;
  }
  .stat::after {
    content:''; position:absolute; top:0; left:0; right:0; height:2px;
    background:linear-gradient(90deg, transparent, rgba(226,190,120,0.5), transparent);
    opacity:0.65;
  }
  .stat label { display:block; font-family:ui-monospace,Consolas,monospace; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:0.09em; color:var(--ink-muted); margin-bottom:7px; }
  .stat strong { font-size:25px; font-weight:700; color:#FFF; font-variant-numeric:tabular-nums; }
  .stat .sub { font-size:11.8px; color:var(--ink-soft); margin-top:5px; }

  h2 { font-size:14.8px; font-weight:600; color:#FFF; margin:0 0 14px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
  .meta { font-size:12.2px; color:var(--ink-soft); }
  .btn {
    padding:8px 15px; border-radius:9px; border:1px solid rgba(255,255,255,0.12);
    font-size:12.2px; font-weight:600; cursor:pointer; background:#1F2433; color:#FFF;
    text-decoration:none; display:inline-flex; align-items:center; gap:6px; transition:all 0.15s;
  }
  .btn:hover { background:#2A3145; border-color:rgba(255,255,255,0.22); }
  .btn.accent {
    background:linear-gradient(135deg, #E2BE78 0%, #C89B4B 100%);
    color:#0B0C10; border-color:rgba(255,240,200,0.4); font-weight:700;
  }
  .btn.accent:hover { filter:brightness(1.08); }
  .btn.ghost { background:rgba(255,255,255,0.04); color:var(--ink); border-color:var(--border); }
  .btn.ghost:hover { background:rgba(255,255,255,0.09); border-color:var(--border-hi); }
  .btn.sm { padding:5px 10px; font-size:11px; border-radius:7px; }
  .row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }

  input, select, textarea {
    width:100%; padding:10px 13px; border-radius:9px;
    border:1px solid var(--border); background:#090B10; font-size:13px; color:#FFF;
    font-family:inherit; outline:none; transition:border-color 0.15s;
  }
  input:focus, select:focus, textarea:focus { border-color:var(--gold); }
  textarea { resize:vertical; }
  label.fld { display:block; font-family:ui-monospace,Consolas,monospace; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; color:var(--ink-muted); margin-bottom:6px; }

  table { width:100%; border-collapse:collapse; font-size:12.5px; }
  th { text-align:left; font-family:ui-monospace,Consolas,monospace; font-size:10px; text-transform:uppercase; letter-spacing:0.08em; color:var(--ink-muted); border-bottom:1px solid var(--border); padding:9px 10px; }
  td { padding:10px 10px; border-bottom:1px solid rgba(255,255,255,0.05); vertical-align:middle; color:var(--ink); }
  tr:hover td { background:rgba(255,255,255,0.02); }

  .tag { display:inline-block; padding:3px 9px; border-radius:999px; font-size:10px; font-weight:700; text-transform:uppercase; font-family:ui-monospace,Consolas,monospace; letter-spacing:0.04em; }
  .tag.ok { background:var(--ok-bg); color:#4ADE80; border:1px solid rgba(34,197,94,0.28); }
  .tag.run { background:var(--ember-soft); color:#FB927A; border:1px solid rgba(224,90,63,0.34); }
  .tag.gold { background:var(--gold-soft); color:var(--gold); border:1px solid rgba(226,190,120,0.34); }
  .tag.wait { background:rgba(255,255,255,0.07); color:var(--ink-soft); }
  .tag.err { background:var(--err-bg); color:var(--err); border:1px solid rgba(248,113,113,0.3); }

  .dot { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:7px; background:#4B5563; }
  .dot.on { background:var(--ok); box-shadow:0 0 10px rgba(34,197,94,0.75); }
  .dot.busy { background:#F59E0B; box-shadow:0 0 10px rgba(245,158,11,0.85); }

  .tab { display:none; }
  .tab.active { display:flex; flex-direction:column; gap:18px; }

  .prog-track { height:6px; border-radius:999px; background:rgba(255,255,255,0.08); overflow:hidden; width:120px; display:inline-block; vertical-align:middle; margin-right:8px; }
  .prog-fill { height:100%; background:linear-gradient(90deg, var(--gold), var(--ember)); border-radius:999px; }

  .media-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(275px,1fr)); gap:16px; }
  .media-card {
    border:1px solid var(--border); border-radius:13px; overflow:hidden; background:#0D1017;
    transition:transform 0.16s, border-color 0.16s, box-shadow 0.16s;
  }
  .media-card:hover { transform:translateY(-2px); border-color:var(--border-hi); box-shadow:0 14px 34px rgba(0,0,0,0.45); }
  .media-card img, .media-card video { width:100%; height:164px; object-fit:cover; background:#050608; display:block; }
  .media-body { padding:11px 13px; }
  code { background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.08); padding:2px 6px; border-radius:5px; font-size:11.2px; color:var(--gold); font-family:ui-monospace,Consolas,monospace; }
  .notice { padding:12px 16px; border-radius:11px; font-size:12.8px; display:none; font-weight:500; }
  .notice.ok { background:rgba(34,197,94,0.14); border:1px solid rgba(34,197,94,0.34); color:#86EFAC; }
  .notice.err { background:rgba(248,113,113,0.14); border:1px solid rgba(248,113,113,0.35); color:#FCA5A5; }
  .sub-box { border:1px solid var(--border); border-radius:12px; padding:16px; background:rgba(7,8,11,0.52); }
</style>
</head>
<body>
<header>
  <div class="head-in">
    <div class="brand">
      <div class="crest">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#E2BE78" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      </div>
      <h1>MovieTime Studio</h1>
      <span class="pill">Cloud Edge · R2 Cinema Vault</span>
    </div>
    <nav id="tabs">
      <button class="active" onclick="showTab('overview', this)">Overview &amp; Links</button>
      <button onclick="showTab('ai', this)">AI Director Chat</button>
      <button onclick="showTab('cast', this)">Cast &amp; Characters</button>
      <button onclick="showTab('explainers', this)">Explainer Studio</button>
      <button onclick="showTab('wizard', this)">Setup Wizard</button>
      <button onclick="showTab('fleet', this)">GPU Fleet &amp; Models</button>
      <button onclick="showTab('queue', this)">Render Queue</button>
      <button onclick="showTab('media', this)">R2 Vault</button>
      <button onclick="showTab('syndication', this)">Podcast &amp; 9-Platform</button>
      <button onclick="showTab('admin', this)">Admin</button>
    </nav>
    <div class="row">
      <span class="meta">${safeEmail}</span>
      <button class="btn ghost sm" onclick="loadAll()">Sync</button>
      <button class="btn ghost sm" onclick="logout()">Sign Out</button>
    </div>
  </div>
</header>

<div id="firstLoginModal" style="display:${mustChangePassword ? "flex" : "none"};position:fixed;inset:0;z-index:99;background:rgba(5,6,9,0.82);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:24px">
  <div style="width:100%;max-width:440px;background:linear-gradient(180deg,#161A24,#0E1017);border:1px solid rgba(226,190,120,0.4);border-radius:20px;padding:30px;box-shadow:0 28px 70px rgba(0,0,0,0.65)">
    <div class="pill" style="margin-bottom:14px">One-Time Login Security Check</div>
    <h2 style="font-family:Georgia,serif;font-weight:400;font-size:23px;margin:0 0 8px">Set Your Permanent Admin Password</h2>
    <p class="meta" style="margin:0 0 18px;line-height:1.55">You signed in with a one-time temporary password. Choose your own permanent password (at least 10 characters) — the one-time code will be invalidated immediately.</p>
    <div id="flErr" class="notice err" style="margin-bottom:12px"></div>
    <div style="display:flex;flex-direction:column;gap:12px">
      <div>
        <label class="fld">New Permanent Password (min 10 chars)</label>
        <input id="flNewPw" type="password" autocomplete="new-password" placeholder="Choose a strong password" />
      </div>
      <div>
        <label class="fld">Confirm New Password</label>
        <input id="flConfPw" type="password" autocomplete="new-password" placeholder="Re-enter your new password" />
      </div>
      <button id="flSaveBtn" class="btn accent" style="padding:12px;justify-content:center" onclick="completeFirstLoginPassword()">Save Permanent Password &amp; Enter Studio</button>
    </div>
  </div>
</div>

<div class="main">
  <div id="banner" class="notice"></div>

  <!-- TAB 1b: INTERACTIVE WORKFLOW & MODEL SETUP WIZARD -->
  <section id="tab-wizard" class="tab">
    <div class="card">
      <h2>
        <span>Workflow &amp; AI Model Setup Wizard (Mac M5 Max + Windows RTX 3090)</span>
        <span class="pill">Live Multi-Machine Inventory</span>
      </h2>
      <p class="meta" style="margin:0 0 16px">Select a production workflow below to inspect which AI models are cached on each machine and trigger 1-click remote downloads or model activation directly across your GPU fleet.</p>
      <div class="grid4" id="wizWorkflows" style="margin-bottom:18px"></div>
      <div id="wizDetail" class="sub-box"></div>
    </div>
  </section>

  <!-- TAB 1: OVERVIEW & PUBLISHED EMPIRE LINKS -->
  <section id="tab-overview" class="tab active">
    <div class="grid4">
      <div class="stat"><label>Online GPU Fleet</label><strong id="st-workers">0</strong><div class="sub" id="st-workers-sub">Mac M5 Max + Windows RTX 3090</div></div>
      <div class="stat"><label>Active Render Queue</label><strong id="st-jobs">0</strong><div class="sub" id="st-jobs-sub">Pull-queue ready ($0 GPU cloud fees)</div></div>
      <div class="stat"><label>Cloudflare R2 Vault</label><strong id="st-media">0</strong><div class="sub" id="st-media-sub">movietime-studio-media · $0 egress</div></div>
      <div class="stat"><label>Published Links &amp; Channels</label><strong id="st-links">0</strong><div class="sub" id="st-comp">Companion v2.1.0</div></div>
    </div>

    <div class="card">
      <h2>
        <span>Live Channels, Shopify Stores &amp; Ecosystem Launchpad</span>
        <button class="btn ghost sm" onclick="toggleAddLinkBox()">+ Add Channel / Store / Video Link</button>
      </h2>
      <div id="addLinkBox" class="sub-box" style="display:none;margin-bottom:14px">
        <div class="grid4" style="margin-bottom:10px">
          <div>
            <label class="fld">Category</label>
            <select id="lkCat">
              <option value="channel">YouTube / Social Channel</option>
              <option value="store">Shopify Merch Store</option>
              <option value="website">Website / Funnel</option>
              <option value="podcast">Podcast Feed / Show</option>
              <option value="youtube_long">Published Long-Form Video</option>
              <option value="youtube_short">Published Short / Reel / TikTok</option>
            </select>
          </div>
          <div>
            <label class="fld">Platform</label>
            <input id="lkPlat" placeholder="e.g. YouTube, Shopify, TikTok, Spotify" />
          </div>
          <div>
            <label class="fld">Title</label>
            <input id="lkTitle" placeholder="e.g. Chronicles of Arda Shopify Store" />
          </div>
          <div>
            <label class="fld">Live URL</label>
            <input id="lkUrl" placeholder="https://..." />
          </div>
        </div>
        <div class="row">
          <button class="btn accent sm" onclick="saveNewLink()">Save Link to Studio</button>
          <button class="btn ghost sm" onclick="toggleAddLinkBox()">Cancel</button>
        </div>
      </div>
      <div id="empireCards" class="grid4" style="margin-bottom:16px"></div>

      <h2 style="margin-top:8px">
        <span>Published Videos, Shorts &amp; Distribution Links</span>
        <select id="linkFilter" onchange="renderLinks()" style="width:auto;padding:5px 11px;font-size:11.5px">
          <option value="all">All Published Uploads</option>
          <option value="youtube_long">YouTube Long-Form</option>
          <option value="youtube_short">YouTube Shorts</option>
          <option value="social">TikTok / IG / X / Podcast</option>
        </select>
      </h2>
      <div style="max-height:290px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;background:#090B10">
        <table>
          <thead><tr><th>Platform</th><th>Published Title</th><th>Views</th><th>Status</th><th>Direct Link</th></tr></thead>
          <tbody id="publishedLinksBody"><tr><td colspan="5" class="meta">Loading published ecosystem links...</td></tr></tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h2>Synced Cinema Projects &amp; Series Production Matrix</h2>
      <div id="projectsList" class="meta">Loading projects from Cloudflare D1...</div>
    </div>
  </section>

  <!-- TAB 1c: AI DIRECTOR CHAT COPILOT -->
  <section id="tab-ai" class="tab">
    <div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(320px,1fr);gap:16px;align-items:start">
      <div class="card">
        <h2>
          <span>Executive AI Film Director Chat (Brainstorm &amp; Auto-Generate)</span>
          <button class="btn ghost sm" onclick="clearAiChat()">Clear Chat</button>
        </h2>
        <div id="aiChatStream" style="height:430px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:14px;border-radius:12px;background:#080A0F;border:1px solid var(--border);margin-bottom:14px">
          <div class="meta">Tell the AI Director what to create — e.g. <code>Generate a next-gen Explainer portrait of Galadriel on my RTX 3090</code> or <code>Write a 9:16 viral Short script about Morgoth vs Fingolfin</code>.</div>
        </div>
        <div class="row" style="gap:8px;margin-bottom:10px">
          <button class="btn ghost sm" onclick="quickAiPrompt('Generate a next-gen Explainer & Documentary character portrait of Galadriel in 65mm cinematic realism')">+ Explainer Cast Portrait</button>
          <button class="btn ghost sm" onclick="quickAiPrompt('Create a 9:16 viral Short explainer script about why Morgoth feared Ungoliant')">+ Viral Short Explainer</button>
          <button class="btn ghost sm" onclick="quickAiPrompt('Generate a sweeping 65mm cinema video shot of Gondolin gleaming beneath encircling mountains')">+ Cinema Video Shot</button>
        </div>
        <div style="display:flex;gap:10px">
          <textarea id="aiChatInput" rows="2" placeholder="Describe any character, explainer video, viral Short, or cinema shot — or paste a ChatGPT Plus JSON plan to auto-queue..."></textarea>
          <button id="aiSendBtn" class="btn accent" style="flex-shrink:0;padding:0 20px" onclick="sendAiChat()">Send &amp; Plan</button>
        </div>
      </div>

      <div class="card">
        <h2>AI Engine &amp; ChatGPT Bridge</h2>
        <div class="meta" style="margin-bottom:12px;line-height:1.55">
          <strong>Note on ChatGPT Plus:</strong> OpenAI keeps consumer ChatGPT Plus web logins separate from third-party APIs. Connect an <strong>OpenAI API key</strong>, <strong>Free Gemini API key</strong>, or <strong>Local Ollama</strong> below — OR use the <strong>1-Click ChatGPT Plus Web Bridge</strong> for $0 extra cost!
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px">
          <div>
            <label class="fld">AI Provider</label>
            <select id="aiProvider">
              <option value="local_director">Built-In Smart Studio Director ($0 · No Key Needed)</option>
              <option value="openai">OpenAI API (GPT-4o / GPT-4.1)</option>
              <option value="gemini">Google Gemini API (2.5 Flash / Pro · Free Tier)</option>
              <option value="custom_openai">Custom OpenAI-Compatible / Local Ollama</option>
            </select>
          </div>
          <div>
            <label class="fld">Model Name</label>
            <input id="aiModel" placeholder="gpt-4o / gemini-2.5-flash" value="gpt-4o" />
          </div>
          <div>
            <label class="fld">Custom Base URL (Optional / Ollama)</label>
            <input id="aiBaseUrl" placeholder="https://api.openai.com/v1" />
          </div>
          <div>
            <label class="fld">API Key <span id="aiKeyState" class="tag wait">Not Set</span></label>
            <input id="aiApiKey" type="password" placeholder="sk-... or AIza... (stored encrypted in Cloud D1)" />
          </div>
          <button class="btn accent" style="justify-content:center" onclick="saveAiSettings()">Save AI Engine Settings</button>
        </div>

        <div class="sub-box">
          <div style="font-weight:700;font-size:12.5px;color:#E2BE78;margin-bottom:6px">Use Your ChatGPT Plus Subscription ($0 API Cost)</div>
          <div class="meta" style="margin-bottom:10px;line-height:1.5">Click below to copy our Director System Prompt, paste it into your ChatGPT Plus tab to brainstorm anything, then paste ChatGPT's JSON reply into the chat box on the left to auto-generate on your RTX 3090!</div>
          <button class="btn ghost sm" style="width:100%;justify-content:center" onclick="copyChatGptBridgePrompt()">Copy Director Prompt for ChatGPT Plus</button>
        </div>
      </div>
    </div>
  </section>

  <!-- TAB 1d: CAST & CHARACTERS STUDIO (STRICT LOCKED SERIES VS EDITABLE EXPLAINER CAST!) -->
  <section id="tab-cast" class="tab">
    <div class="card">
      <h2>
        <span>Cast &amp; Character Continuity Studio (Series Canon Strictly Protected)</span>
        <div class="row">
          <button class="btn ghost sm" id="colBtnSeries" onclick="setCastCollection('series_canon')">🔒 Animated Series Canon (LOCKED)</button>
          <button class="btn accent sm" id="colBtnExplainer" onclick="setCastCollection('explainer_hd')">✨ Explainer &amp; Doc Cast (Next-Gen)</button>
          <button class="btn ghost sm" id="colBtnMovie" onclick="setCastCollection('feature_movie')">🎬 Phase 3 Movie Cast</button>
        </div>
      </h2>
      <div id="castCollectionBanner" class="sub-box" style="margin-bottom:16px"></div>

      <div id="castActionRow" class="row" style="justify-content:space-between;margin-bottom:16px">
        <div class="row">
          <select id="castTargetNode" style="width:auto;padding:7px 12px;font-size:12px">
            <option value="nvidia_cuda">Windows Desktop (RTX 3090 · FLUX / H3 / SDXL)</option>
            <option value="apple_mlx_mps">MacBook Pro (Apple M5 Max · MLX)</option>
            <option value="any">Auto (Fastest Free GPU)</option>
          </select>
          <button class="btn accent" onclick="batchGenerateCastCollection()">Regenerate ALL Characters in This Collection</button>
        </div>
        <button class="btn ghost sm" onclick="toggleNewCharBox()">+ Add New Character to Collection</button>
      </div>

      <div id="newCharBox" class="sub-box" style="display:none;margin-bottom:16px">
        <div class="grid2" style="margin-bottom:10px">
          <div><label class="fld">Character Name</label><input id="ncName" placeholder="e.g. Tom Bombadil, Gandalf the Grey, Gothmog" /></div>
          <div><label class="fld">Role</label><input id="ncRole" placeholder="e.g. Explainer Lead / Enigma" /></div>
        </div>
        <div style="margin-bottom:10px"><label class="fld">65mm Portrait Prompt DNA</label><textarea id="ncPrompt" rows="2" placeholder="Ultra-detailed 65mm cinematic documentary portrait..."></textarea></div>
        <div class="row">
          <button class="btn accent sm" onclick="createNewCastChar()">Create Character</button>
          <button class="btn ghost sm" onclick="toggleNewCharBox()">Cancel</button>
        </div>
      </div>

      <div id="castGrid" class="media-grid"></div>
    </div>
  </section>

  <!-- TAB 1e: CLOUD EXPLAINER & DOCUMENTARY STUDIO -->
  <section id="tab-explainers" class="tab">
    <div class="grid2">
      <div class="card">
        <h2>Cloud Explainer &amp; Viral Documentary Builder</h2>
        <div class="meta" style="margin-bottom:12px">Select a ready-made blueprint or write a custom script — Companion renders 1080p24 video on CPU (zero GPU contention!) with Cinema Foley sidechain mastering (-14 LUFS) and streams the finished MP4 directly into Cloudflare R2.</div>
        <div class="row" style="margin-bottom:12px">
          <button class="btn ghost sm" onclick="loadCloudBlueprint('nirnaeth')">Load: Nirnaeth Tactical Battle</button>
          <button class="btn ghost sm" onclick="loadCloudBlueprint('power')">Load: Cosmic Power Hierarchy</button>
          <button class="btn ghost sm" onclick="loadCloudBlueprint('elvish')">Load: Elvish Word Short (9:16)</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:11px">
          <div><label class="fld">Documentary / Short Title</label><input id="expTitle" placeholder="e.g. Why Morgoth Feared Ungoliant More Than the Valar" /></div>
          <div class="grid4">
            <div>
              <label class="fld">Format</label>
              <select id="expFmt"><option value="16x9">16:9 Cinema (YouTube)</option><option value="9x16">9:16 Vertical (Shorts/TikTok)</option></select>
            </div>
            <div>
              <label class="fld">Language</label>
              <select id="expLang">
                <option value="en-gb">English (UK Chronicler)</option>
                <option value="es-es">Español (España)</option>
                <option value="es-mx">Español (LATAM)</option>
                <option value="pt-br">Português (Brasil)</option>
                <option value="fr-fr">Français</option>
                <option value="de-de">Deutsch</option>
              </select>
            </div>
            <div>
              <label class="fld">Cinema Foley (-14 LUFS)</label>
              <select id="expFoley">
                <option value="valinor_harp">Valinor Harp + Sidechain</option>
                <option value="battle_wind">Highland Battle Wind</option>
                <option value="rain_hearth">Soft Rain &amp; Hearth</option>
                <option value="none">No Procedural Foley</option>
              </select>
            </div>
            <div>
              <label class="fld">Presenter</label>
              <select id="expAvatar">
                <option value="none">Pure Illustrated Cinema</option>
                <option value="local_portrait">Chronicler PiP ($0)</option>
                <option value="heygen">HeyGen Avatar (API v2)</option>
              </select>
            </div>
          </div>
          <div><label class="fld">Narration Script (Blank lines create Documentary Chapters &amp; B-Roll Cuts)</label><textarea id="expScript" rows="7" placeholder="Paste or write your script here..."></textarea></div>
          <div><label class="fld">Pinned Debate Comment Question</label><input id="expDebate" placeholder="e.g. Could Maedhros have won without Uldor's treachery?" /></div>
          <button class="btn accent" style="justify-content:center;padding:11px" onclick="dispatchCloudExplainer()">Queue Explainer Render to Companion (Zero GPU)</button>
        </div>
      </div>

      <div class="card">
        <h2>Explainer Cast &amp; Rendering Notes</h2>
        <div class="sub-box" style="margin-bottom:14px">
          <div style="font-weight:700;color:#E2BE78;margin-bottom:6px">Automatic Continuity Isolation</div>
          <div class="meta" style="line-height:1.6">Explainers &amp; Documentaries pull from your <strong>Explainer &amp; Doc Cast</strong> collection and pure First Age oil plates — while your <strong>Animated Series Canon</strong> stays 100% locked to <em>The Silmarillion Illustrated</em> Parts I–XII.</div>
        </div>
        <div class="sub-box">
          <div style="font-weight:700;color:#FFF;margin-bottom:6px">3-Layer Cinema Broadcast Audio</div>
          <div class="meta" style="line-height:1.6">Every cloud explainer automatically applies procedural foley + Valinor orchestral score ducked cleanly beneath narration via FFmpeg <code>sidechaincompress</code> and mastered to YouTube/Spotify <code>-14 LUFS</code>.</div>
        </div>
      </div>
    </div>
  </section>

  <!-- TAB 2: GPU FLEET -->
  <section id="tab-fleet" class="tab">
    <div class="card">
      <h2>Connected GPU Nodes &amp; Full Model Inventories</h2>
      <p class="meta" style="margin:0 0 16px">Both your MacBook Pro and Windows RTX 3090 connect outbound over HTTPS — sign in inside Companion v2.0.0 with your email &amp; password (zero port-forwarding, zero manual tokens).</p>
      <div id="fleetGrid" class="grid2"></div>
    </div>
  </section>

  <!-- TAB 3: RENDER QUEUE -->
  <section id="tab-queue" class="tab">
    <div class="grid2">
      <div class="card">
        <h2>Dispatch Cloud-to-GPU Render Job</h2>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="row">
            <div style="flex:1">
              <label class="fld">Job Type</label>
              <select id="jType">
                <option value="image">Keyframe Image (PNG -> R2)</option>
                <option value="video">Cinema Video Shot (MP4 -> R2)</option>
              </select>
            </div>
            <div style="flex:1">
              <label class="fld">Target Compute Node</label>
              <select id="jBackend">
                <option value="any">Auto (Fastest Free Local GPU · $0)</option>
                <option value="apple_mlx_mps">MacBook Pro (Apple Silicon MLX · $0)</option>
                <option value="nvidia_cuda">Windows Desktop (RTX 3090 CUDA · $0)</option>
                <option value="hero_cloud_cinema">Hero Cloud Cinema Tier (Veo 3.1 / Seedance / Kling Pro)</option>
              </select>
            </div>
          </div>
          <div>
            <label class="fld">Shot / Scene Label</label>
            <input id="jLabel" placeholder="e.g. Part V Scene 1 — Beren Meets Lúthien" />
          </div>
          <div>
            <label class="fld">Cinematic Direction Prompt</label>
            <textarea id="jPrompt" rows="4" placeholder="Epic 65mm mythic fantasy cinema still or moving shot prompt..."></textarea>
          </div>
          <div class="row">
            <div style="flex:1">
              <label class="fld">Resolution</label>
              <select id="jSize">
                <option value="1024x576">1024x576 (16:9 Keyframe)</option>
                <option value="768x448">768x448 (LTX-2.3 Video)</option>
                <option value="1280x720">1280x720 (HD 720p)</option>
                <option value="576x1024">576x1024 (9:16 Short)</option>
              </select>
            </div>
            <div style="flex:1">
              <label class="fld">Input Keyframe R2 Key (Video I2V)</label>
              <input id="jInputKey" placeholder="Optional: projects/.../kf.png" />
            </div>
          </div>
          <button class="btn accent" style="justify-content:center;padding:11px" onclick="enqueueJob()">Dispatch Job to GPU Fleet</button>
        </div>
      </div>

      <div class="card">
        <h2>Live Pull-Queue Jobs</h2>
        <div style="overflow-x:auto">
          <table>
            <thead><tr><th>Job</th><th>Node</th><th>Status</th><th>Output</th><th>Actions</th></tr></thead>
            <tbody id="jobsBody"><tr><td colspan="5" class="meta">No jobs queued yet.</td></tr></tbody>
          </table>
        </div>
      </div>
    </div>
  </section>

  <!-- TAB 4: R2 MEDIA VAULT -->
  <section id="tab-media" class="tab">
    <div class="card">
      <h2>
        <span>Cloudflare R2 Cinema Vault (<code>movietime-studio-media</code> · $0 Egress)</span>
        <div class="row">
          <select id="mediaFilter" onchange="renderMedia()" style="width:auto;padding:6px 12px;font-size:12px">
            <option value="all">All Assets</option>
            <option value="video">Videos &amp; Explainers</option>
            <option value="image">Images, Plates &amp; Cast</option>
            <option value="short">Global Shorts</option>
          </select>
          <label class="btn sm accent" style="cursor:pointer">
            Upload File to R2
            <input id="r2FileInput" type="file" style="display:none" onchange="uploadToR2(this)" />
          </label>
        </div>
      </h2>
      <div id="mediaGrid" class="media-grid"></div>
    </div>
  </section>

  <!-- TAB 4b: PODCAST RSS & 9-PLATFORM SYNDICATION -->
  <section id="tab-syndication" class="tab">
    <div class="card">
      <h2>
        <span>Live Spotify &amp; Apple Podcasts RSS Feed (Cloudflare R2 · $0 Egress)</span>
        <a id="rssFeedBtn" href="/podcast/feed.xml" target="_blank" class="btn accent sm">Open RSS XML ↗</a>
      </h2>
      <p class="meta" style="margin:0 0 14px">Paste <code id="rssFeedUrl">https://studio.chroniclesofarda.com/podcast/feed.xml</code> into <strong>Spotify for Creators</strong> &amp; <strong>Apple Podcasts Connect</strong> once — every new episode auto-publishes globally with $0 hosting or bandwidth cost.</p>
      <table>
        <thead><tr><th>Ep</th><th>Podcast Episode</th><th>Direct R2 Audio Stream</th><th>Size</th></tr></thead>
        <tbody id="podcastBody"><tr><td colspan="4" class="meta">No podcast episodes published yet.</td></tr></tbody>
      </table>
    </div>

    <div class="card">
      <h2>9-Platform Distribution Queue (TikTok · IG Reels · FB Reels · X · Pinterest)</h2>
      <table>
        <thead><tr><th>Platform</th><th>Lang</th><th>Title &amp; Hashtags</th><th>Media</th><th>Status</th></tr></thead>
        <tbody id="syndBody"><tr><td colspan="5" class="meta">No cross-post items queued yet.</td></tr></tbody>
      </table>
    </div>
  </section>

  <!-- TAB 5: SECURITY & ADMIN -->
  <section id="tab-admin" class="tab">
    <div class="grid2">
      <div class="card">
        <h2>Change Admin Password</h2>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div>
            <label class="fld">Current Password</label>
            <input id="curPw" type="password" />
          </div>
          <div>
            <label class="fld">New Password (min 10 chars)</label>
            <input id="newPw" type="password" />
          </div>
          <button class="btn accent" style="justify-content:center" onclick="changePassword()">Update Admin Password</button>
        </div>
      </div>
      <div class="card">
        <h2>Connect Mac &amp; Windows GPU Companions</h2>
        <p class="meta" style="line-height:1.7">
          1. Open Companion Workstation at <code>http://127.0.0.1:8789</code> on your Mac or Windows Desktop.<br/>
          2. In <strong>Studio &amp; Cloud Sync</strong>, sign in with your Cloud Studio <strong>Email &amp; Password</strong> (no token copy-pasting needed!).<br/>
          3. Companion automatically receives its secure pairing token AND discovers your Mac LAN IP.<br/>
          4. Need the raw token for an older Companion version? Reveal and copy it below:
        </p>
        <div class="row" style="margin-top:12px">
          <button class="btn ghost sm" onclick="revealWorkerToken()">Reveal &amp; Copy Worker Token</button>
          <code id="tokDisplay" style="display:none;word-break:break-all"></code>
        </div>
      </div>
    </div>
  </section>
</div>

<script>
function showBanner(msg, ok = true) {
  const b = document.getElementById('banner');
  b.className = 'notice ' + (ok ? 'ok' : 'err');
  b.textContent = msg;
  b.style.display = 'block';
  setTimeout(() => { b.style.display = 'none'; }, 5000);
}
function showTab(name, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}
function isOnline(ts) {
  if (!ts) return false;
  const d = new Date(ts.endsWith('Z') ? ts : ts.replace(' ', 'T') + 'Z');
  return (Date.now() - d.getTime()) < 45000;
}
function statusTag(s) {
  if (s === 'completed' || s === 'approved' || s === 'ready') return '<span class="tag ok">' + s + '</span>';
  if (s === 'claimed' || s === 'running') return '<span class="tag run">' + s + '</span>';
  if (s === 'failed' || s === 'cancelled') return '<span class="tag err">' + s + '</span>';
  return '<span class="tag wait">' + s + '</span>';
}

async function loadAll() {
  const r = await fetch('/api/dashboard', { cache: 'no-store' });
  if (r.status === 401) { location.href = '/login'; return; }
  const d = await r.json();

  const workers = d.workers || [];
  const onlineCount = workers.filter(w => isOnline(w.last_seen_at)).length;
  document.getElementById('st-workers').textContent = onlineCount + ' / ' + workers.length;
  document.getElementById('st-jobs').textContent = (d.jobs || []).filter(j => j.status === 'queued' || j.status === 'claimed').length;
  document.getElementById('st-media').textContent = (d.media || []).length;
  document.getElementById('st-links').textContent = (d.publishedLinks || []).length;
  document.getElementById('st-comp').textContent = 'Companion v' + (d.companionVersion || '2.1.0');

  window.__links = d.publishedLinks || [];
  window.__cast = d.castProfiles || [];
  window.__aiMessages = d.aiMessages || [];
  renderLinks();
  renderCast();
  renderAiChat();
  if (d.aiSettings && !window.__aiSettingsLoaded) {
    window.__aiSettingsLoaded = true;
    document.getElementById('aiProvider').value = d.aiSettings.provider || 'local_director';
    document.getElementById('aiModel').value = d.aiSettings.model || 'gpt-4o';
    document.getElementById('aiBaseUrl').value = d.aiSettings.baseUrl || '';
    const ks = document.getElementById('aiKeyState');
    ks.className = d.aiSettings.hasApiKey ? 'tag ok' : 'tag wait';
    ks.textContent = d.aiSettings.hasApiKey ? 'KEY SAVED' : 'Not Set';
  }

  // Projects + Episodes with Cinema Progress Bars
  const pl = document.getElementById('projectsList');
  if (!d.projects?.length) {
    pl.innerHTML = '<div class="meta">No projects synced yet. Run <code>scripts/sync_studio_to_cloud.py</code> on your Mac to sync The Silmarillion Illustrated.</div>';
  } else {
    pl.innerHTML = d.projects.map(p => {
      const eps = (d.episodes || []).filter(e => e.project_id === p.id);
      return '<div class="sub-box" style="margin-bottom:14px">' +
        '<div class="row" style="justify-content:space-between"><strong style="font-size:15px;color:#FFF">' + p.title + '</strong><span class="tag gold">' + p.ready_shots + ' / ' + p.total_shots + ' shots ready</span></div>' +
        '<div class="meta" style="margin:5px 0 14px">' + (p.author || '') + ' · ' + p.aspect_ratio + ' · ' + p.episode_count + ' parts · ' + p.cast_count + ' cast</div>' +
        '<table><thead><tr><th>Part</th><th>Title</th><th>Production Progress</th><th>Status</th></tr></thead><tbody>' +
        eps.map(e => {
          const pct = e.total_shots ? Math.min(100, Math.round((e.ready_shots / e.total_shots) * 100)) : 0;
          return '<tr><td><code>Part ' + e.episode_number + '</code></td><td><strong>' + e.title + '</strong></td><td><span class="prog-track"><span class="prog-fill" style="width:' + pct + '%"></span></span><span class="meta">' + e.ready_shots + ' / ' + e.total_shots + ' (' + pct + '%)</span></td><td>' + statusTag(e.status) + '</td></tr>';
        }).join('') +
        '</tbody></table></div>';
    }).join('');
  }

  // GPU Fleet + Full Per-Machine Model Inventory
  window.__workers = workers;
  const fg = document.getElementById('fleetGrid');
  if (!workers.length) {
    fg.innerHTML = '<div class="meta">No GPU workers have checked in yet. Sign into Companion v2.0.0 on your Mac or Windows Desktop.</div>';
  } else {
    fg.innerHTML = workers.map(w => {
      const on = isOnline(w.last_seen_at);
      const mem = w.vram_total_mb ? ((w.vram_used_mb/1024).toFixed(1) + ' / ' + (w.vram_total_mb/1024).toFixed(1) + ' GB') : (w.ram_total_gb + ' GB RAM');
      const models = Array.isArray(w.models) ? w.models : [];
      const cachedCnt = models.filter(m => m.downloaded).length;
      const modelRows = models.map(m => {
        const st = m.active ? '<span class="tag ok">ACTIVE</span>' : (m.downloading ? '<span class="tag run">DL...</span>' : (m.downloaded ? '<span class="tag gold">CACHED</span>' : '<span class="tag wait">REMOTE</span>'));
        const btn = m.active
          ? ''
          : (m.downloaded
              ? '<button class="btn accent sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'select_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">Activate</button>'
              : '<button class="btn ghost sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'download_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">Download (' + m.sizeGb + 'GB)</button>');
        return '<tr><td><strong>' + m.name + '</strong><div class="meta"><code>' + m.id + '</code></div></td><td>' + m.kind + '</td><td>' + st + '</td><td>' + btn + '</td></tr>';
      }).join('');
      return '<div class="sub-box">' +
        '<div class="row" style="justify-content:space-between"><strong style="color:#FFF"><span class="dot ' + (w.busy ? 'busy' : (on ? 'on' : '')) + '"></span>' + w.worker_name + '</strong><span class="tag ' + (on ? 'ok' : 'wait') + '">' + (w.busy ? 'Rendering' : (on ? 'Online' : 'Offline')) + '</span></div>' +
        '<div class="meta" style="margin:6px 0">' + w.gpu_name + ' · <code>' + w.backend + '</code> · v' + w.version + ' · Local Studio: <strong>' + (w.studioConnected ? 'Synced' : 'Cloud Only') + '</strong></div>' +
        '<div class="meta">Memory: <strong style="color:#FFF">' + mem + '</strong> · SSD Free: <strong style="color:#FFF">' + (w.ssdFreeGb || '—') + ' GB</strong> · Models Cached: <strong style="color:#E2BE78">' + cachedCnt + '/' + models.length + '</strong></div>' +
        '<div class="meta" style="margin-top:5px">Active Video: <code>' + (w.video_model || '—') + '</code> · Image: <code>' + (w.image_model || '—') + '</code></div>' +
        (models.length ? '<div style="margin-top:12px;max-height:250px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;background:#090B10"><table><thead><tr><th>Model</th><th>Kind</th><th>Status</th><th>Remote</th></tr></thead><tbody>' + modelRows + '</tbody></table></div>' : '') +
        '<div class="row" style="margin-top:12px">' +
        '<button class="btn ghost sm" onclick="toggleWorkerPause(\\'' + w.worker_id + '\\',' + (w.paused ? 'false' : 'true') + ')">' + (w.paused ? 'Resume Node' : 'Pause Node') + '</button>' +
        '<span class="meta">Last seen: ' + w.last_seen_at + ' UTC</span></div></div>';
    }).join('');
  }
  renderWizard();

  // Jobs Table
  const jb = document.getElementById('jobsBody');
  if (!d.jobs?.length) {
    jb.innerHTML = '<tr><td colspan="5" class="meta">No jobs queued yet — dispatch a keyframe or shot on the left.</td></tr>';
  } else {
    jb.innerHTML = d.jobs.map(j => {
      const outLink = j.output_r2_key ? '<a href="/api/r2/object/' + encodeURI(j.output_r2_key) + '" target="_blank" style="color:#E2BE78;font-weight:600">Open R2 ↗</a>' : (j.error ? '<span class="meta" style="color:#F87171">' + j.error.slice(0, 60) + '</span>' : '—');
      const acts = j.status === 'failed'
        ? '<button class="btn ghost sm" onclick="jobAction(\\'' + j.id + '\\',\\'retry\\')">Retry</button>'
        : (j.status === 'queued' ? '<button class="btn ghost sm" onclick="jobAction(\\'' + j.id + '\\',\\'cancel\\')">Cancel</button>' : '');
      return '<tr><td><strong>' + j.label + '</strong><div class="meta">' + j.job_type + ' · ' + (j.prompt || '').slice(0, 70) + '</div></td>' +
        '<td><code>' + (j.claimed_by || j.target_backend) + '</code></td>' +
        '<td>' + statusTag(j.status) + (j.render_sec ? '<div class="meta">' + j.render_sec.toFixed(1) + 's</div>' : '') + '</td>' +
        '<td>' + outLink + '</td><td>' + acts + '</td></tr>';
    }).join('');
  }

  // R2 Media Grid
  window.__allMedia = d.media || [];
  renderMedia();

  // Podcast RSS & 9-Platform Syndication
  if (d.podcastFeedUrl) {
    document.getElementById('rssFeedUrl').textContent = d.podcastFeedUrl;
    document.getElementById('rssFeedBtn').href = d.podcastFeedUrl;
  }
  const pb = document.getElementById('podcastBody');
  if (d.podcastEpisodes?.length) {
    pb.innerHTML = d.podcastEpisodes.map(ep => {
      const fn = (ep.r2_key || '').split('/').pop();
      const mb = ((ep.size_bytes || 0) / (1024 * 1024)).toFixed(1);
      return '<tr><td><code>#' + ep.episode_number + '</code></td><td><strong>' + ep.title + '</strong></td><td><audio controls preload="none" src="/podcast/audio/' + encodeURIComponent(fn) + '" style="height:30px;max-width:260px"></audio></td><td>' + mb + ' MB</td></tr>';
    }).join('');
  }
  const sb = document.getElementById('syndBody');
  if (d.syndicationQueue?.length) {
    sb.innerHTML = d.syndicationQueue.map(it => {
      const lnk = it.r2_key ? '<a href="/api/r2/object/' + encodeURI(it.r2_key) + '" target="_blank" class="btn ghost sm">Media ↗</a>' : '—';
      const markBtn = it.status === 'posted' ? '<span class="tag ok">POSTED</span>' : '<button class="btn ghost sm" onclick="markSyndPosted(\\'' + it.id + '\\')">Mark Posted</button>';
      return '<tr><td><span class="tag gold">' + it.platform + '</span></td><td><code>' + it.lang + '</code></td><td><strong>' + it.title + '</strong><div class="meta">' + (it.hashtags || '') + '</div></td><td>' + lnk + '</td><td>' + markBtn + '</td></tr>';
    }).join('');
  }
}

async function markSyndPosted(id) {
  await fetch('/api/syndication/' + id + '/posted', { method: 'POST' });
  loadAll();
}

function renderMedia() {
  const mg = document.getElementById('mediaGrid');
  const flt = document.getElementById('mediaFilter')?.value || 'all';
  const items = (window.__allMedia || []).filter(m => {
    if (flt === 'video') return m.content_type.startsWith('video/') && !m.r2_key.includes('/shorts/');
    if (flt === 'short') return m.r2_key.includes('/shorts/');
    if (flt === 'image') return m.content_type.startsWith('image/');
    return true;
  });
  if (!items.length) {
    mg.innerHTML = '<div class="meta">No R2 assets match this filter yet.</div>';
  } else {
    mg.innerHTML = items.map(m => {
      const url = '/api/r2/object/' + encodeURI(m.r2_key);
      const preview = m.content_type.startsWith('video/')
        ? '<video controls preload="metadata" src="' + url + '"></video>'
        : (m.content_type.startsWith('image/')
          ? '<img src="' + url + '" loading="lazy" alt="" />'
          : '<div style="height:164px;display:flex;align-items:center;justify-content:center;background:#090B10;color:#E2BE78;font-family:monospace;font-size:12px">' + m.kind.toUpperCase() + '</div>');
      const mb = (m.size_bytes / (1024 * 1024)).toFixed(2);
      return '<div class="media-card">' + preview +
        '<div class="media-body"><strong style="font-size:12.5px;color:#FFF;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + m.title + '</strong>' +
        '<div class="row" style="justify-content:space-between;margin-top:7px"><span class="meta">' + mb + ' MB</span>' +
        '<a href="' + url + '" target="_blank" class="btn ghost sm">Open ↗</a></div></div></div>';
    }).join('');
  }
}

async function enqueueJob() {
  const [w, h] = document.getElementById('jSize').value.split('x').map(Number);
  const body = {
    jobType: document.getElementById('jType').value,
    targetBackend: document.getElementById('jBackend').value,
    label: document.getElementById('jLabel').value.trim() || 'Cloud Render Job',
    prompt: document.getElementById('jPrompt').value.trim(),
    inputR2Key: document.getElementById('jInputKey').value.trim() || undefined,
    params: { width: w, height: h, steps: 8, durationSec: 5, fps: 24 },
  };
  if (!body.prompt) { showBanner('Please enter a cinematic prompt.', false); return; }
  const r = await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Queue failed', false); return; }
  document.getElementById('jLabel').value = '';
  document.getElementById('jPrompt').value = '';
  showBanner('Job queued (' + d.id.slice(0, 8) + ') — next free GPU worker will claim it automatically!');
  loadAll();
}

async function jobAction(id, action) {
  await fetch('/api/jobs/' + id + '/' + action, { method: 'POST' });
  loadAll();
}

async function toggleWorkerPause(workerId, paused) {
  await fetch('/api/workers/' + encodeURIComponent(workerId) + '/pause', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paused }),
  });
  loadAll();
}

async function uploadToR2(input) {
  const f = input.files?.[0];
  if (!f) return;
  const key = 'uploads/' + Date.now() + '_' + f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  showBanner('Streaming ' + f.name + ' directly to Cloudflare R2...');
  const r = await fetch('/api/r2/upload?key=' + encodeURIComponent(key) + '&title=' + encodeURIComponent(f.name), {
    method: 'PUT',
    headers: { 'Content-Type': f.type || 'application/octet-stream' },
    body: f,
  });
  const d = await r.json();
  input.value = '';
  if (!r.ok) { showBanner(d.error || 'Upload failed', false); return; }
  showBanner('Uploaded to Cloudflare R2: ' + d.r2Key);
  loadAll();
}

const WORKFLOW_PRESETS = [
  { id: 'series', name: '1. Daily Animated Series', cost: '$0 Local GPU', desc: 'Fast chapter-by-chapter series production (Silmarillion Parts I-XII).', macModels: ['dgrauet/ltx-2.3-mlx-q4', 'Tongyi-MAI/Z-Image-Turbo'], winModels: ['Lightricks/LTX-Video-0.9.7-distilled', 'Tongyi-MAI/Z-Image-Turbo'] },
  { id: 'shorts', name: '2. Viral Shorts & Explainers', cost: '$0 Pure CPU', desc: 'Zero-GPU 1080p documentaries, Elvish Shorts & EN/ES/PT-BR dubs with -14 LUFS sidechain audio.', macModels: ['Tongyi-MAI/Z-Image-Turbo'], winModels: ['Tongyi-MAI/Z-Image-Turbo'] },
  { id: 'cinema', name: '3. Phase 3 Feature Film', cost: '$0 RTX + Hero Tier', desc: 'Hollywood-grade feature film shots using MiniMax H3, Wan 2.1 14B & FLUX.1-dev.', macModels: ['MiniMaxAI/MiniMax-H3', 'black-forest-labs/FLUX.1-schnell'], winModels: ['MiniMaxAI/MiniMax-H3', 'Wan-AI/Wan2.1-I2V-14B-720P-Diffusers', 'black-forest-labs/FLUX.1-dev'] },
  { id: 'podcast', name: '4. 9-Platform Podcast & Sleep', cost: '$0 Cloudflare R2', desc: 'Auto-publish Spotify/Apple RSS feed, 5-Hour Sleep Marathons & TikTok/IG/X/Pinterest packs.', macModels: [], winModels: [] },
];
window.__selectedWf = 'series';

function renderWizard() {
  const wfWrap = document.getElementById('wizWorkflows');
  if (!wfWrap) return;
  wfWrap.innerHTML = WORKFLOW_PRESETS.map(w => {
    const act = window.__selectedWf === w.id;
    return '<div onclick="window.__selectedWf=\\'' + w.id + '\\';renderWizard()" style="cursor:pointer;padding:15px;border-radius:12px;border:' + (act ? '1.5px solid #E2BE78' : '1px solid rgba(255,255,255,0.08)') + ';background:' + (act ? 'linear-gradient(135deg, rgba(226,190,120,0.16), rgba(224,90,63,0.08))' : 'rgba(7,8,11,0.5)') + '">' +
      '<div style="font-weight:700;font-size:13.2px;color:#FFF;margin-bottom:6px">' + w.name + '</div>' +
      '<div class="tag ' + (act ? 'gold' : 'ok') + '" style="margin-bottom:8px">' + w.cost + '</div>' +
      '<div class="meta">' + w.desc + '</div></div>';
  }).join('');

  const wf = WORKFLOW_PRESETS.find(x => x.id === window.__selectedWf) || WORKFLOW_PRESETS[0];
  const workers = window.__workers || [];
  const det = document.getElementById('wizDetail');
  const rows = workers.map(w => {
    const isMac = w.backend === 'apple_mlx_mps';
    const recIds = isMac ? wf.macModels : wf.winModels;
    const mods = Array.isArray(w.models) ? w.models : [];
    const items = recIds.length ? recIds.map(id => {
      const m = mods.find(x => x.id === id);
      const st = !m ? '<span class="tag wait">Check Companion</span>' : (m.active ? '<span class="tag ok">ACTIVE</span>' : (m.downloaded ? '<span class="tag gold">CACHED</span>' : '<span class="tag err">MISSING</span>'));
      const btn = !m ? '' : (m.active ? '<span class="meta">Ready</span>' : (m.downloaded
        ? '<button class="btn accent sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'select_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">Activate</button>'
        : '<button class="btn ghost sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'download_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">Download (' + m.sizeGb + 'GB)</button>'));
      return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)"><span><code>' + id + '</code></span><span class="row">' + st + btn + '</span></div>';
    }).join('') : '<div class="meta">Pure CPU / Cloudflare R2 workflow — zero GPU model downloads needed!</div>';
    return '<div style="background:#0A0C12;border:1px solid rgba(255,255,255,0.08);border-radius:11px;padding:15px;margin-top:12px">' +
      '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong style="color:#FFF">' + w.worker_name + ' (' + w.gpu_name + ')</strong><span class="tag ' + (isOnline(w.last_seen_at) ? 'ok' : 'wait') + '">' + w.backend + '</span></div>' +
      items + '</div>';
  }).join('');

  det.innerHTML = '<h3 style="margin:0 0 6px;font-size:15px;color:#FFF">' + wf.name + ' — Machine Readiness Checklist</h3>' +
    '<div class="meta" style="margin-bottom:10px">' + wf.desc + '</div>' +
    (workers.length ? rows : '<div class="meta">Connect your MacBook Pro or Windows RTX 3090 Companion app to inspect and download models remotely.</div>');
}

async function remoteModelAction(backend, jobType, modelId, kind) {
  const r = await fetch('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jobType,
      targetBackend: backend,
      label: (jobType === 'download_model' ? 'Download ' : 'Activate ') + modelId.split('/').pop(),
      prompt: modelId,
      params: { modelId, kind },
    }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue model action', false); return; }
  showBanner('Queued ' + jobType + ' (' + modelId + ') for ' + backend + ' — Companion will execute it automatically!');
  loadAll();
}

async function completeFirstLoginPassword() {
  const err = document.getElementById('flErr');
  const p1 = document.getElementById('flNewPw').value;
  const p2 = document.getElementById('flConfPw').value;
  err.style.display = 'none';
  if (p1.length < 10) { err.textContent = 'Password must be at least 10 characters.'; err.style.display = 'block'; return; }
  if (p1 !== p2) { err.textContent = 'Passwords do not match.'; err.style.display = 'block'; return; }
  const btn = document.getElementById('flSaveBtn');
  btn.disabled = true;
  btn.textContent = 'Saving permanent password...';
  try {
    const r = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: p1 }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to save password');
    document.getElementById('firstLoginModal').style.display = 'none';
    showBanner('Your new permanent admin password is saved — one-time password invalidated!');
  } catch (ex) {
    err.textContent = ex.message || 'Could not update password';
    err.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Save Permanent Password & Enter Studio';
  }
}

async function changePassword() {
  const r = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      currentPassword: document.getElementById('curPw').value,
      newPassword: document.getElementById('newPw').value,
    }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not update password', false); return; }
  document.getElementById('curPw').value = '';
  document.getElementById('newPw').value = '';
  showBanner('Admin password updated cleanly!');
}

async function revealWorkerToken() {
  const r = await fetch('/api/admin/worker-token', { cache: 'no-store' });
  const d = await r.json();
  if (!r.ok || !d.workerToken) { showBanner(d.error || 'Could not load token', false); return; }
  const el = document.getElementById('tokDisplay');
  el.textContent = d.workerToken;
  el.style.display = 'inline-block';
  try { await navigator.clipboard.writeText(d.workerToken); showBanner('Worker Token copied to clipboard!'); }
  catch { showBanner('Worker Token revealed below — copy it into your Companion app.'); }
}

window.__castCol = 'explainer_hd';

function toggleAddLinkBox() {
  const b = document.getElementById('addLinkBox');
  b.style.display = b.style.display === 'none' ? 'block' : 'none';
}

async function saveNewLink() {
  const body = {
    category: document.getElementById('lkCat').value,
    platform: document.getElementById('lkPlat').value.trim() || 'YouTube',
    title: document.getElementById('lkTitle').value.trim(),
    url: document.getElementById('lkUrl').value.trim(),
  };
  if (!body.title || !body.url) { showBanner('Title and URL are required.', false); return; }
  const r = await fetch('/api/links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) { showBanner('Could not save link', false); return; }
  document.getElementById('lkTitle').value = '';
  document.getElementById('lkUrl').value = '';
  toggleAddLinkBox();
  showBanner('Saved live link to Studio!');
  loadAll();
}

function renderLinks() {
  const all = window.__links || [];
  const core = all.filter(l => ['channel', 'store', 'website', 'podcast'].includes(l.category));
  const ec = document.getElementById('empireCards');
  if (ec) {
    ec.innerHTML = core.length ? core.map(l =>
      '<a href="' + l.url + '" target="_blank" style="text-decoration:none;display:block;padding:14px 16px;border-radius:12px;border:1px solid rgba(226,190,120,0.28);background:linear-gradient(135deg, rgba(226,190,120,0.08), rgba(14,17,24,0.92))">' +
      '<div class="row" style="justify-content:space-between;margin-bottom:6px"><span class="tag gold">' + l.platform + '</span><span class="meta">Open ↗</span></div>' +
      '<div style="font-weight:700;font-size:13.2px;color:#FFF;margin-bottom:3px">' + l.title + '</div>' +
      '<div class="meta" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (l.notes || l.url) + '</div></a>'
    ).join('') : '<div class="meta">Syncing channels, Shopify store &amp; website links...</div>';
  }
  const flt = document.getElementById('linkFilter')?.value || 'all';
  const uploads = all.filter(l => !['channel', 'store', 'website', 'podcast'].includes(l.category)).filter(l => flt === 'all' || l.category === flt);
  const tb = document.getElementById('publishedLinksBody');
  if (tb) {
    tb.innerHTML = uploads.length ? uploads.map(l =>
      '<tr><td><span class="tag ' + (l.category === 'youtube_short' ? 'run' : 'gold') + '">' + l.platform + '</span></td>' +
      '<td><strong>' + l.title + '</strong>' + (l.notes ? '<div class="meta">' + l.notes + '</div>' : '') + '</td>' +
      '<td><code>' + (l.views || 0).toLocaleString() + '</code></td>' +
      '<td><span class="tag ok">' + (l.status || 'live') + '</span></td>' +
      '<td><a href="' + l.url + '" target="_blank" class="btn ghost sm">Watch / Open ↗</a></td></tr>'
    ).join('') : '<tr><td colspan="5" class="meta">No published videos in this filter yet.</td></tr>';
  }
}

function setCastCollection(col) {
  window.__castCol = col;
  renderCast();
}

function toggleNewCharBox() {
  const b = document.getElementById('newCharBox');
  b.style.display = b.style.display === 'none' ? 'block' : 'none';
}

function renderCast() {
  const col = window.__castCol || 'explainer_hd';
  const bSer = document.getElementById('colBtnSeries');
  const bExp = document.getElementById('colBtnExplainer');
  const bMov = document.getElementById('colBtnMovie');
  if (bSer) bSer.className = col === 'series_canon' ? 'btn accent sm' : 'btn ghost sm';
  if (bExp) bExp.className = col === 'explainer_hd' ? 'btn accent sm' : 'btn ghost sm';
  if (bMov) bMov.className = col === 'feature_movie' ? 'btn accent sm' : 'btn ghost sm';

  const banner = document.getElementById('castCollectionBanner');
  const actRow = document.getElementById('castActionRow');
  if (banner) {
    if (col === 'series_canon') {
      banner.innerHTML = '<strong style="color:#F59E0B">🔒 ANIMATED SERIES CANON — READ-ONLY &amp; PROTECTED</strong><div class="meta" style="margin-top:4px">These reference portraits stay strictly locked to <em>The Silmarillion Illustrated</em> Animated Series (Parts I–XII) so faces and wardrobes never drift mid-series. Switch to <strong>Explainer &amp; Doc Cast</strong> to regenerate characters with your newer RTX 3090 models!</div>';
      if (actRow) actRow.style.display = 'none';
    } else if (col === 'explainer_hd') {
      banner.innerHTML = '<strong style="color:#4ADE80">✨ EXPLAINER &amp; DOCUMENTARY CAST — NEXT-GEN MODEL PLAYGROUND</strong><div class="meta" style="margin-top:4px">Completely separate from the Animated Series (stored under <code>characters/explainer_hd/</code>). Regenerate individual characters or the ENTIRE cast on your Windows RTX 3090 using FLUX / SDXL / H3 without ever touching the series canon!</div>';
      if (actRow) actRow.style.display = 'flex';
    } else {
      banner.innerHTML = '<strong style="color:#E2BE78">🎬 PHASE 3 FEATURE FILM CAST — PHOTOREAL CINEMA MASTER</strong><div class="meta" style="margin-top:4px">Isolated cast vault (<code>characters/feature_movie/</code>) for photoreal feature film production using FLUX.1-dev, Wan 2.1 14B &amp; MiniMax H3.</div>';
      if (actRow) actRow.style.display = 'flex';
    }
  }

  const items = (window.__cast || []).filter(c => c.collection === col);
  const grid = document.getElementById('castGrid');
  if (!grid) return;
  if (!items.length) {
    grid.innerHTML = '<div class="meta">No characters in this collection yet — click "+ Add New Character to Collection" above.</div>';
    return;
  }
  grid.innerHTML = items.map(c => {
    const imgKey = c.r2_key || (col === 'series_canon' ? c.series_r2_key : '');
    const thumb = imgKey
      ? '<img src="/api/r2/object/' + encodeURI(imgKey) + '" loading="lazy" alt="" style="height:220px" />'
      : (c.series_r2_key
        ? '<div style="position:relative;height:220px;background:#080A0F"><img src="/api/r2/object/' + encodeURI(c.series_r2_key) + '" style="height:220px;opacity:0.35;filter:grayscale(60%)" /><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:6px"><span class="tag gold">Awaiting Next-Gen Render</span><span class="meta">(Series Canon shown faded)</span></div></div>'
        : '<div style="height:220px;display:flex;align-items:center;justify-content:center;background:#080A0F;color:#687082;font-family:monospace;font-size:11px">NOT GENERATED YET</div>');
    const actionBtns = c.locked
      ? '<span class="tag wait">🔒 Locked to Series</span>'
      : '<button class="btn accent sm" onclick="generateOneCast(\\'' + c.character_slug + '\\',\\'' + col + '\\')">Render on Selected GPU</button>';
    return '<div class="media-card">' + thumb +
      '<div class="media-body">' +
      '<div class="row" style="justify-content:space-between"><strong style="font-size:13.5px;color:#FFF">' + c.name + '</strong><span class="tag ' + (c.locked ? 'wait' : (c.r2_key ? 'ok' : 'gold')) + '">' + (c.locked ? 'SERIES' : (c.r2_key ? 'NEXT-GEN' : 'READY')) + '</span></div>' +
      '<div class="meta" style="margin:4px 0 8px">' + (c.role || '') + ' · ' + (c.model_used || '') + '</div>' +
      '<div class="meta" style="font-size:11px;line-height:1.45;max-height:48px;overflow:hidden;margin-bottom:10px">' + (c.prompt_dna || '').slice(0, 150) + '</div>' +
      '<div class="row" style="justify-content:space-between">' + actionBtns +
      (imgKey ? '<a href="/api/r2/object/' + encodeURI(imgKey) + '" target="_blank" class="btn ghost sm">Full HD ↗</a>' : '') + '</div></div></div>';
  }).join('');
}

async function generateOneCast(slug, col) {
  const targetBackend = document.getElementById('castTargetNode')?.value || 'nvidia_cuda';
  const r = await fetch('/api/cast/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collection: col, characterSlug: slug, targetBackend }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue character render', false); return; }
  showBanner('Queued Next-Gen portrait for ' + slug + ' on ' + targetBackend + ' (Series Canon untouched!)');
  loadAll();
}

async function batchGenerateCastCollection() {
  const col = window.__castCol || 'explainer_hd';
  if (col === 'series_canon') { showBanner('Series Canon is locked — switch to Explainer Cast first!', false); return; }
  const targetBackend = document.getElementById('castTargetNode')?.value || 'nvidia_cuda';
  const r = await fetch('/api/cast/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collection: col, batchAll: true, targetBackend }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Batch queue failed', false); return; }
  showBanner('Queued ALL ' + d.queuedCount + ' characters in ' + col + ' for ' + targetBackend + ' — Companion will render & stream each to R2 automatically!');
  loadAll();
}

async function createNewCastChar() {
  const col = window.__castCol === 'feature_movie' ? 'feature_movie' : 'explainer_hd';
  const body = {
    collection: col,
    name: document.getElementById('ncName').value.trim(),
    role: document.getElementById('ncRole').value.trim(),
    promptDna: document.getElementById('ncPrompt').value.trim(),
  };
  if (!body.name) { showBanner('Character name required.', false); return; }
  const r = await fetch('/api/cast/new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) { showBanner('Could not add character', false); return; }
  document.getElementById('ncName').value = '';
  document.getElementById('ncPrompt').value = '';
  toggleNewCharBox();
  showBanner('Added ' + body.name + ' to ' + col + '!');
  loadAll();
}

function loadCloudBlueprint(key) {
  const bps = {
    nirnaeth: { title: 'The Battle of Unnumbered Tears: Tactical Breakdown of Nirnaeth Arnoediad', fmt: '16x9', foley: 'battle_wind', debate: 'Could Maedhros have won without Uldor betraying the East?', script: 'Every Battle in The Lord of the Rings was a mere skirmish compared to Nirnaeth Arnoediad, the Fifth Battle of Beleriand.\\n\\nMaedhros forged a grand pincer: Fingolfin son Fingon as the Western anvil, and the Sons of Feanor as the Eastern hammer.\\n\\nYet Morgoth provoked Gwindor into charging early, unleashed Glaurung the Dragon, and bribed Uldor to shatter the East — leaving Hurin standing alone against seventy trolls crying Aure entuluva!' },
    power: { title: 'Tolkien Cosmic Power Hierarchy Explained: From Hobbits to Eru Iluvatar', fmt: '16x9', foley: 'valinor_harp', debate: 'Who is the most underrated powerhouse in Middle-earth?', script: 'In J.R.R. Tolkien universe, power is never just muscle — it is ancient light and spiritual authority.\\n\\nAbove Hobbits and Numenoreans stand High Elves like Fingolfin and Galadriel, then angelic Maiar like Gandalf, Balrogs, and Sauron.\\n\\nAbove them rise the fourteen Valar, Morgoth, the void-spider Ungoliant — and at the summit outside time itself stands Eru Iluvatar.' },
    elvish: { title: 'Why Gandalf Said Aure Entuluva — Real Quenya Elvish Explained', fmt: '9x16', foley: 'valinor_harp', debate: 'What Elvish phrase should we teach next?', script: 'The coldest battle cry Tolkien ever invented is two Quenya words: Aure entuluva — Day shall come again! Practice real Quenya and Sindarin free at chroniclesofarda.com/languages.' },
  };
  const b = bps[key];
  if (!b) return;
  document.getElementById('expTitle').value = b.title;
  document.getElementById('expFmt').value = b.fmt;
  document.getElementById('expFoley').value = b.foley;
  document.getElementById('expScript').value = b.script;
  document.getElementById('expDebate').value = b.debate;
}

async function dispatchCloudExplainer() {
  const body = {
    title: document.getElementById('expTitle').value.trim(),
    script: document.getElementById('expScript').value.trim(),
    format: document.getElementById('expFmt').value,
    lang: document.getElementById('expLang').value,
    foleyPreset: document.getElementById('expFoley').value,
    avatarProvider: document.getElementById('expAvatar').value,
    debateQuestion: document.getElementById('expDebate').value.trim(),
    targetBackend: 'apple_mlx_mps',
  };
  if (!body.title || !body.script) { showBanner('Title and script are required.', false); return; }
  const r = await fetch('/api/explainers/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue explainer', false); return; }
  showBanner('Queued Explainer (' + d.id.slice(0, 8) + ') — Companion will assemble 1080p24 + -14 LUFS audio on CPU and upload straight to R2!');
  loadAll();
}

function quickAiPrompt(txt) {
  document.getElementById('aiChatInput').value = txt;
  sendAiChat();
}

function renderAiChat() {
  const box = document.getElementById('aiChatStream');
  if (!box) return;
  const msgs = window.__aiMessages || [];
  if (!msgs.length) return;
  box.innerHTML = msgs.map((m, mi) => {
    const isUser = m.role === 'user';
    const actHtml = (m.actions || []).map((a, ai) =>
      '<div style="margin-top:10px;padding:11px 13px;border-radius:10px;border:1px solid rgba(226,190,120,0.34);background:rgba(226,190,120,0.08)">' +
      '<div class="row" style="justify-content:space-between;margin-bottom:5px"><strong style="color:#E2BE78;font-size:12.2px">' + (a.label || a.type) + '</strong><span class="tag gold">' + a.type + ' · ' + (a.targetBackend || 'any') + '</span></div>' +
      '<div class="meta" style="margin-bottom:8px">' + String(a.prompt || '').slice(0, 180) + '</div>' +
      '<button class="btn accent sm" onclick="executeAiAction(' + mi + ',' + ai + ')">Dispatch Now to GPU Fleet</button></div>'
    ).join('');
    return '<div style="align-self:' + (isUser ? 'flex-end' : 'flex-start') + ';max-width:86%;padding:12px 15px;border-radius:13px;border:1px solid ' + (isUser ? 'rgba(226,190,120,0.34)' : 'rgba(255,255,255,0.09)') + ';background:' + (isUser ? 'rgba(226,190,120,0.12)' : '#12151E') + '">' +
      '<div style="font-family:monospace;font-size:9.5px;text-transform:uppercase;color:#9CA3B2;margin-bottom:4px">' + (isUser ? 'Producer' : 'AI Film Director') + '</div>' +
      '<div style="font-size:13px;line-height:1.55;white-space:pre-wrap">' + String(m.content || '').replace(/</g, '&lt;') + '</div>' + actHtml + '</div>';
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendAiChat() {
  const inp = document.getElementById('aiChatInput');
  const message = inp.value.trim();
  if (!message) return;
  const btn = document.getElementById('aiSendBtn');
  btn.disabled = true;
  btn.textContent = 'Directing...';
  try {
    const r = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });
    const d = await r.json();
    if (!r.ok) { showBanner(d.error || 'Chat failed', false); return; }
    inp.value = '';
    await loadAll();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send & Plan';
  }
}

async function executeAiAction(msgIdx, actIdx) {
  const msg = (window.__aiMessages || [])[msgIdx];
  const a = msg?.actions?.[actIdx];
  if (!a) return;
  if (a.type === 'character_portrait') {
    const col = a.collection === 'feature_movie' ? 'feature_movie' : 'explainer_hd';
    await fetch('/api/cast/new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: a.label.replace(/^\[.*?\]\s*/, ''), collection: col, promptDna: a.prompt }) });
    const slug = a.characterSlug || a.label.replace(/^\[.*?\]\s*/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const r = await fetch('/api/cast/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collection: col, characterSlug: slug, targetBackend: a.targetBackend || 'nvidia_cuda', promptOverride: a.prompt }) });
    const d = await r.json();
    if (!r.ok) { showBanner(d.error || 'Cast dispatch failed', false); return; }
    showBanner('Dispatched Explainer Cast portrait to ' + (a.targetBackend || 'nvidia_cuda') + '!');
  } else if (a.type === 'explainer') {
    const r = await fetch('/api/explainers/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: a.label, script: a.prompt, format: a.format || '16x9', targetBackend: 'apple_mlx_mps' }) });
    if (!r.ok) { showBanner('Explainer dispatch failed', false); return; }
    showBanner('Dispatched Explainer render to Companion!');
  } else {
    const r = await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobType: a.type === 'video' ? 'video' : 'image', targetBackend: a.targetBackend || 'nvidia_cuda', label: a.label, prompt: a.prompt, params: { width: 1024, height: 576, steps: 12 } }) });
    if (!r.ok) { showBanner('Render dispatch failed', false); return; }
    showBanner('Dispatched ' + a.type + ' job to GPU Fleet!');
  }
  loadAll();
}

async function saveAiSettings() {
  const body = {
    provider: document.getElementById('aiProvider').value,
    model: document.getElementById('aiModel').value.trim() || 'gpt-4o',
    baseUrl: document.getElementById('aiBaseUrl').value.trim(),
    apiKey: document.getElementById('aiApiKey').value.trim(),
  };
  const r = await fetch('/api/ai/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not save AI settings', false); return; }
  document.getElementById('aiApiKey').value = '';
  const ks = document.getElementById('aiKeyState');
  ks.className = d.hasApiKey ? 'tag ok' : 'tag wait';
  ks.textContent = d.hasApiKey ? 'KEY SAVED' : 'Not Set';
  showBanner('AI Director provider saved!');
}

async function clearAiChat() {
  await fetch('/api/ai/clear', { method: 'POST' });
  window.__aiMessages = [];
  document.getElementById('aiChatStream').innerHTML = '<div class="meta">Chat cleared — start a new creative session below.</div>';
}

function copyChatGptBridgePrompt() {
  const prompt = 'You are the Executive Film Director for Chronicles of Arda inside MovieTime Studio. Whenever I ask to create characters (ALWAYS use collection "explainer_hd" — NEVER touch "series_canon"!), shots, or explainer scripts, respond with JSON in this exact format so I can paste it straight into MovieTime Studio Cloud to auto-render on my RTX 3090:\\n{"reply": "short summary", "actions": [{"type": "character_portrait"|"image"|"video"|"explainer", "label": "Title", "targetBackend": "nvidia_cuda", "collection": "explainer_hd", "format": "16x9", "prompt": "detailed 65mm prompt or script"}]}';
  navigator.clipboard.writeText(prompt);
  showBanner('Copied Director Prompt! Paste it into ChatGPT Plus, then paste ChatGPT reply back here to auto-render!');
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login';
}

loadAll();
setInterval(loadAll, 5000);
</script>
</body>
</html>`;
}
