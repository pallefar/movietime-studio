// MovieTime Studio Cloud — Interactive Side-by-Side Workflow Showdown & Scoring Page (/showdown)

export const SHOWDOWN_STUDIO_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Workflow Showdown Lab — Side-by-Side Compare &amp; Score · MovieTime Studio</title>
<style>
  :root {
    --bg: #08090D; --surface: #11131B; --surface-2: #171B26; --border: rgba(255,255,255,0.09);
    --ink: #F3EFE6; --ink-soft: #9CA3B2; --gold: #E2BE78; --ember: #D95338; --ok: #4ADE80; --info: #60A5FA;
  }
  body.light {
    --bg: #F6F4EE; --surface: #FFFFFF; --surface-2: #F0ECE2; --border: rgba(18,21,30,0.12);
    --ink: #141721; --ink-soft: #5A6070; --gold: #9A6E1C; --ember: #C24126; --ok: #15803D; --info: #1D4ED8;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; background: var(--bg); color: var(--ink); }
  .top {
    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
    gap: 12px; flex-wrap: wrap; padding: 14px 24px; background: rgba(11,13,19,0.92); backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }
  body.light .top { background: rgba(255,255,255,0.94); }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand h1 { margin: 0; font-size: 16.5px; font-weight: 700; letter-spacing: -0.01em; }
  .badge { font-size: 10.5px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgba(226,190,120,0.16); color: var(--gold); border: 1px solid rgba(226,190,120,0.38); }
  .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .btn {
    padding: 8px 14px; border-radius: 9px; border: 1px solid var(--border); background: var(--surface-2);
    color: var(--ink); font-size: 12.2px; font-weight: 600; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;
  }
  .btn:hover { filter: brightness(1.12); }
  .btn.accent { background: linear-gradient(135deg, #E2BE78, #C49642); color: #0B0C10; border-color: rgba(255,235,190,0.45); font-weight: 700; }
  .btn.ok { background: linear-gradient(135deg, #22C55E, #16A34A); color: #FFF; border-color: rgba(74,222,128,0.45); }
  .btn.sm { padding: 5px 10px; font-size: 11.2px; }
  select, input[type="text"], textarea {
    background: var(--surface-2); color: var(--ink); border: 1px solid var(--border); border-radius: 8px;
    padding: 7px 11px; font-size: 12.5px; font-family: inherit;
  }
  .wrap { max-width: 1680px; margin: 0 auto; padding: 22px 24px 64px; display: flex; flex-direction: column; gap: 22px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px 20px; }
  .card h2 { margin: 0 0 12px; font-size: 14.5px; font-weight: 700; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .meta { font-size: 12px; color: var(--ink-soft); }
  .reel-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; }
  .reel-card { background: var(--surface-2); border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .reel-card.winner { border-color: var(--gold); box-shadow: 0 0 0 1px rgba(226,190,120,0.4); }
  .reel-card video { width: 100%; aspect-ratio: 16/9; border-radius: 8px; background: #000; object-fit: cover; }
  .shot-row { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
  .shot-grid { display: grid; grid-template-columns: 270px repeat(3, minmax(240px, 1fr)); gap: 14px; align-items: start; }
  @media (max-width: 1180px) { .shot-grid { grid-template-columns: repeat(2, 1fr); } }
  @media (max-width: 680px) { .shot-grid { grid-template-columns: 1fr; } }
  .col-box { background: var(--surface-2); border: 1px solid var(--border); border-radius: 11px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  .col-box img, .col-box video { width: 100%; aspect-ratio: 16/9; border-radius: 8px; background: #000; object-fit: cover; display: block; cursor: pointer; }
  .pill { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.08); color: var(--ink); }
  .pill.fast { background: rgba(74,222,128,0.16); color: var(--ok); }
  .pill.audio { background: rgba(96,165,250,0.18); color: var(--info); }
  .pill.gold { background: rgba(226,190,120,0.2); color: var(--gold); }
  .score-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; }
  .score-row input[type="range"] { flex: 1; accent-color: #E2BE78; }
  .score-val { font-family: ui-monospace, Consolas, monospace; font-weight: 700; color: var(--gold); min-width: 34px; text-align: right; }
  .score-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
  .big-score { font-size: 28px; font-weight: 800; color: var(--gold); font-variant-numeric: tabular-nums; }
  .toast { position: fixed; bottom: 20px; right: 20px; z-index: 90; padding: 11px 16px; border-radius: 10px; background: #141925; color: #FFF; border: 1px solid rgba(226,190,120,0.5); font-size: 12.5px; font-weight: 600; display: none; box-shadow: 0 12px 30px rgba(0,0,0,0.45); }
  .modal-bg { position: fixed; inset: 0; background: rgba(0,0,0,0.82); z-index: 100; display: none; align-items: center; justify-content: center; padding: 24px; }
  .modal-bg img { max-width: 92vw; max-height: 86vh; border-radius: 12px; border: 1px solid rgba(255,255,255,0.2); }
</style>
</head>
<body>
  <div class="top">
    <div class="brand">
      <a class="btn sm" href="/">← Back to Studio</a>
      <h1>⚔️ Side-by-Side Workflow Showdown &amp; Scoring Lab</h1>
      <span class="badge" id="runStatusBadge">Loading runs...</span>
    </div>
    <div class="row">
      <select id="runSelect" onchange="selectRun(this.value)"></select>
      <button class="btn accent sm" onclick="playAllReels()">▶ Play All 3 Full Reels Synced</button>
      <button class="btn sm" onclick="pauseAllVideos()">⏸ Pause All</button>
      <button class="btn sm" onclick="toggleTheme()" id="themeBtn">☀️ Light</button>
    </div>
  </div>

  <div class="wrap" id="appRoot">
    <div class="card">
      <h2><span>Loading Showdown Runs...</span></h2>
      <div class="meta">Fetching FLUX.1-dev master keyframes and 3-engine video reels from Cloud Studio R2...</div>
    </div>
  </div>

  <div class="toast" id="toast"></div>
  <div class="modal-bg" id="imgModal" onclick="this.style.display='none'"><img id="imgModalSrc" src="" alt="" /></div>

<script>
let ALL_RUNS = [];
let CUR_RUN = null;
let SCORES = {}; // { engines: { [engKey]: { visual, motion, fidelity, audio, notes, shots: { [shotId]: num } } } }

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__t);
  window.__t = setTimeout(() => { el.style.display = 'none'; }, 3200);
}
function toggleTheme() {
  const isLight = document.body.classList.toggle('light');
  localStorage.setItem('mt_showdown_theme', isLight ? 'light' : 'dark');
  document.getElementById('themeBtn').textContent = isLight ? '🌙 Dark' : '☀️ Light';
}
if (localStorage.getItem('mt_showdown_theme') === 'light') {
  document.body.classList.add('light');
  document.getElementById('themeBtn').textContent = '🌙 Dark';
}
function mediaUrl(r2KeyOrUrl) {
  if (!r2KeyOrUrl) return '';
  if (r2KeyOrUrl.startsWith('http://') || r2KeyOrUrl.startsWith('https://') || r2KeyOrUrl.startsWith('/')) return r2KeyOrUrl;
  return '/api/r2/object/' + encodeURIComponent(r2KeyOrUrl);
}
function esc(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function openZoom(src) {
  document.getElementById('imgModalSrc').src = src;
  document.getElementById('imgModal').style.display = 'flex';
}
function playAllReels() {
  const vids = Array.from(document.querySelectorAll('video.full-reel-vid'));
  vids.forEach((v, i) => { v.currentTime = 0; v.muted = (i !== vids.length - 1); v.play().catch(()=>{}); });
  toast('Playing all 3 full reels synchronized! (Audio active on last column — unmute any video to switch audio)');
}
function playShotSynced(shotId) {
  const vids = Array.from(document.querySelectorAll('video[data-shot-id="' + shotId + '"]'));
  vids.forEach((v, i) => { v.currentTime = 0; v.muted = (i !== vids.length - 1); v.play().catch(()=>{}); });
}
function pauseAllVideos() {
  document.querySelectorAll('video').forEach(v => v.pause());
}
function engineAvg(engKey) {
  const e = (SCORES.engines && SCORES.engines[engKey]) || {};
  const vals = [e.visual, e.motion, e.fidelity, e.audio].map(Number).filter(n => Number.isFinite(n) && n > 0);
  const shotVals = Object.values(e.shots || {}).map(Number).filter(n => Number.isFinite(n) && n > 0);
  const all = vals.concat(shotVals);
  if (!all.length) return null;
  return (all.reduce((a, b) => a + b, 0) / all.length);
}
function updateScore(engKey, field, val) {
  SCORES.engines = SCORES.engines || {};
  SCORES.engines[engKey] = SCORES.engines[engKey] || { visual: 8, motion: 8, fidelity: 8, audio: 8, notes: '', shots: {} };
  if (field.startsWith('shot:')) {
    const sid = field.slice(5);
    SCORES.engines[engKey].shots = SCORES.engines[engKey].shots || {};
    SCORES.engines[engKey].shots[sid] = Number(val);
    const lbl = document.getElementById('sv_' + engKey + '_shot_' + sid);
    if (lbl) lbl.textContent = val + '/10';
  } else if (field === 'notes') {
    SCORES.engines[engKey].notes = val;
  } else {
    SCORES.engines[engKey][field] = Number(val);
    const lbl = document.getElementById('sv_' + engKey + '_' + field);
    if (lbl) lbl.textContent = val + '/10';
  }
  const avg = engineAvg(engKey);
  const avgEl = document.getElementById('avg_' + engKey);
  if (avgEl) avgEl.textContent = avg ? avg.toFixed(2) + ' / 10' : '—';
}
async function saveScores(silent) {
  if (!CUR_RUN) return;
  const r = await fetch('/api/showdowns/' + encodeURIComponent(CUR_RUN.id) + '/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scores: SCORES }),
  });
  const d = await r.json();
  if (d.ok) {
    if (!silent) toast('Scores saved to Cloud Studio D1!');
  } else {
    toast('Save failed: ' + (d.error || r.status));
  }
}
async function crownWinner(engKey, engLabel, modelId) {
  if (!CUR_RUN) return;
  await saveScores(true);
  const avg = engineAvg(engKey);
  const r = await fetch('/api/showdowns/' + encodeURIComponent(CUR_RUN.id) + '/promote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      winnerEngine: engKey,
      winnerLabel: engLabel,
      videoModel: modelId,
      imageModel: CUR_RUN.imageModel || 'black-forest-labs/FLUX.1-dev',
      avgScore: avg ? Number(avg.toFixed(2)) : null,
      notes: (SCORES.engines?.[engKey]?.notes || ''),
    }),
  });
  const d = await r.json();
  if (d.ok) {
    CUR_RUN.winnerEngine = engKey;
    toast('🏆 Crowned "' + engLabel + '" & saved as reusable Studio Workflow Profile!');
    renderRun();
  } else {
    toast('Promote failed: ' + (d.error || r.status));
  }
}

function renderRun() {
  const root = document.getElementById('appRoot');
  if (!CUR_RUN) {
    document.getElementById('runStatusBadge').textContent = 'NO RUNS YET';
    root.innerHTML = '<div class="card"><h2><span>No Side-by-Side Showdown Runs Uploaded Yet</span></h2>' +
      '<div class="meta" style="line-height:1.7">Once <strong>MiniMax-H3-GGUF</strong> finishes downloading on your RTX 3090 and Companion updates to <code>v2.10.15</code>, running <code>node scripts/run_rtx3090_3model_showdown.mjs</code> will render 4 master <strong>FLUX.1-dev</strong> keyframes once, animate all 4 shots across <strong>LTX-Video-0.9.7-distilled</strong>, <strong>CogVideoX-5b-I2V</strong>, and <strong>MiniMax-H3 Q4_K GGUF (Video+Audio)</strong>, and stream every image &amp; video straight onto this page for synchronized comparison &amp; scoring!</div></div>';
    return;
  }
  document.getElementById('runStatusBadge').textContent = CUR_RUN.winnerEngine ? ('🏆 Winner: ' + CUR_RUN.winnerEngine) : 'READY TO SCORE';
  const kfs = Array.isArray(CUR_RUN.keyframes) ? CUR_RUN.keyframes : [];
  const engObj = CUR_RUN.engines || {};
  const engList = Object.entries(engObj).map(([k, v]) => ({ key: k, ...v }));

  // Ensure score defaults exist
  SCORES.engines = SCORES.engines || {};
  for (const e of engList) {
    SCORES.engines[e.key] = SCORES.engines[e.key] || { visual: 8, motion: 8, fidelity: 8, audio: 8, notes: '', shots: {} };
  }

  let html = '';

  // 1. Header + Full Reels Side-by-Side
  html += '<div class="card">' +
    '<h2><span>🎬 ' + esc(CUR_RUN.title) + '</span>' +
    '<div class="row">' +
      '<span class="pill gold">Master Images: ' + esc(CUR_RUN.imageModel || 'FLUX.1-dev') + '</span>' +
      (CUR_RUN.comparisonUrl ? '<a class="btn sm" href="' + mediaUrl(CUR_RUN.comparisonUrl) + '" target="_blank">Open 3-Way Split Master MP4 ↗</a>' : '') +
      '<button class="btn ok sm" onclick="saveScores(false)">💾 Save All Scores</button>' +
    '</div></h2>' +
    '<div class="meta" style="margin-bottom:14px">' + esc(CUR_RUN.concept || 'Same FLUX.1-dev master keyframes animated across 3 RTX 3090 video engines for head-to-head speed, motion, and audio comparison.') + '</div>' +
    '<div class="reel-grid">' +
    engList.map(e => {
      const isWin = CUR_RUN.winnerEngine === e.key;
      const avg = engineAvg(e.key);
      return '<div class="reel-card ' + (isWin ? 'winner' : '') + '">' +
        '<div class="row" style="justify-content:space-between">' +
          '<strong>' + (isWin ? '🏆 ' : '') + esc(e.label || e.key) + '</strong>' +
          '<div class="row" style="gap:5px"><span class="pill fast">' + (e.totalWallSec || 0) + 's total</span>' + (e.hasNativeAudio ? '<span class="pill audio">Native 32kHz Audio</span>' : '') + '</div>' +
        '</div>' +
        '<div class="meta"><code>' + esc(e.model) + '</code> · Score: <strong style="color:var(--gold)">' + (avg ? avg.toFixed(1) + '/10' : 'Unscored') + '</strong></div>' +
        (e.outputUrl
          ? '<video class="full-reel-vid" controls playsinline preload="metadata" src="' + mediaUrl(e.outputUrl) + '"></video>'
          : '<div class="meta" style="padding:28px;text-align:center;color:var(--ember)">' + esc(e.error || 'No full reel output yet') + '</div>') +
      '</div>';
    }).join('') +
    '</div></div>';

  // 1b. Mac M5 Max (Local MLX) vs Windows RTX 3090 (CUDA FP8) Hardware Speed Comparison Card
  html += '<div class="card">' +
    '<h2><span>⚡ Hardware Speed Benchmark: Windows RTX 3090 (CUDA FP8) vs Mac M5 Max (Local MLX)</span><span class="pill fast">RTX 3090 = 1.85×–2.09× Faster · Dual-Node = 2.85× Faster</span></h2>' +
    '<div class="meta" style="margin-bottom:10px">Measured directly from live production logs of <strong>Part IV (Mac M5 Max, 14 shots / 506s video)</strong> vs <strong>Part V &amp; Showdown (Windows RTX 3090 24GB, v2.10.19)</strong>:</div>' +
    '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.2px">' +
      '<thead><tr style="text-align:left;border-bottom:1px solid var(--border);color:var(--ink-soft)">' +
        '<th style="padding:8px 10px">Node &amp; Engine</th><th style="padding:8px 10px">Warm Speed / Beat</th><th style="padding:8px 10px">Render Time / 1s Video</th><th style="padding:8px 10px">Est. Full 180-Shot Part (~100 min)</th><th style="padding:8px 10px">Best Role</th>' +
      '</tr></thead><tbody>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>RTX 3090 · Z-Image-Turbo (CUDA)</strong></td><td style="padding:8px 10px;color:var(--ok)"><strong>5.5s</strong> / 1024×576</td><td style="padding:8px 10px">—</td><td style="padding:8px 10px"><strong>2.09× faster</strong> than Mac</td><td style="padding:8px 10px">Fast Series Keyframes</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>Mac M5 Max · Z-Image-Turbo (MLX Q4)</strong></td><td style="padding:8px 10px">11.4s / 1024×576</td><td style="padding:8px 10px">—</td><td style="padding:8px 10px">Baseline (1.0×)</td><td style="padding:8px 10px">Parallel Mac Keyframes</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>RTX 3090 · FLUX.1-dev (12B FP8)</strong></td><td style="padding:8px 10px;color:var(--gold)"><strong>46.3s</strong> / 1280×720</td><td style="padding:8px 10px">—</td><td style="padding:8px 10px">Hero Stills &amp; Thumbnails</td><td style="padding:8px 10px">Explainers, Cast &amp; Viral Hooks</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>🏆 RTX 3090 · LTX-Video 0.9.7 Distilled (13B FP8)</strong></td><td style="padding:8px 10px;color:var(--ok)"><strong>32.1s</strong> / ~4.6s clip</td><td style="padding:8px 10px;color:var(--ok)"><strong>8.37s</strong> (9.58s w/ KF)</td><td style="padding:8px 10px;color:var(--ok)"><strong>~16.0 hrs</strong> (1.85× faster!)</td><td style="padding:8px 10px">Primary Animated Book Series</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>Mac M5 Max · LTX-2.3 MLX (Q4 Unified)</strong></td><td style="padding:8px 10px">~80.0s / ~5.0s clip</td><td style="padding:8px 10px">16.00s (17.73s w/ KF)</td><td style="padding:8px 10px">~29.6 hrs (Baseline 1.0×)</td><td style="padding:8px 10px">2nd Parallel Book Node (Combined: ~10.4 hrs!)</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>🎬 RTX 3090 · MiniMax-H3 Q4_K GGUF (Video+Audio)</strong></td><td style="padding:8px 10px;color:var(--info)"><strong>154.8s</strong> / 4.5s clip</td><td style="padding:8px 10px">34.40s</td><td style="padding:8px 10px">Hero Shots / Shorts (~11m for 18s)</td><td style="padding:8px 10px">Character Acting, Trailers &amp; Native 32kHz Audio</td></tr>' +
        '<tr><td style="padding:8px 10px"><strong>RTX 3090 · CogVideoX-5b I2V (5B)</strong></td><td style="padding:8px 10px">191.8s / 4.5s clip</td><td style="padding:8px 10px">42.60s</td><td style="padding:8px 10px">Atmospheric B-Roll (needs pure BF16)</td><td style="padding:8px 10px">Optional Moody Loops (disable FP8 cast)</td></tr>' +
      '</tbody></table></div></div>';

  // 2. Shot-by-Shot 4-Column Comparison Matrix (FLUX Keyframe + 3 Video Models)
  html += '<div class="row" style="justify-content:space-between"><h2 style="margin:0;font-size:15px">🎞️ Shot-by-Shot Matrix (FLUX.1-dev Master Keyframe vs All 3 Video Engines)</h2><span class="meta">Click any FLUX keyframe to inspect full 1280×720 resolution · Click Play Synced on any row to compare motion frame-by-frame</span></div>';

  for (const kf of kfs) {
    const sid = kf.shot;
    html += '<div class="shot-row">' +
      '<div class="row" style="justify-content:space-between">' +
        '<div><strong>Shot ' + sid + ': ' + esc(kf.title || ('Shot ' + sid)) + '</strong> <span class="meta">· FLUX.1-dev render: ' + (kf.wallSec || '?') + 's</span></div>' +
        '<button class="btn accent sm" onclick="playShotSynced(' + sid + ')">▶ Play Shot ' + sid + ' Synced (All 3)</button>' +
      '</div>' +
      (kf.narration ? '<div class="meta" style="font-style:italic">"' + esc(kf.narration) + '"</div>' : '') +
      '<div class="shot-grid">' +
        // Col 1: FLUX Master Keyframe
        '<div class="col-box">' +
          '<div class="row" style="justify-content:space-between"><span class="pill gold">FLUX.1-dev Master</span><span class="meta">' + (kf.wallSec ? kf.wallSec + 's' : 'cached') + '</span></div>' +
          (kf.url ? '<img src="' + mediaUrl(kf.url) + '" alt="FLUX Shot ' + sid + '" onclick="openZoom(this.src)" />' : '<div class="meta">No image</div>') +
          '<div class="meta" style="font-size:11px">Shared input keyframe fed identically into all 3 video models →</div>' +
        '</div>' +
        // Cols 2-4: Each Video Engine
        engList.map(e => {
          const sh = (e.shots || []).find(x => Number(x.shot) === Number(sid));
          const curSc = (SCORES.engines[e.key]?.shots?.[sid]) || 8;
          return '<div class="col-box">' +
            '<div class="row" style="justify-content:space-between"><strong style="font-size:12px">' + esc(e.label || e.key) + '</strong><span class="pill fast">' + (sh && sh.wallSec ? sh.wallSec + 's' : '—') + '</span></div>' +
            (sh && sh.url
              ? '<video data-shot-id="' + sid + '" controls playsinline preload="metadata" src="' + mediaUrl(sh.url) + '"></video>'
              : '<div class="meta" style="padding:36px 8px;text-align:center">' + esc(e.error || 'Pending') + '</div>') +
            '<div class="score-row"><span>Shot Score</span><input type="range" min="1" max="10" step="0.5" value="' + curSc + '" oninput="updateScore(\\'' + e.key + '\\',\\'shot:' + sid + '\\',this.value)" onchange="saveScores(true)" /><span class="score-val" id="sv_' + e.key + '_shot_' + sid + '">' + curSc + '/10</span></div>' +
          '</div>';
        }).join('') +
      '</div></div>';
  }

  // 3. Final Scorecard & Crown Winner Panel
  html += '<div class="card"><h2><span>🏆 Director Scorecard &amp; Save Winning Studio Workflow</span><button class="btn ok sm" onclick="saveScores(false)">💾 Save Scores</button></h2>' +
    '<div class="score-board">' +
    engList.map(e => {
      const sc = SCORES.engines[e.key] || { visual: 8, motion: 8, fidelity: 8, audio: 8, notes: '' };
      const avg = engineAvg(e.key);
      const isWin = CUR_RUN.winnerEngine === e.key;
      const sliders = [
        ['visual', 'Visual Sharpness'],
        ['motion', 'Motion Fluidity'],
        ['fidelity', 'Prompt & Keyframe Lock'],
        ['audio', 'Audio / Atmosphere'],
      ].map(([f, lbl]) =>
        '<div class="score-row"><span>' + lbl + '</span><input type="range" min="1" max="10" step="0.5" value="' + (sc[f] || 8) + '" oninput="updateScore(\\'' + e.key + '\\',\\'' + f + '\\',this.value)" onchange="saveScores(true)" /><span class="score-val" id="sv_' + e.key + '_' + f + '">' + (sc[f] || 8) + '/10</span></div>'
      ).join('');
      return '<div class="reel-card ' + (isWin ? 'winner' : '') + '">' +
        '<div class="row" style="justify-content:space-between"><strong>' + esc(e.label || e.key) + '</strong><span class="big-score" id="avg_' + e.key + '">' + (avg ? avg.toFixed(2) + ' / 10' : '—') + '</span></div>' +
        '<div class="meta">Total Time: <strong>' + (e.totalWallSec || 0) + 's</strong> · Avg/Shot: <strong>' + (e.shots?.length ? (e.totalWallSec / e.shots.length).toFixed(1) + 's' : '—') + '</strong></div>' +
        sliders +
        '<textarea rows="2" placeholder="Director notes (e.g., best for Part 5 hero scenes, fastest for Shorts...)" oninput="updateScore(\\'' + e.key + '\\',\\'notes\\',this.value)" onblur="saveScores(true)">' + esc(sc.notes || '') + '</textarea>' +
        '<button class="btn ' + (isWin ? 'ok' : 'accent') + '" onclick="crownWinner(\\'' + e.key + '\\',\\'' + esc(e.label || e.key).replace(/'/g, '') + '\\',\\'' + esc(e.model || '') + '\\')">' + (isWin ? '🏆 Crowned Winner & Saved to Workflows' : '🏆 Crown Winner & Save as Workflow') + '</button>' +
      '</div>';
    }).join('') +
    '</div></div>';

  root.innerHTML = html;
}

function selectRun(id) {
  CUR_RUN = ALL_RUNS.find(r => r.id === id) || ALL_RUNS[0] || null;
  SCORES = (CUR_RUN && CUR_RUN.scores) ? JSON.parse(JSON.stringify(CUR_RUN.scores)) : { engines: {} };
  renderRun();
}

async function boot() {
  try {
    const r = await fetch('/api/showdowns', { cache: 'no-store' });
    if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json();
    ALL_RUNS = d.runs || [];
    const sel = document.getElementById('runSelect');
    if (ALL_RUNS.length) {
      sel.innerHTML = ALL_RUNS.map(x => '<option value="' + esc(x.id) + '">' + esc(x.title) + ' (' + esc((x.createdAt || '').slice(0, 16)) + ')</option>').join('');
      selectRun(ALL_RUNS[0].id);
    } else {
      sel.innerHTML = '<option value="">No showdown runs yet</option>';
      selectRun(null);
    }
  } catch (e) {
    document.getElementById('appRoot').innerHTML = '<div class="card"><h2>Error loading showdowns</h2><div class="meta">' + esc(e) + '</div></div>';
  }
}
boot();
</script>
</body>
</html>`;
