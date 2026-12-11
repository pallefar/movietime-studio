"""
MovieTime GPU Companion v1.7.0 — Pro Desktop Companion App UI
Multi-view sidebar workstation:
  1. Overview (Dual Local + Cloud Sync, GPU/RAM/SSD Gauges, Active Job Monitor)
  2. Generated Gallery (Direct clickable links & inline previews for local + R2 videos & images)
  3. Models & Engines (1-click Download / Activate model catalog for Mac MLX & Windows CUDA)
  4. Connection & Cloud (Dual LAN + Cloudflare Studio, Worker Token, Hardware Optimizer, Updater)
  5. Diagnostics & Debug (Latency ms, Python/MLX/CUDA/FFmpeg/Proxy probes, raw JSON, copy debug bundle)
"""

PRO_DASHBOARD_HTML = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MovieTime GPU Companion</title>
<style>
  :root {
    --bg: #F6F5F1;
    --sidebar: #EFECE6;
    --card: #FFFFFF;
    --card-soft: #FAF9F6;
    --border: #E5E2DA;
    --border-strong: #CFCBC0;
    --ink: #161614;
    --muted: #65635B;
    --accent: #C84B31;
    --accent-soft: #FDF3F0;
    --ok: #15803D;
    --ok-bg: #DCFCE7;
    --err: #B91C1C;
    --err-bg: #FEE2E2;
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: var(--bg); color: var(--ink); display: flex; min-height: 100vh; }

  /* Left App Sidebar */
  aside {
    width: 248px; flex-shrink: 0; background: var(--sidebar); border-right: 1px solid var(--border);
    display: flex; flex-direction: column; justify-content: space-between; padding: 18px 14px;
    position: sticky; top: 0; height: 100vh;
  }
  .brand { padding: 4px 8px 14px; border-bottom: 1px solid var(--border); margin-bottom: 14px; }
  .brand-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .brand h1 { font-family: Georgia, serif; font-size: 18px; font-weight: 400; margin: 0; letter-spacing: -0.01em; }
  .ver-pill { font-family: var(--mono); font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: var(--card); border: 1px solid var(--border-strong); color: var(--muted); }
  .brand-sub { font-size: 11px; color: var(--muted); margin-top: 5px; line-height: 1.35; }

  .nav { display: flex; flex-direction: column; gap: 4px; }
  .nav button {
    display: flex; align-items: center; justify-content: space-between; width: 100%;
    padding: 9px 11px; border-radius: 10px; border: 1px solid transparent; background: transparent;
    color: var(--muted); font-size: 13px; font-weight: 600; cursor: pointer; text-align: left;
    transition: all 0.12s;
  }
  .nav button:hover { background: rgba(255,255,255,0.55); color: var(--ink); }
  .nav button.active { background: var(--card); color: var(--ink); border-color: var(--border); box-shadow: 0 2px 8px rgba(0,0,0,0.03); }
  .nav .cnt { font-family: var(--mono); font-size: 10.5px; padding: 1px 6px; border-radius: 999px; background: var(--sidebar); color: var(--muted); }
  .nav button.active .cnt { background: var(--accent-soft); color: var(--accent); }

  .side-foot { border-top: 1px solid var(--border); padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }
  .sync-chip { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 7px 10px; border-radius: 9px; background: var(--card); border: 1px solid var(--border); font-size: 11.5px; font-weight: 600; text-decoration: none; color: var(--ink); }
  .sync-chip:hover { border-color: var(--ink); }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #9CA3AF; margin-right: 6px; flex-shrink: 0; }
  .dot.ok { background: #16A34A; box-shadow: 0 0 0 3px rgba(22,163,74,0.18); }
  .dot.busy { background: var(--accent); box-shadow: 0 0 0 3px rgba(200,75,49,0.22); }
  .dot.err { background: #DC2626; }

  /* Main Workspace */
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .topbar {
    position: sticky; top: 0; z-index: 15; background: rgba(246,245,241,0.92); backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border); padding: 12px 24px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .topbar-title { font-size: 15px; font-weight: 700; display: flex; align-items: center; gap: 10px; }
  .topbar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .content { padding: 22px 24px 36px; max-width: 1220px; width: 100%; display: flex; flex-direction: column; gap: 16px; }

  .view { display: none; flex-direction: column; gap: 16px; }
  .view.active { display: flex; }

  /* Cards & Grids */
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px 20px; box-shadow: 0 4px 18px rgba(0,0,0,0.025); }
  .card h2 { font-size: 12px; font-family: var(--mono); text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin: 0 0 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .grid4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 12px; }
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; }
  .stat { background: var(--card); border: 1px solid var(--border); border-radius: 13px; padding: 14px 16px; }
  .stat label { display: block; font-family: var(--mono); font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin-bottom: 6px; }
  .stat strong { font-size: 19px; font-weight: 700; display: block; }
  .stat .sub { font-size: 11.5px; color: var(--muted); margin-top: 4px; }
  .bar-bg { height: 6px; background: var(--sidebar); border-radius: 999px; overflow: hidden; margin-top: 8px; }
  .bar-fill { height: 100%; background: var(--accent); width: 0%; transition: width 0.35s ease; }

  /* Controls */
  .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .btn { padding: 8px 13px; border-radius: 9px; border: 1px solid transparent; font-size: 12.5px; font-weight: 600; cursor: pointer; background: var(--ink); color: #FFF; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
  .btn:hover { opacity: 0.92; }
  .btn.accent { background: var(--accent); }
  .btn.ghost { background: var(--card-soft); color: var(--ink); border-color: var(--border-strong); }
  .btn.sm { padding: 5px 10px; font-size: 11.5px; }
  input, select { padding: 9px 12px; border-radius: 9px; border: 1px solid var(--border-strong); background: var(--card-soft); font-size: 13px; color: var(--ink); font-family: inherit; }
  .fld { display: block; font-family: var(--mono); font-size: 10px; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); margin-bottom: 5px; }
  code { font-family: var(--mono); font-size: 11.5px; background: var(--sidebar); padding: 2px 6px; border-radius: 5px; }
  .meta { font-size: 12px; color: var(--muted); }
  .tag { display: inline-block; padding: 2px 8px; border-radius: 999px; font-family: var(--mono); font-size: 10px; font-weight: 700; text-transform: uppercase; }
  .tag.ok { background: var(--ok-bg); color: var(--ok); }
  .tag.err { background: var(--err-bg); color: var(--err); }
  .tag.run { background: var(--accent-soft); color: var(--accent); }
  .tag.wait { background: var(--sidebar); color: var(--muted); }

  /* Banner */
  .banner { display: none; padding: 12px 15px; border-radius: 12px; background: var(--accent-soft); border: 1px solid #E7B7AE; font-size: 13px; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }

  /* Active Job Monitor */
  .active-box { background: var(--card-soft); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; }
  .active-box.running { background: var(--accent-soft); border-color: #E7B7AE; }

  /* Tables */
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th { text-align: left; font-family: var(--mono); font-size: 10px; text-transform: uppercase; color: var(--muted); border-bottom: 1px solid var(--border); padding: 7px 8px; }
  td { padding: 8px; border-bottom: 1px solid #F0EEE8; vertical-align: middle; }

  /* Generated Media Gallery */
  .gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 14px; }
  .media-card { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--card-soft); display: flex; flex-direction: column; }
  .media-thumb { position: relative; height: 158px; background: #141311; overflow: hidden; }
  .media-thumb img, .media-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .media-badge { position: absolute; top: 8px; left: 8px; font-family: var(--mono); font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 6px; background: rgba(22,22,20,0.82); color: #FFF; text-transform: uppercase; }
  .media-body { padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
  .media-title { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .media-links { display: flex; gap: 6px; flex-wrap: wrap; }

  /* Logs & Debug */
  .logs { background: #161614; color: #E7E5DF; font-family: var(--mono); font-size: 11.5px; line-height: 1.55; height: 260px; overflow-y: auto; padding: 14px; border-radius: 10px; white-space: pre-wrap; }
  .kv-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
  .kv { background: var(--card-soft); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
  .kv .k { font-family: var(--mono); font-size: 10px; text-transform: uppercase; color: var(--muted); }
  .kv .v { font-size: 12.5px; font-weight: 600; margin-top: 3px; word-break: break-all; }

  @media (max-width: 820px) {
    body { flex-direction: column; }
    aside { width: 100%; height: auto; position: static; }
  }
</style>
</head>
<body>
<aside>
  <div>
    <div class="brand">
      <div class="brand-row">
        <h1>MovieTime</h1>
        <span class="ver-pill" id="appVer">v1.9.0</span>
      </div>
      <div class="brand-sub" id="sideChip">GPU Companion Node</div>
    </div>
    <nav class="nav" id="sideNav">
      <button class="active" onclick="switchView('overview', this)"><span>Overview</span><span class="cnt" id="cntJobs">0</span></button>
      <button onclick="switchView('wizard', this)"><span>Setup Wizard</span><span class="cnt">4</span></button>
      <button onclick="switchView('gallery', this)"><span>Generated Media</span><span class="cnt" id="cntMedia">0</span></button>
      <button onclick="switchView('models', this)"><span>Models &amp; Engines</span><span class="cnt" id="cntModels">0</span></button>
      <button onclick="switchView('connection', this)"><span>Studio &amp; Cloud Sync</span></button>
      <button onclick="switchView('debug', this)"><span>Diagnostics &amp; Debug</span></button>
    </nav>
  </div>

  <div class="side-foot">
    <a id="openLocalLink" href="http://127.0.0.1:3100" target="_blank" class="sync-chip">
      <span><span class="dot" id="localDot"></span>Local Studio</span>
      <span class="meta" id="localMs">— ↗</span>
    </a>
    <a id="openCloudLink" href="https://studio.chroniclesofarda.com" target="_blank" class="sync-chip">
      <span><span class="dot" id="cloudDot"></span>Cloud Studio</span>
      <span class="meta" id="cloudMs">— ↗</span>
    </a>
  </div>
</aside>

<div class="main">
  <header class="topbar">
    <div class="topbar-title">
      <span id="viewHeading">Overview</span>
      <span class="tag ok" id="stateBadge">READY</span>
    </div>
    <div class="topbar-actions">
      <button class="btn ghost sm" id="pauseBtn" onclick="togglePause()">Pause GPU</button>
      <button class="btn ghost sm" onclick="checkAndPromptUpdate()">Check &amp; Update</button>
      <button class="btn accent sm" onclick="switchView('gallery', document.querySelectorAll('#sideNav button')[1])">Browse Generated Media</button>
    </div>
  </header>

  <div class="content">
    <div class="banner" id="updateBanner">
      <span id="updateText">Checking for updates...</span>
      <button class="btn accent sm" id="applyUpdateBtn" onclick="applyUpdateNow()" style="display:none">Update &amp; Restart</button>
    </div>

    <!-- VIEW 1: OVERVIEW -->
    <section id="view-overview" class="view active">
      <div class="grid4">
        <div class="stat">
          <label id="memLabel">GPU / Unified Memory</label>
          <strong id="vram">—</strong>
          <div class="bar-bg"><div class="bar-fill" id="memBar"></div></div>
          <div class="sub" id="gpuSub">Detecting GPU...</div>
        </div>
        <div class="stat">
          <label id="tempLabel">Compute Backend</label>
          <strong id="temp">—</strong>
          <div class="sub" id="ssdSub">SSD Free: —</div>
        </div>
        <div class="stat">
          <label>Session Renders</label>
          <strong id="jobs">0</strong>
          <div class="sub" id="uptimeSub">Uptime: 0s</div>
        </div>
        <div class="stat">
          <label>Companion Node URL</label>
          <strong id="workerUrl" style="font-size:13.5px">—</strong>
          <div class="sub" id="dualSub">Dual LAN + Cloud Ready</div>
        </div>
      </div>

      <div class="card">
        <h2>
          <span>Active GPU Job Monitor</span>
          <span class="meta">Video: <code id="vidModel">—</code> <span id="vidStatus" class="tag wait">...</span> · Image: <code id="imgModel">—</code> <span id="imgStatus" class="tag wait">...</span></span>
        </h2>
        <div class="active-box" id="activeBox">
          <div style="font-weight:700;font-size:14px" id="activity">Idle — synced and ready for MovieTime Studio jobs</div>
          <div class="meta" style="margin-top:4px" id="activePrompt"></div>
        </div>
        <div class="meta" id="errBox" style="color:var(--err);margin-top:8px"></div>
      </div>

      <div class="card">
        <h2>
          <span>Recent Completed Jobs &amp; Direct Output Links</span>
          <button class="btn ghost sm" onclick="loadGallery()">Refresh Media</button>
        </h2>
        <table>
          <thead><tr><th>Time</th><th>Job</th><th>Type</th><th>Duration</th><th>Status</th><th>Output</th></tr></thead>
          <tbody id="jobsTable"><tr><td colspan="6" class="meta">No jobs rendered in this session yet — see Generated Media tab for all synced renders on this machine.</td></tr></tbody>
        </table>
      </div>
    </section>

    <!-- VIEW 1b: GUIDED WORKFLOW & MODEL SETUP WIZARD -->
    <section id="view-wizard" class="view">
      <div class="card">
        <h2>
          <span>Guided Workflow &amp; Model Setup Wizard</span>
          <span class="tag ok">Auto-Syncs Local &amp; Cloud</span>
        </h2>
        <div class="meta" style="margin-bottom:14px">Pick what you want to produce on this machine — the wizard automatically links your Local Mac Studio (<code>127.0.0.1:3100</code>), optimizes GPU/RAM/SSD settings, activates cached models, and lets you download any missing models in 1 click.</div>
        <div class="grid4" id="compWizCards" style="margin-bottom:16px"></div>
        <div style="padding:16px;border-radius:12px;border:1px solid var(--border);background:var(--card-soft)">
          <div id="compWizDetail" class="meta">Select a workflow preset above to inspect required models...</div>
          <div class="row" style="margin-top:14px">
            <button class="btn accent" onclick="runCompanionWizard(false)">Optimize &amp; Activate Ready Models</button>
            <button class="btn" onclick="runCompanionWizard(true)">Auto-Download Missing Models &amp; Apply</button>
            <button class="btn ghost" onclick="useThisMacLocal()">Connect Local Studio (127.0.0.1:3100)</button>
          </div>
          <div id="compWizStatus" class="meta" style="margin-top:10px;font-weight:600;color:var(--ok)"></div>
        </div>
      </div>
    </section>

    <!-- VIEW 2: GENERATED MEDIA GALLERY -->
    <section id="view-gallery" class="view">
      <div class="card">
        <h2>
          <span>Generated Videos, Explainers, Keyframes &amp; Thumbnails</span>
          <div class="row">
            <select id="galFilter" onchange="renderGallery()" style="padding:5px 10px;font-size:12px">
              <option value="all">All Media</option>
              <option value="explainer">Explainers &amp; Bridges</option>
              <option value="shot">Rendered Episode Shots</option>
              <option value="short">Global Shorts</option>
              <option value="image">Keyframes, Plates &amp; Thumbs</option>
              <option value="companion">Companion Session Outputs</option>
            </select>
            <button class="btn ghost sm" onclick="loadGallery()">Refresh</button>
          </div>
        </h2>
        <div class="meta" style="margin-bottom:14px">Direct clickable links to local files rendered on this machine (with inline HTML5 video playback) plus direct Cloudflare R2 cloud links when synced.</div>
        <div class="gallery-grid" id="galleryGrid">
          <div class="meta">Scanning generated media...</div>
        </div>
      </div>
    </section>

    <!-- VIEW 3: MODELS & ENGINES -->
    <section id="view-models" class="view">
      <div class="card">
        <h2>
          <span>Local AI Model Catalog &amp; Active Selection</span>
          <button class="btn accent sm" onclick="preloadModels()">Pre-Load Active Models</button>
        </h2>
        <table>
          <thead><tr><th>Model</th><th>Kind</th><th>Tier</th><th>Size</th><th>Status</th><th>Action</th></tr></thead>
          <tbody id="modelsTable"><tr><td colspan="6" class="meta">Loading catalog...</td></tr></tbody>
        </table>
      </div>
    </section>

    <!-- VIEW 4: CONNECTION & CLOUD SYNC -->
    <section id="view-connection" class="view">
      <div class="card">
        <h2>
          <span>1-Click Cloud Studio Sign In (No Token Needed!)</span>
          <span class="tag ok" id="cloudAuthBadge">Sign in once</span>
        </h2>
        <div class="meta" style="margin-bottom:12px">Sign in with your Cloud Studio admin email &amp; password — Companion automatically pairs with <code>studio.chroniclesofarda.com</code> AND learns your Mac's LAN address.</div>
        <div class="grid2" style="margin-bottom:12px">
          <div>
            <label class="fld">Cloud Studio Email</label>
            <input id="loginEmail" type="email" style="width:100%" value="karsten.haldan@gmail.com" placeholder="karsten.haldan@gmail.com" />
          </div>
          <div>
            <label class="fld">Cloud Studio Password</label>
            <input id="loginPassword" type="password" style="width:100%" placeholder="Your Cloud Studio admin password" />
          </div>
        </div>
        <div class="row">
          <button class="btn accent" id="cloudLoginBtn" onclick="signInCloudCompanion()">Sign In &amp; Connect Automatically</button>
          <span class="meta" id="cloudLoginMsg" style="font-weight:600"></span>
        </div>
      </div>

      <div class="card">
        <h2>Dual-Studio Connection (Local Mac LAN + Cloudflare Cloud Studio)</h2>
        <div class="grid2" style="margin-bottom:12px">
          <div>
            <label class="fld">Local Mac MovieTime Studio URL</label>
            <input id="studioUrl" style="width:100%" placeholder="http://127.0.0.1:3100 (Mac) or http://192.168.1.182:3100 (Windows)" />
          </div>
          <div>
            <label class="fld">Cloud Cloudflare Studio URL</label>
            <input id="cloudStudioUrl" style="width:100%" placeholder="https://studio.chroniclesofarda.com" />
          </div>
        </div>
        <div class="grid2" style="margin-bottom:14px">
          <div>
            <label class="fld">Worker Display Name</label>
            <input id="workerName" style="width:100%" placeholder="e.g. Windows Desktop (RTX 3090)" />
          </div>
          <div>
            <label class="fld">Advanced: Manual Worker Token (Optional)</label>
            <input id="workerToken" type="password" style="width:100%" placeholder="Auto-filled when you Sign In above" />
          </div>
        </div>
        <div class="row">
          <button class="btn accent" onclick="saveStudio()">Save &amp; Sync Both Studios</button>
          <button class="btn ghost" onclick="useThisMacLocal()">Use This Mac (127.0.0.1:3100)</button>
          <button class="btn ghost" onclick="scanStudio()">Auto-Scan Local &amp; LAN</button>
          <button class="btn ghost" onclick="analyzeSystem()">Analyze &amp; Optimize Hardware</button>
        </div>
        <div class="meta" id="scanStatus" style="margin-top:8px;font-weight:600"></div>
        <div class="meta" id="profileBox" style="margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--card-soft);border:1px solid var(--border);display:none"></div>
      </div>
    </section>

    <!-- VIEW 5: DIAGNOSTICS & DEBUG -->
    <section id="view-debug" class="view">
      <div class="card">
        <h2>
          <span>System Diagnostics, Engine Paths &amp; Network Probes</span>
          <div class="row">
            <button class="btn ghost sm" onclick="loadDebug()">Run Diagnostics</button>
            <button class="btn sm" onclick="copyDebugBundle()">Copy Debug JSON</button>
          </div>
        </h2>
        <div class="kv-grid" id="debugGrid">
          <div class="kv"><div class="k">Status</div><div class="v">Loading diagnostics...</div></div>
        </div>
      </div>

      <div class="card">
        <h2>Live Activity &amp; Console Log Stream</h2>
        <div class="logs" id="logs">Waiting for events...</div>
      </div>

      <div class="card">
        <h2>Raw /diagnostics JSON Payload</h2>
        <pre class="logs" id="rawJson" style="height:190px">Click Run Diagnostics to inspect full JSON...</pre>
      </div>
    </section>
  </div>
</div>

<script>
let paused = false;
let lastHealth = null;
let lastDebug = null;
let allGallery = [];

const VIEW_TITLES = {
  overview: 'Overview',
  wizard: 'Workflow & Model Setup Wizard',
  gallery: 'Generated Media Gallery',
  models: 'Models & AI Engines',
  connection: 'Dual Studio & Cloud Sync',
  debug: 'Diagnostics & Debug Inspector',
};
let selectedCompWf = 'series';
const COMP_WFS = [
  { id: 'series', name: '1. Daily Animated Series', badge: 'Series Fast', desc: 'Fast Silmarillion chapter renders using native LTX-2.3 MLX / LTX Distilled + Z-Image-Turbo.' },
  { id: 'shorts', name: '2. Viral Shorts & Explainers', badge: 'Zero-GPU CPU', desc: 'High-CTR 1080p documentaries, Elvish Shorts & EN/ES/PT-BR dubs with cinema audio.' },
  { id: 'cinema', name: '3. Phase 3 Feature Movie', badge: 'Cinema Tier', desc: 'MiniMax H3 + Wan 2.1 14B + FLUX.1-dev with 3-tier VRAM/RAM/NVMe SSD streaming.' },
  { id: 'podcast', name: '4. Podcast & 5-Hr Sleep', badge: 'Cloudflare R2', desc: 'Zero-egress Spotify/Apple RSS + 5-Hour Sleep Marathons + 9-platform syndication.' },
];

function renderCompWizard(d) {
  const wrap = document.getElementById('compWizCards');
  if (!wrap) return;
  wrap.innerHTML = COMP_WFS.map(w => {
    const act = selectedCompWf === w.id;
    return `<div onclick="selectedCompWf='${w.id}';renderCompWizard(lastHealth)" style="cursor:pointer;padding:13px;border-radius:12px;border:${act ? '2px solid var(--accent)' : '1px solid var(--border)'};background:${act ? 'var(--accent-soft)' : '#FFF'}">
      <div style="font-weight:700;font-size:13px;margin-bottom:4px">${w.name}</div>
      <span class="tag ${act ? 'run' : 'ok'}" style="margin-bottom:6px">${w.badge}</span>
      <div class="meta">${w.desc}</div>
    </div>`;
  }).join('');
  const det = document.getElementById('compWizDetail');
  if (!d) return;
  const models = d.models || [];
  const cached = models.filter(m => m.downloaded).map(m => m.name);
  det.innerHTML = `<strong>Machine Detected:</strong> ${d.gpuName} (${d.isAppleSilicon ? 'Apple Silicon MLX' : 'NVIDIA CUDA'}) · ` +
    `<strong>Local Studio:</strong> ${d.studioConnected ? 'Synced (' + d.studioUrl + ')' : 'Not connected yet'} · ` +
    `<strong>Cloud Studio:</strong> ${d.cloudConnected ? 'Synced (' + d.cloudStudioUrl + ')' : 'Paste Worker Token'}<br/>` +
    `<strong>Cached Models Ready Now (${cached.length}/${models.length}):</strong> ${cached.length ? cached.join(', ') : 'None yet — click Auto-Download below!'}`;
}

async function runCompanionWizard(autoDownload) {
  const st = document.getElementById('compWizStatus');
  st.textContent = autoDownload ? 'Applying workflow, linking Local Studio & starting model downloads...' : 'Optimizing hardware & activating ready models...';
  const r = await fetch('/wizard/apply', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ workflowId: selectedCompWf, autoDownload }),
  });
  const d = await r.json();
  st.textContent = `Done! Local Studio: ${d.studioConnected ? d.studioUrl : 'Not found'} · Activated: ${(d.activated || []).join(', ') || 'None'} · Downloading: ${(d.queuedDownloads || []).join(', ') || 'None'}`;
  if (d.studioUrl) document.getElementById('studioUrl').value = d.studioUrl;
  refresh();
}

async function useThisMacLocal() {
  document.getElementById('studioUrl').value = 'http://127.0.0.1:3100';
  await saveStudio();
  const s = document.getElementById('scanStatus');
  if (s) s.textContent = 'Linked to Local Studio at http://127.0.0.1:3100!';
}

function switchView(name, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-' + name).classList.add('active');
  document.querySelectorAll('#sideNav button').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.getElementById('viewHeading').textContent = VIEW_TITLES[name] || name;
  if (name === 'gallery') loadGallery();
  if (name === 'debug') loadDebug();
}

function badgeClass(s) {
  if (s === 'ready' || s === 'mlx_ready' || s === 'OK') return 'tag ok';
  if (s === 'Error') return 'tag err';
  if (s && s.includes('download')) return 'tag run';
  return 'tag wait';
}

function fmtUptime(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}h ${m}m` : (m ? `${m}m ${s}s` : `${s}s`);
}

async function refresh() {
  try {
    const r = await fetch('/health', { cache: 'no-store' });
    const d = await r.json();
    lastHealth = d;
    paused = d.paused;

    document.getElementById('appVer').textContent = 'v' + (d.version || '1.7.0');
    document.getElementById('sideChip').textContent = d.workerName || d.gpuName;
    document.getElementById('cntJobs').textContent = d.jobsCompleted || 0;
    document.getElementById('cntModels').textContent = (d.models || []).filter(m => m.downloaded).length;

    const sb = document.getElementById('stateBadge');
    if (d.paused) { sb.className = 'tag wait'; sb.textContent = 'PAUSED'; }
    else if (d.busy) { sb.className = 'tag run'; sb.textContent = `RENDERING (${d.activeJobElapsedSec}s)`; }
    else { sb.className = 'tag ok'; sb.textContent = 'ONLINE · READY'; }

    // Memory & Telemetry
    document.getElementById('memLabel').textContent = d.isAppleSilicon ? 'Unified Memory' : 'RTX VRAM Usage';
    document.getElementById('tempLabel').textContent = d.isAppleSilicon ? 'Engine Backend' : 'GPU Temp / Load';
    const pct = d.vramTotalMb ? Math.min(100, Math.round((d.vramUsedMb / d.vramTotalMb) * 100)) : 0;
    document.getElementById('vram').textContent = d.vramTotalMb ? `${(d.vramUsedMb/1024).toFixed(1)} / ${(d.vramTotalMb/1024).toFixed(1)} GB` : '—';
    document.getElementById('memBar').style.width = pct + '%';
    document.getElementById('gpuSub').textContent = d.gpuName || 'Detecting...';
    document.getElementById('temp').textContent = d.isAppleSilicon
      ? (d.mlxReady ? 'Native MLX' : 'PyTorch MPS')
      : (d.vramTotalMb ? `${d.tempC}°C · ${d.gpuUtilPct}%` : 'CUDA');
    document.getElementById('ssdSub').textContent = `SSD Free: ${d.ssdFreeGb || '—'} GB · RAM: ${d.ramTotalGb || '—'} GB`;
    document.getElementById('jobs').textContent = d.jobsCompleted + (d.avgRenderSec ? ` (${d.avgRenderSec}s avg)` : '');
    document.getElementById('uptimeSub').textContent = 'Uptime: ' + fmtUptime(d.uptimeSec || 0);
    document.getElementById('workerUrl').textContent = d.workerUrl;

    // Dual Studio Sync Indicators in Sidebar
    const ldot = document.getElementById('localDot');
    const cdot = document.getElementById('cloudDot');
    ldot.className = d.studioConnected ? (d.busy ? 'dot busy' : 'dot ok') : 'dot';
    cdot.className = d.cloudConnected ? (d.busy ? 'dot busy' : 'dot ok') : 'dot';
    document.getElementById('localMs').textContent = d.studioConnected ? `${d.localLatencyMs || '<10'}ms ↗` : 'Off ↗';
    document.getElementById('cloudMs').textContent = d.cloudConnected ? `${d.cloudLatencyMs || 'ok'}ms ↗` : (d.hasWorkerToken ? 'Wait ↗' : 'Token ↗');
    if (d.studioUrl) document.getElementById('openLocalLink').href = d.studioUrl;
    if (d.cloudStudioUrl) document.getElementById('openCloudLink').href = d.cloudStudioUrl;
    document.getElementById('dualSub').textContent =
      (d.studioConnected && d.cloudConnected) ? 'Dual Local + Cloud Synced' :
      (d.cloudConnected ? 'Cloud Studio Synced' : (d.studioConnected ? 'Local LAN Synced' : 'Waiting for Studio...'));

    // Prefill Connection inputs once
    if (!document.getElementById('studioUrl').value && d.studioUrl) document.getElementById('studioUrl').value = d.studioUrl;
    if (!document.getElementById('cloudStudioUrl').value && d.cloudStudioUrl) document.getElementById('cloudStudioUrl').value = d.cloudStudioUrl;
    if (!document.getElementById('workerName').value && d.workerName) document.getElementById('workerName').value = d.workerName;

    // Active Job Box
    document.getElementById('vidModel').textContent = d.videoModel || '—';
    const vs = document.getElementById('vidStatus'); vs.textContent = d.videoModelStatus; vs.className = badgeClass(d.videoModelStatus);
    document.getElementById('imgModel').textContent = d.imageModel || '—';
    const ims = document.getElementById('imgStatus'); ims.textContent = d.imageModelStatus; ims.className = badgeClass(d.imageModelStatus);
    document.getElementById('activeBox').className = d.busy ? 'active-box running' : 'active-box';
    document.getElementById('activity').textContent = d.paused
      ? 'Paused — not accepting new GPU jobs (Local & Cloud heartbeats still live)'
      : (d.busy ? `[${d.activeJobType || 'Job'}] ${d.activeJob} — running (${d.activeJobElapsedSec}s)` : 'Idle — synced with Local & Cloud Studio and ready for jobs');
    document.getElementById('activePrompt').textContent = d.activeJobPrompt || '';
    document.getElementById('pauseBtn').textContent = d.paused ? 'Resume GPU' : 'Pause GPU';
    document.getElementById('errBox').textContent = [d.lastError, d.cloudError].filter(Boolean).join(' · ');

    // Auto-Optimized Profile
    const pb = document.getElementById('profileBox');
    if (d.systemProfile) {
      const p = d.systemProfile;
      pb.style.display = 'block';
      pb.innerHTML = `<strong>Auto-Optimized Profile:</strong> ${p.tierLabel} · <code>${p.precision.toUpperCase()}</code> · Offload: <code>${p.recommendedOffloadMode}</code> · SSD: <code>${p.bestDriveFreeGb} GB free (${p.ssdWriteMbPerSec || 0} MB/s)</code> · Cinema Pick: <code>${p.recommendedCinemaVideo}</code>`;
    }

    // Recent Jobs Table with Direct Output Links
    const tb = document.getElementById('jobsTable');
    if (d.recentJobs && d.recentJobs.length) {
      tb.innerHTML = d.recentJobs.map(j => {
        const links = [];
        if (j.localUrl) links.push(`<a class="btn ghost sm" href="${j.localUrl}" target="_blank">Local ↗</a>`);
        if (j.cloudUrl) links.push(`<a class="btn accent sm" href="${j.cloudUrl}" target="_blank">Cloud R2 ↗</a>`);
        return `<tr><td>${j.time}</td><td><strong>${j.label}</strong><div class="meta">${j.detail || ''}</div></td><td>${j.type}</td><td>${j.durationSec}s</td><td><span class="${badgeClass(j.status)}">${j.status}</span></td><td>${links.join(' ') || '—'}</td></tr>`;
      }).join('');
    }

    // Models Table
    const mt = document.getElementById('modelsTable');
    if (d.models && d.models.length) {
      mt.innerHTML = d.models.map(m => {
        const stTag = m.active ? '<span class="tag ok">ACTIVE</span>' : (m.downloading ? '<span class="tag run">DOWNLOADING</span>' : (m.downloaded ? '<span class="tag ok">CACHED</span>' : '<span class="tag wait">NOT DOWNLOADED</span>'));
        const act = m.active
          ? '<span class="meta">Selected</span>'
          : (m.downloaded
              ? `<button class="btn sm" onclick="selectModel('${m.kind}','${m.id}')">Use Model</button>`
              : `<button class="btn ghost sm" onclick="downloadModel('${m.id}')">Download (${m.sizeGb} GB)</button>`);
        return `<tr><td><strong>${m.name}</strong><div class="meta"><code>${m.id}</code></div></td><td>${m.kind}</td><td>${m.tier}</td><td>${m.sizeGb} GB</td><td>${stTag}</td><td>${act}</td></tr>`;
      }).join('');
    }

    renderCompWizard(d);
    // Logs
    const lb = document.getElementById('logs');
    lb.textContent = (d.logs || []).join('\n') || 'Worker online — ready.';
    lb.scrollTop = lb.scrollHeight;
  } catch {
    // Restarting after update
  }
}

async function loadGallery() {
  try {
    const r = await fetch('/gallery', { cache: 'no-store' });
    const d = await r.json();
    allGallery = d.items || [];
    document.getElementById('cntMedia').textContent = allGallery.length;
    renderGallery();
  } catch (e) {
    document.getElementById('galleryGrid').innerHTML = '<div class="meta">Could not load gallery: ' + e + '</div>';
  }
}

function renderGallery() {
  const flt = document.getElementById('galFilter').value;
  const items = allGallery.filter(it => flt === 'all' || it.category === flt);
  const grid = document.getElementById('galleryGrid');
  if (!items.length) {
    grid.innerHTML = '<div class="meta">No generated items match this filter yet.</div>';
    return;
  }
  grid.innerHTML = items.map(it => {
    const mediaEl = it.isVideo
      ? `<video controls preload="metadata" src="${it.localUrl}"></video>`
      : `<a href="${it.localUrl}" target="_blank"><img loading="lazy" src="${it.localUrl}" alt="" /></a>`;
    const cloudBtn = it.cloudUrl ? `<a class="btn accent sm" href="${it.cloudUrl}" target="_blank">Cloud R2 ↗</a>` : '';
    return `<div class="media-card">
      <div class="media-thumb">${mediaEl}<span class="media-badge">${it.category}</span></div>
      <div class="media-body">
        <div class="media-title" title="${it.title}">${it.title}</div>
        <div class="meta">${it.sizeMb} MB · ${it.modifiedAt}</div>
        <div class="media-links">
          <a class="btn ghost sm" href="${it.localUrl}" target="_blank">Open File ↗</a>
          <a class="btn ghost sm" href="${it.localUrl}" download="${it.filename}">Download</a>
          ${cloudBtn}
        </div>
      </div>
    </div>`;
  }).join('');
}

async function loadDebug() {
  try {
    const r = await fetch('/diagnostics', { cache: 'no-store' });
    const d = await r.json();
    lastDebug = d;
    const rows = [
      ['App Version', 'v' + d.version],
      ['Host & Platform', d.platform + ' · ' + d.hostname],
      ['Python Runtime', d.pythonVersion + ' (' + d.pythonExecutable + ')'],
      ['Local Studio Sync', d.localStudioConnected ? `OK (${d.localStudioUrl} · ${d.localLatencyMs}ms)` : `Disconnected (${d.localStudioUrl})`],
      ['Cloud Studio Sync', d.cloudStudioConnected ? `OK (${d.cloudStudioUrl} · ${d.cloudLatencyMs}ms)` : `Disconnected (${d.cloudStudioUrl})`],
      ['Worker Token Loaded', d.hasWorkerToken ? 'YES (Protected Bearer)' : 'NO (Paste token in Studio & Cloud tab)'],
      ['Native MLX Engines', `mflux=${d.mlxEngines?.mfluxBin ? 'OK' : 'no'} · ltx-2-mlx=${d.mlxEngines?.ltxMlxBin ? 'OK' : 'no'}`],
      ['CUDA / MPS PyTorch', `CUDA=${d.cudaAvailable} · MPS=${d.mpsAvailable}`],
      ['FFmpeg Available', d.ffmpegPath || 'Not found on PATH'],
      ['Proxy & SSL Hygiene', `HTTP_PROXY=${d.httpProxySet ? 'set (bypassed for LAN)' : 'none'} · SSL_CERT_OK=${d.sslCertOk}`],
      ['HF Offline Cache', d.ltxCachedLocally ? 'dgrauet/ltx-2.3-mlx-q4 cached locally' : 'Online download mode'],
      ['Startup Log Path', d.startupLogPath],
    ];
    document.getElementById('debugGrid').innerHTML = rows.map(([k, v]) =>
      `<div class="kv"><div class="k">${k}</div><div class="v">${v}</div></div>`
    ).join('');
    document.getElementById('rawJson').textContent = JSON.stringify(d, null, 2);
  } catch (e) {
    document.getElementById('rawJson').textContent = 'Diagnostics failed: ' + e;
  }
}

function copyDebugBundle() {
  const txt = JSON.stringify({ diagnostics: lastDebug, health: lastHealth }, null, 2);
  navigator.clipboard.writeText(txt);
  const b = document.getElementById('updateBanner');
  b.style.display = 'flex';
  document.getElementById('updateText').textContent = 'Copied full Debug Support JSON to clipboard!';
  document.getElementById('applyUpdateBtn').style.display = 'none';
  setTimeout(() => { b.style.display = 'none'; }, 2800);
}

async function checkAndPromptUpdate() {
  const banner = document.getElementById('updateBanner');
  const txt = document.getElementById('updateText');
  const btn = document.getElementById('applyUpdateBtn');
  banner.style.display = 'flex';
  txt.textContent = 'Checking Cloud Studio & GitHub for updates...';
  btn.style.display = 'none';
  try {
    const r = await fetch('/update/check', { cache: 'no-store' });
    const d = await r.json();
    if (d.updateAvailable) {
      txt.innerHTML = `<strong>Update available: v${d.latestVersion}</strong> (installed: v${d.currentVersion} · source: ${d.source})`;
      btn.textContent = `Update to v${d.latestVersion} & Restart`;
      btn.style.display = 'inline-block';
    } else if (d.ok) {
      txt.innerHTML = `Up to date (<strong>v${d.currentVersion}</strong> via ${d.source}).`;
      btn.textContent = 'Re-Sync & Restart';
      btn.style.display = 'inline-block';
    } else {
      txt.textContent = d.error || 'Could not check updates.';
    }
  } catch (e) { txt.textContent = 'Update check failed: ' + e; }
}

async function applyUpdateNow() {
  const txt = document.getElementById('updateText');
  const btn = document.getElementById('applyUpdateBtn');
  btn.disabled = true;
  txt.textContent = 'Updating Companion & preserving config/models...';
  try {
    const r = await fetch('/update/apply', { method: 'POST' });
    const d = await r.json();
    if (d.ok) {
      txt.innerHTML = `<strong>Updated to v${d.newVersion}!</strong> Restarting Companion...`;
      setTimeout(() => location.reload(), 3200);
    } else { txt.textContent = d.error || 'Update failed.'; btn.disabled = false; }
  } catch { setTimeout(() => location.reload(), 3000); }
}

async function signInCloudCompanion() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const cloudStudioUrl = document.getElementById('cloudStudioUrl').value.trim() || 'https://studio.chroniclesofarda.com';
  const msg = document.getElementById('cloudLoginMsg');
  const btn = document.getElementById('cloudLoginBtn');
  if (!email || !password) { msg.textContent = 'Enter your Cloud Studio email and password.'; msg.style.color = '#9E2A1C'; return; }
  btn.disabled = true;
  msg.textContent = 'Signing into Cloud Studio & pairing Companion...';
  msg.style.color = 'var(--ink-soft)';
  try {
    const r = await fetch('/cloud/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ email, password, cloudStudioUrl }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.detail || d.error || 'Invalid email or password');
    document.getElementById('loginPassword').value = '';
    if (d.studioUrl) document.getElementById('studioUrl').value = d.studioUrl;
    msg.textContent = 'Connected to Cloud Studio as ' + d.email + '!' + (d.suggestedLocalStudioUrl ? ' (Mac LAN: ' + d.suggestedLocalStudioUrl + ')' : '');
    msg.style.color = '#15803D';
    refresh();
  } catch (ex) {
    msg.textContent = ex.message || 'Sign in failed';
    msg.style.color = '#9E2A1C';
  } finally {
    btn.disabled = false;
  }
}

async function scanStudio() {
  const s = document.getElementById('scanStatus');
  if (s) s.textContent = 'Scanning localhost (127.0.0.1:3100) & LAN subnet for MovieTime Studio...';
  const r = await fetch('/discover', { method: 'POST' });
  const d = await r.json();
  if (d.studioUrl) {
    document.getElementById('studioUrl').value = d.studioUrl;
    if (s) s.textContent = 'Found & connected to MovieTime Studio at ' + d.studioUrl + '!';
  } else {
    if (s) s.textContent = 'No MovieTime Studio responded on port 3100 yet — ensure MovieTime Studio is running.';
  }
  refresh();
}
async function saveStudio() {
  const body = {
    studioUrl: document.getElementById('studioUrl').value.trim(),
    cloudStudioUrl: document.getElementById('cloudStudioUrl').value.trim(),
    workerName: document.getElementById('workerName').value.trim(),
  };
  const tok = document.getElementById('workerToken').value.trim();
  if (tok) body.workerToken = tok;
  await fetch('/config', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body) });
  refresh();
}
async function togglePause() { await fetch(paused ? '/resume' : '/pause', { method: 'POST' }); refresh(); }
async function preloadModels() { await fetch('/preload', { method: 'POST' }); refresh(); }
async function analyzeSystem() { await fetch('/analyze', { method: 'POST' }); refresh(); }
async function downloadModel(modelId) {
  await fetch('/models/download', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ modelId }) });
  refresh();
}
async function selectModel(kind, modelId) {
  await fetch('/models/select', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ kind, modelId }) });
  refresh();
}

refresh();
loadGallery();
setInterval(refresh, 2500);
</script>
</body>
</html>
"""
