// MovieTime Studio Cloud — Interactive Side-by-Side Workflow Showdown & Scoring Page (/showdown)
import { STUDIO_PLACES, cloudR2Url } from "./parity_data";

const SD_FONTS_HEAD = `<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />`;

const SD_CREST_SVG = `<svg width="24" height="24" viewBox="0 0 36 36" fill="none" aria-hidden="true"><rect x="1.5" y="1.5" width="33" height="33" rx="8.5" fill="#161513" stroke="#A17525" stroke-opacity="0.55" stroke-width="1.2"/><rect x="6" y="9" width="24" height="18" rx="2.5" stroke="#DFBC75" stroke-opacity="0.6" stroke-width="1.2"/><path d="M9.5 23.5V12.5L15 19.5L18 15.2L21 19.5L26.5 12.5V23.5" stroke="#F3EFE6" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18" cy="11.5" r="1.6" fill="#C84B31"/></svg>`;

function sdPlaceImg(id: string): string {
  const p = STUDIO_PLACES.find((x) => x.id === id) || STUDIO_PLACES[0];
  return cloudR2Url(p.r2Key);
}

export function renderShowdownStudioHtml(adminEmail = "karsten.haldan@gmail.com"): string {
  const safeEmail = adminEmail.replace(/[<>&"']/g, "");
  const atlasShowdownCards = [
    {
      id: "wipe",
      title: "Split-Wipe Curtain Compare",
      badge: "A / B WIPE",
      motion: "mt-anim-push",
      img: sdPlaceImg("nargothrond"),
      sub: "Drag a real-time curtain slider across identical frames to spot skin, sword, and smoke drift.",
      wipeOverlay: true,
    },
    {
      id: "dual",
      title: "Dual-GPU 60s Master Bake-Off",
      badge: "MAC VS RTX",
      motion: "mt-anim-orbit",
      img: sdPlaceImg("doriath"),
      sub: "Compare Mac M5 Max (MLX Q4) against Windows RTX 3090 (ComfyUI + CUDA) with shared foley.",
      wipeOverlay: false,
    },
    {
      id: "matrix",
      title: "FLUX Keyframe & Motion Lock",
      badge: "C++ V2V QA",
      motion: "mt-anim-ember",
      img: sdPlaceImg("angband"),
      sub: "Inspect every FLUX.1-dev master keyframe side-by-side against LTX, Wan 2.1, and MiniMax H3.",
      wipeOverlay: false,
    },
  ];
  const placesDataJson = JSON.stringify(
    STUDIO_PLACES.slice(0, 8).map((p) => ({
      id: p.id,
      name: p.name,
      era: p.era,
      img: cloudR2Url(p.r2Key),
      prompt: p.atmospherePrompt,
      lens: p.recommendedLens,
    }))
  );

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Workflow Showdown Lab — MovieTime Studio Cloud</title>
${SD_FONTS_HEAD}
<style>
  :root {
    color-scheme: light;
    --font-display: 'Fraunces', 'Iowan Old Style', Georgia, serif;
    --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    --font-mono: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Consolas, monospace;

    /* Default: Editorial Daylight (High Contrast) */
    --bg: #F5F3EE;
    --rail: #EBE7DE;
    --panel: #FFFFFF;
    --panel-soft: #F8F7F3;
    --panel-hover: #F0ECE3;
    --input-bg: #FFFFFF;
    --code-bg: #F1EEE7;
    --topbar-bg: rgba(245, 243, 238, 0.92);
    --border: #D8D2C6;
    --border-hi: #B8AE9E;
    --ink: #141311;
    --ink-soft: #3D3A34;
    --ink-muted: #5C574F;
    --accent: #C24127;
    --accent-hover: #A6331C;
    --accent-soft: rgba(194, 65, 39, 0.11);
    --gold: #8A5E10;
    --gold-soft: rgba(138, 94, 16, 0.12);
    --ember: #C24127;
    --ember-soft: rgba(194, 65, 39, 0.11);
    --ok: #15803D;
    --ok-bg: rgba(21, 128, 61, 0.12);
    --info: #1D4ED8;
    --err: #B91C1C;
    --err-bg: rgba(185, 28, 28, 0.10);
    --shadow-card: 0 2px 12px rgba(20, 19, 17, 0.05);
    --shadow-modal: 0 24px 64px rgba(20, 19, 17, 0.22);
  }
  html[data-theme="dark"] {
    color-scheme: dark;
    --bg: #0D1117;
    --rail: #121822;
    --panel: #18202C;
    --panel-soft: #1F2938;
    --panel-hover: #263244;
    --input-bg: #111722;
    --code-bg: #0B0F16;
    --topbar-bg: rgba(13, 17, 23, 0.92);
    --border: rgba(219, 230, 248, 0.16);
    --border-hi: rgba(242, 195, 107, 0.50);
    --ink: #F4F7FB;
    --ink-soft: #C6D0E0;
    --ink-muted: #93A2BA;
    --accent: #DC543A;
    --accent-hover: #EB664C;
    --accent-soft: rgba(220, 84, 58, 0.18);
    --gold: #F2C36B;
    --gold-soft: rgba(242, 195, 107, 0.16);
    --ember: #DC543A;
    --ember-soft: rgba(220, 84, 58, 0.18);
    --ok: #4ADE80;
    --ok-bg: rgba(74, 222, 128, 0.15);
    --info: #60A5FA;
    --err: #F87171;
    --err-bg: rgba(248, 113, 113, 0.16);
    --shadow-card: 0 12px 32px rgba(0, 0, 0, 0.30);
    --shadow-modal: 0 28px 72px rgba(0, 0, 0, 0.72);
  }
  html[data-theme="noir"] {
    color-scheme: dark;
    --bg: #12110F;
    --rail: #181613;
    --panel: #201D19;
    --panel-soft: #28241F;
    --panel-hover: #322D27;
    --input-bg: #161411;
    --code-bg: #110F0D;
    --topbar-bg: rgba(18, 17, 15, 0.92);
    --border: rgba(246, 238, 224, 0.15);
    --border-hi: rgba(232, 195, 118, 0.48);
    --ink: #F7F3EA;
    --ink-soft: #CFC7BA;
    --ink-muted: #A39A8C;
    --accent: #DC543A;
    --accent-hover: #EB664C;
    --accent-soft: rgba(220, 84, 58, 0.18);
    --gold: #E8C376;
    --gold-soft: rgba(232, 195, 118, 0.15);
    --ember: #DC543A;
    --ember-soft: rgba(220, 84, 58, 0.18);
    --ok: #4ADE80;
    --ok-bg: rgba(74, 222, 128, 0.15);
    --info: #60A5FA;
    --err: #F87171;
    --err-bg: rgba(248, 113, 113, 0.16);
    --shadow-card: 0 12px 32px rgba(0, 0, 0, 0.34);
    --shadow-modal: 0 28px 72px rgba(0, 0, 0, 0.75);
  }

  * { box-sizing:border-box; }
  .theme-switching, .theme-switching * { transition:none !important; }
  html, body { min-height:100%; height:auto; }
  body {
    font-family:var(--font-sans); font-size:14.5px; line-height:1.55;
    background:var(--bg); color:var(--ink); margin:0; min-height:100vh;
    display:flex; overflow-x:hidden;
    -webkit-font-smoothing:antialiased;
  }
  a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
    outline:2px solid var(--accent); outline-offset:2px;
  }

  /* Left Studio Navigation Rail (Exact 1:1 Match with Cloud Dashboard) */
  aside.cloud-rail {
    width:264px; flex-shrink:0;
    background:var(--rail); border-right:1px solid var(--border);
    display:flex; flex-direction:column; justify-content:space-between;
    position:sticky; top:0; height:100vh; overflow-y:auto; padding:16px 12px;
  }
  .rail-head { padding:2px 6px 12px; border-bottom:1px solid var(--border); margin-bottom:10px; }
  .brand { display:flex; align-items:center; gap:10px; }
  .brand h1 { font-family:var(--font-display); font-weight:600; font-size:18px; margin:0; color:var(--ink); letter-spacing:-0.015em; }
  .brand-sub { font-family:var(--font-mono); font-size:10px; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; color:var(--gold); margin-top:2px; }
  .rail-search-wrap { padding:0 2px 10px; }
  #railSearchInput {
    width:100%; padding:8px 11px; font-size:13px; border-radius:9px;
    background:var(--input-bg); border:1.5px solid var(--border); color:var(--ink);
  }
  .nav-group { margin-bottom:4px; }
  .nav-group-btn {
    width:100%; background:transparent; border:none; cursor:pointer;
    display:flex; align-items:center; justify-content:space-between;
    font-family:var(--font-mono); font-size:10.5px; font-weight:600;
    letter-spacing:0.08em; text-transform:uppercase; color:var(--ink-muted);
    padding:10px 8px 5px; border-radius:6px;
  }
  .nav-group-btn:hover { color:var(--ink); }
  .nav-group-btn .chev { transition:transform 0.15s ease; opacity:0.75; }
  .nav-group.collapsed .nav-group-btn .chev { transform:rotate(-90deg); }
  .nav-group.collapsed .nav-group-items { display:none; }
  .nav-group-items { display:flex; flex-direction:column; gap:2px; }
  nav#tabs { display:flex; flex-direction:column; gap:2px; }
  nav#tabs a.rail-link {
    position:relative; width:100%; text-align:left; text-decoration:none; font-family:var(--font-sans);
    border:1px solid transparent; background:transparent; color:var(--ink-soft);
    font-size:13.5px; font-weight:500; padding:8px 10px; border-radius:9px; cursor:pointer;
    display:flex; align-items:center; justify-content:space-between; gap:8px;
    transition:background 0.14s, color 0.14s, border-color 0.14s;
  }
  .rail-lbl { display:inline-flex; align-items:center; gap:9px; min-width:0; }
  .rail-lbl svg { width:15px; height:15px; flex-shrink:0; opacity:0.82; }
  nav#tabs a.rail-link:hover { color:var(--ink); background:var(--panel-hover); }
  nav#tabs a.rail-link.active {
    background:var(--panel); border-color:var(--border-hi); color:var(--ink); font-weight:600;
    box-shadow:0 1px 4px rgba(0,0,0,0.08);
  }
  nav#tabs a.rail-link.active::before {
    content:''; position:absolute; left:0; top:6px; bottom:6px; width:3px; border-radius:0 3px 3px 0; background:var(--accent);
  }
  nav#tabs a.rail-link.rail-hidden { display:none; }
  .rail-badge { font-family:var(--font-mono); font-size:10px; font-weight:600; padding:2px 7px; border-radius:999px; background:var(--accent-soft); color:var(--accent); white-space:nowrap; flex-shrink:0; }
  .rail-foot { border-top:1px solid var(--border); padding-top:12px; margin-top:12px; display:flex; flex-direction:column; gap:8px; }
  .rail-backdrop { display:none; position:fixed; inset:0; z-index:85; background:rgba(5,6,9,0.58); backdrop-filter:blur(3px); }
  .rail-backdrop.open { display:block; }
  .rail-collapse-btn {
    margin-left:auto; flex-shrink:0; width:28px; height:28px; padding:0;
    border-radius:7px; border:1px solid var(--border); background:var(--panel);
    color:var(--ink-soft); cursor:pointer; display:inline-flex; align-items:center; justify-content:center;
  }
  .rail-collapse-btn:hover { color:var(--ink); border-color:var(--border-hi); }
  body.rail-collapsed aside.cloud-rail { width:64px; padding:14px 8px; }
  body.rail-collapsed aside.cloud-rail .brand > div,
  body.rail-collapsed aside.cloud-rail .rail-search-wrap,
  body.rail-collapsed aside.cloud-rail .nav-group-btn,
  body.rail-collapsed aside.cloud-rail .rail-lbl > span,
  body.rail-collapsed aside.cloud-rail .rail-badge,
  body.rail-collapsed aside.cloud-rail .rail-foot .meta { display:none; }
  body.rail-collapsed aside.cloud-rail .rail-head { padding:2px 0 12px; display:flex; flex-direction:column; align-items:center; gap:8px; }
  body.rail-collapsed aside.cloud-rail .brand { justify-content:center; }
  body.rail-collapsed aside.cloud-rail .rail-collapse-btn { margin-left:0; transform:rotate(180deg); }
  body.rail-collapsed aside.cloud-rail nav#tabs a.rail-link { justify-content:center; padding:9px 6px; }
  body.rail-collapsed aside.cloud-rail .rail-foot .btn,
  body.rail-collapsed aside.cloud-rail .rail-foot a.btn { font-size:0; padding:8px 4px; }
  body.rail-collapsed aside.cloud-rail .rail-foot .row { flex-direction:column; }

  /* Right Stage Column & Top Command Bar */
  .cloud-shell { flex:1; min-width:0; display:flex; flex-direction:column; overflow-x:clip; }
  header.topbar {
    position:sticky; top:0; z-index:25; min-height:58px; height:auto; flex-shrink:0;
    background:var(--topbar-bg); backdrop-filter:blur(16px);
    border-bottom:1px solid var(--border); padding:8px 22px;
    display:flex; align-items:center; justify-content:space-between; gap:10px 14px; flex-wrap:wrap;
  }
  .head-left { display:flex; align-items:center; gap:10px; min-width:0; flex:1 1 220px; }
  .menu-btn { display:none; padding:6px 8px; }
  .crumb { display:flex; align-items:center; gap:8px; min-width:0; flex-wrap:wrap; }
  .crumb-root { font-size:12.5px; font-weight:500; color:var(--ink-muted); white-space:nowrap; }
  .crumb-sep { color:var(--border-hi); font-size:12px; }
  .crumb-cur { font-family:var(--font-display); font-size:18px; font-weight:600; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; letter-spacing:-0.015em; }
  .head-right { display:flex; align-items:center; gap:8px; flex-wrap:wrap; max-width:100%; }
  .theme-switch { display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:999px; border:1px solid var(--border); background:var(--panel-soft); }
  .theme-switch button { border:none; background:transparent; color:var(--ink-soft); cursor:pointer; padding:4px 10px; border-radius:999px; font-family:var(--font-sans); font-size:11.5px; font-weight:600; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; }
  .theme-switch button.active { background:var(--panel); color:var(--ink); box-shadow:0 1px 3px rgba(0,0,0,0.16); }
  html[data-theme="dark"] .theme-switch button.active, html[data-theme="noir"] .theme-switch button.active { background:var(--gold); color:#121110; }

  .main { max-width:1440px; width:100%; margin:0 auto; padding:22px 26px 56px; display:flex; flex-direction:column; gap:18px; overflow-x:clip; flex:1 0 auto; }
  .grid2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr)); gap:16px; }
  .grid3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr)); gap:12px; }
  .card {
    background:var(--panel); border:1px solid var(--border);
    border-radius:14px; padding:20px 22px; box-shadow:var(--shadow-card);
  }
  .sub-box { border:1px solid var(--border); border-radius:12px; padding:14px 16px; background:var(--panel-soft); }
  h2 { font-family:var(--font-display); font-size:20px; font-weight:500; letter-spacing:-0.015em; color:var(--ink); margin:0 0 12px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
  .meta { font-size:13.5px; line-height:1.5; color:var(--ink-soft); }
  .row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  .btn {
    padding:8px 14px; border-radius:9px; border:1px solid var(--border); font-family:var(--font-sans);
    font-size:13px; font-weight:600; cursor:pointer; background:var(--panel-soft); color:var(--ink);
    text-decoration:none; display:inline-flex; align-items:center; gap:6px; transition:background 0.14s, border-color 0.14s; white-space:nowrap;
  }
  .btn:hover { background:var(--panel-hover); border-color:var(--border-hi); }
  .btn.accent { background:var(--accent); color:#FFFFFF; border-color:transparent; font-weight:600; }
  .btn.accent:hover { background:var(--accent-hover); }
  .btn.ghost { background:var(--panel); color:var(--ink); border-color:var(--border); }
  .btn.ghost:hover { background:var(--panel-soft); border-color:var(--border-hi); }
  .btn.ok { background:#15803D; color:#FFFFFF; border-color:transparent; }
  .btn.sm { padding:6px 11px; font-size:12px; border-radius:8px; }
  input, select, textarea {
    width:100%; padding:9px 12px; border-radius:10px;
    border:1.5px solid var(--border); background:var(--input-bg); font-size:13.5px; color:var(--ink);
    font-family:var(--font-sans); transition:border-color 0.15s, box-shadow 0.15s;
  }
  input[type="range"] { width:auto; padding:0; border:none; background:transparent; }
  input:focus, select:focus, textarea:focus { border-color:var(--accent); outline:none; box-shadow:0 0 0 3px var(--accent-soft); }
  label.fld { display:block; font-family:var(--font-sans); font-size:12px; font-weight:600; color:var(--ink-soft); margin-bottom:5px; }
  code { background:var(--code-bg); border:1px solid var(--border); padding:2px 7px; border-radius:6px; font-size:12px; color:var(--gold); font-family:var(--font-mono); }

  .tag, .pill {
    display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:999px;
    font-size:10.5px; font-weight:600; text-transform:uppercase; font-family:var(--font-mono); letter-spacing:0.04em;
    background:var(--panel-soft); color:var(--ink-soft); border:1px solid var(--border);
  }
  .tag.ok, .pill.fast { background:var(--ok-bg); color:var(--ok); border-color:rgba(21,128,61,0.28); }
  .tag.run { background:var(--ember-soft); color:var(--accent); border-color:rgba(220,84,58,0.36); }
  .tag.gold, .pill.gold { background:var(--gold-soft); color:var(--gold); border-color:var(--border-hi); }
  .pill.audio { background:rgba(29,78,216,0.14); color:var(--info); border-color:transparent; }
  .dot { display:inline-block; width:8px; height:8px; border-radius:50%; background:var(--ink-muted); }
  .dot.on { background:var(--ok); box-shadow:0 0 8px rgba(74,222,128,0.65); }
  .dot.busy { background:#F59E0B; box-shadow:0 0 8px rgba(245,158,11,0.75); }

  /* Persistent Generation Queue Banner (1:1 Match with Cloud Studio) */
  .gen-q-banner {
    cursor:pointer; text-decoration:none; color:var(--ink); display:flex; flex-direction:column; gap:8px; padding:12px 16px;
    border-radius:13px; border:1.5px solid var(--border-hi);
    background:linear-gradient(135deg, var(--panel) 0%, var(--panel-soft) 100%);
    box-shadow:var(--shadow-card); transition:border-color 0.16s, transform 0.14s, background 0.16s;
  }
  .gen-q-banner.is-active {
    background:linear-gradient(135deg, var(--accent-soft) 0%, var(--panel) 55%, var(--gold-soft) 100%);
    border-color:var(--accent);
  }
  .gen-q-banner:hover { border-color:var(--accent); transform:translateY(-1px); }
  .gen-q-top { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
  .gen-q-left { display:flex; align-items:center; gap:9px; min-width:0; flex:1 1 280px; flex-wrap:wrap; }
  .gen-q-headline { font-size:13.5px; font-weight:700; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:560px; }
  .gen-q-right { display:flex; align-items:center; gap:9px; flex-wrap:wrap; }
  .gen-q-meta { font-family:var(--font-mono); font-size:11.5px; color:var(--ink-soft); font-variant-numeric:tabular-nums; }
  .gen-q-cta { font-size:12px; font-weight:600; padding:5px 11px; border-radius:999px; background:var(--accent); color:#FFFFFF; white-space:nowrap; }
  .gen-q-track-row { display:flex; align-items:center; gap:10px; }
  .gen-q-track { flex:1; height:7px; border-radius:999px; background:var(--border); overflow:hidden; min-width:80px; }
  .gen-q-fill { height:100%; border-radius:999px; background:linear-gradient(90deg, var(--accent), var(--gold), var(--ok)); transition:width 0.45s ease; }
  .gen-q-pct { font-family:var(--font-mono); font-size:11.5px; font-weight:700; color:var(--gold); min-width:38px; text-align:right; font-variant-numeric:tabular-nums; }

  /* Mode Pills & Visual Atlas Motion Cards */
  .mod-tabs { display:flex; flex-wrap:wrap; gap:8px; }
  .mod-pill {
    padding:7px 14px; border-radius:999px; border:1px solid var(--border); background:var(--panel-soft);
    color:var(--ink-soft); font-family:var(--font-sans); font-size:12.5px; font-weight:600; cursor:pointer;
    display:inline-flex; align-items:center; gap:6px; transition:background 0.14s, color 0.14s, border-color 0.14s;
  }
  .mod-pill:hover { border-color:var(--border-hi); color:var(--ink); }
  .mod-pill.active { background:var(--accent); color:#FFFFFF; border-color:transparent; }

  .atlas-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:12px; }
  .atlas-card {
    display:flex; flex-direction:column; text-align:left; border-radius:12px; border:1px solid var(--border);
    background:var(--panel-soft); overflow:hidden; color:var(--ink);
  }
  .mt-visual-frame { position:relative; overflow:hidden; background:#0b0d12; aspect-ratio:16/9; isolation:isolate; }
  .mt-visual-frame img { display:block; width:100%; height:100%; object-fit:cover; will-change:transform; }
  .mt-visual-vignette { position:absolute; inset:0; pointer-events:none; background:linear-gradient(180deg, rgba(8,10,14,0.28) 0%, rgba(8,10,14,0.08) 45%, rgba(8,10,14,0.82) 100%); }
  .mt-hud-pill { position:relative; z-index:2; background:rgba(10,12,17,0.82); color:#f8fafc; border:1px solid rgba(255,255,255,0.22); border-radius:999px; padding:2px 8px; font-family:var(--font-mono); font-size:9.5px; font-weight:700; letter-spacing:0.05em; }
  @keyframes mt-kf-push { 0%,100% { transform:scale(1); } 50% { transform:scale(1.09) translate3d(0,-1%,0); } }
  @keyframes mt-kf-orbit { 0%,100% { transform:scale(1.08) translate3d(-1.5%,1%,0); } 50% { transform:scale(1.11) translate3d(1.5%,-1%,0); } }
  @keyframes mt-kf-ember { 0%,100% { transform:scale(1.04); filter:saturate(1); } 50% { transform:scale(1.1) translate3d(0,-1%,0); filter:saturate(1.18); } }
  @keyframes mt-kf-wipe { 0%,100% { left:28%; } 50% { left:72%; } }
  .mt-anim-push img { animation:mt-kf-push 13s ease-in-out infinite; }
  .mt-anim-orbit img { animation:mt-kf-orbit 12s ease-in-out infinite; }
  .mt-anim-ember img { animation:mt-kf-ember 10s ease-in-out infinite; }
  .mt-ab-wipe { position:absolute; top:0; bottom:0; width:2px; background:rgba(255,255,255,0.92); box-shadow:0 0 10px rgba(0,0,0,0.75); pointer-events:none; animation:mt-kf-wipe 5.5s ease-in-out infinite; }

  .place-strip { display:grid; grid-template-columns:repeat(auto-fill, minmax(126px, 1fr)); gap:8px; }
  .place-chip { position:relative; border-radius:10px; border:1.5px solid var(--border); overflow:hidden; cursor:pointer; background:#0b0d12; padding:0; text-align:left; aspect-ratio:16/9; }
  .place-chip img { width:100%; height:100%; object-fit:cover; display:block; }
  .place-chip.active { border-color:var(--accent); box-shadow:0 0 0 2px var(--accent-soft); }

  /* Showdown Comparison Deck */
  .reel-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(340px,100%), 1fr)); gap:16px; }
  .reel-card { background:var(--panel-soft); border:1px solid var(--border); border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:9px; }
  .reel-card.winner { border-color:var(--gold); box-shadow:0 0 0 1px rgba(242,195,107,0.45); }
  .reel-card video { width:100%; aspect-ratio:16/9; border-radius:8px; background:#000; object-fit:cover; display:block; }
  .wipe-stage { position:relative; width:100%; aspect-ratio:16/9; border-radius:12px; overflow:hidden; background:#000; border:1px solid var(--border); }
  .wipe-stage video { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  .wipe-divider { position:absolute; top:0; bottom:0; width:2px; background:#FFFFFF; box-shadow:0 0 12px rgba(0,0,0,0.8); pointer-events:none; z-index:4; }
  .wipe-badge-l, .wipe-badge-r { position:absolute; top:10px; z-index:5; background:rgba(10,12,17,0.84); color:#FFFFFF; border:1px solid rgba(255,255,255,0.22); border-radius:999px; padding:3px 10px; font-family:var(--font-mono); font-size:10.5px; font-weight:600; pointer-events:none; }
  .wipe-badge-l { left:12px; }
  .wipe-badge-r { right:12px; }
  .shot-row { background:var(--panel); border:1px solid var(--border); border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:12px; }
  .shot-grid { display:grid; grid-template-columns:260px repeat(auto-fit, minmax(220px, 1fr)); gap:14px; align-items:start; }
  .col-box { background:var(--panel-soft); border:1px solid var(--border); border-radius:11px; padding:11px; display:flex; flex-direction:column; gap:8px; }
  .col-box img, .col-box video { width:100%; aspect-ratio:16/9; border-radius:8px; background:#000; object-fit:cover; display:block; cursor:pointer; }
  .score-row { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:12.5px; }
  .score-row input[type="range"] { flex:1; accent-color:var(--accent); }
  .score-val { font-family:var(--font-mono); font-weight:600; color:var(--gold); min-width:42px; text-align:right; }
  .score-board { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(300px,100%), 1fr)); gap:16px; }
  .big-score { font-family:var(--font-display); font-size:28px; font-weight:600; color:var(--gold); font-variant-numeric:tabular-nums; }
  .toast { position:fixed; bottom:20px; right:20px; z-index:110; padding:12px 16px; border-radius:10px; background:var(--panel); color:var(--ink); border:1px solid var(--gold); font-size:13px; font-weight:600; display:none; box-shadow:var(--shadow-modal); }
  .cloud-modal-bg { display:none; position:fixed; inset:0; z-index:98; background:rgba(5,6,9,0.75); backdrop-filter:blur(8px); align-items:center; justify-content:center; padding:24px; }
  .cloud-modal-panel { width:100%; max-width:920px; max-height:90vh; overflow-y:auto; background:var(--panel); color:var(--ink); border:1px solid var(--border-hi); border-radius:18px; padding:22px 24px; box-shadow:var(--shadow-modal); }

  @media (min-width: 640px) { .menu-btn { display:none !important; } }
  @media (max-width: 1080px) {
    aside.cloud-rail { width:218px; padding:12px 10px; }
    header.topbar { padding:8px 16px; gap:8px; }
    .main { padding:18px 16px 48px; }
    .shot-grid { grid-template-columns:repeat(2, 1fr); }
  }
  @media (max-width: 639px) {
    aside.cloud-rail { position:fixed; left:0; top:0; bottom:0; z-index:90; width:264px; transform:translateX(-102%); transition:transform 0.2s ease; }
    aside.cloud-rail.open { transform:translateX(0); box-shadow:18px 0 48px rgba(0,0,0,0.45); }
    .menu-btn { display:inline-flex; }
    .shot-grid { grid-template-columns:1fr; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration:0.01ms !important; transition-duration:0.01ms !important; }
  }
</style>
<script>(function(){try{var t=localStorage.getItem('mt_theme')||'light';if(t!=='dark'&&t!=='light'&&t!=='noir')t='light';document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();</script>
</head>
<body>
<div id="cloudRailBackdrop" class="rail-backdrop" onclick="document.getElementById('cloudRail').classList.remove('open');this.classList.remove('open')"></div>
<aside class="cloud-rail" id="cloudRail" aria-label="Studio Sidebar Menu">
  <div>
    <div class="rail-head">
      <div class="brand">
        ${SD_CREST_SVG}
        <div>
          <h1>MovieTime Studio</h1>
          <div class="brand-sub">Cloud Edge · R2 Vault</div>
        </div>
        <button type="button" id="railCollapseBtn" class="rail-collapse-btn" onclick="toggleSdRailCollapse()" aria-label="Collapse or expand sidebar menu" title="Collapse / expand sidebar">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
      </div>
    </div>

    <div class="rail-search-wrap">
      <input id="railSearchInput" type="search" aria-label="Filter Studio tools" placeholder="Filter tools... (/)" oninput="filterSdRailNav()" onkeydown="if(event.key==='Enter'){const a=document.querySelector('#tabs a.rail-link:not(.rail-hidden)');if(a){location.href=a.href;}}" />
    </div>

    <nav id="tabs" aria-label="Cloud Studio Stages">
      <div class="nav-group">
        <button type="button" class="nav-group-btn" onclick="this.parentElement.classList.toggle('collapsed')"><span>Story &amp; Pre-Prod</span><svg class="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="nav-group-items">
          <a href="/?tab=overview" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>Overview &amp; Launchpad</span></span></a>
          <a href="/?tab=manuscript" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg><span>Manuscript &amp; Bible</span></span></a>
          <a href="/?tab=cast" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><span>Cast &amp; Characters</span></span></a>
          <a href="/?tab=storyboard" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 10h20M10 4v16"/></svg><span>Storyboard &amp; QA</span></span></a>
        </div>
      </div>

      <div class="nav-group">
        <button type="button" class="nav-group-btn" onclick="this.parentElement.classList.toggle('collapsed')"><span>Direct &amp; Edit</span><svg class="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="nav-group-items">
          <a href="/?tab=help_coach" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2a4 4 0 0 0-4 4v2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2V6a4 4 0 0 0-4-4z"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/></svg><span>Help Coach &amp; MCP</span></span><span class="rail-badge">AI</span></a>
          <a href="/?tab=timeline" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h18M3 12h18M3 17h18"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="17" r="2" fill="currentColor"/></svg><span>Video Editor</span></span></a>
          <a href="/?tab=cinema_studio" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3z"/></svg><span>Cinema Studio</span></span><span class="rail-badge">31</span></a>
          <a href="/?tab=trends" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg><span>Viral Trends</span></span><span class="rail-badge">18</span></a>
          <a href="/?tab=explainers" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="5 3 19 12 5 21 5 3"/></svg><span>Explainers &amp; Shorts</span></span></a>
          <a href="/?tab=queue" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg><span>Generations &amp; Queue</span></span><span class="rail-badge" id="sdRailQueueBadge">Live</span></a>
        </div>
      </div>

      <div class="nav-group">
        <button type="button" class="nav-group-btn" onclick="this.parentElement.classList.toggle('collapsed')"><span>Compare &amp; Launch</span><svg class="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="nav-group-items">
          <a href="/?tab=showdown_embed" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/></svg><span>Showdown Lab</span></span><span class="rail-badge">A/B</span></a>
          <a href="/showdown" class="rail-link active" aria-current="page"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg><span>Full Showdown View</span></span><span class="rail-badge">2.39:1</span></a>
          <a href="/?tab=lab" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3h6M10 3v5l-4.5 9A2 2 0 0 0 7.3 20h9.4a2 2 0 0 0 1.8-3L14 8V3"/></svg><span>Workflow Lab &amp; Council</span></span></a>
          <a href="/?tab=media" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/></svg><span>R2 Vault</span></span></a>
          <a href="/?tab=syndication" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>Growth, Social &amp; Ads</span></span></a>
        </div>
      </div>

      <div class="nav-group">
        <button type="button" class="nav-group-btn" onclick="this.parentElement.classList.toggle('collapsed')"><span>Backend Workflows</span><svg class="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="nav-group-items">
          <a href="/?tab=motion_guide" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg><span>C++ 3D Motion</span></span></a>
          <a href="/?tab=comfyui" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M8.6 7.5 15.4 16.5M9 6h6"/></svg><span>ComfyUI Pro</span></span></a>
          <a href="/?tab=lora_manager" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg><span>Models &amp; LoRAs</span></span></a>
          <a href="/?tab=wizard" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12h16M4 6h10M10 18h10"/></svg><span>API Hub &amp; Mix</span></span></a>
          <a href="/?tab=fleet" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/></svg><span>GPU Fleet</span></span></a>
        </div>
      </div>

      <div class="nav-group">
        <button type="button" class="nav-group-btn" onclick="this.parentElement.classList.toggle('collapsed')"><span>System</span><svg class="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="nav-group-items">
          <a href="/?tab=ai" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>AI Director Chat</span></span></a>
          <a href="/?tab=admin" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.78 1 1.41 1H21a2 2 0 0 1 0 4h-.09c-.64 0-1.15.4-1.51 1z"/></svg><span>Admin</span></span></a>
          <a href="/?tab=debug" class="rail-link"><span class="rail-lbl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m8 2 1.88 1.88M14.12 3.88 16 2M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/></svg><span>Debug Hub</span></span></a>
        </div>
      </div>
    </nav>
  </div>

  <div class="rail-foot">
    <a href="/?tab=ai" class="btn accent sm" style="width:100%;justify-content:center">AI Director &amp; Vision Copilot</a>
    <div class="meta" style="padding:0 4px;font-family:var(--font-mono);font-size:11px;overflow:hidden;text-overflow:ellipsis">${safeEmail}</div>
    <div class="row" style="gap:6px">
      <button type="button" class="btn ghost sm" style="flex:1;justify-content:center" onclick="boot()">Sync</button>
      <button type="button" class="btn ghost sm" style="flex:1;justify-content:center" onclick="sdLogout()">Sign Out</button>
    </div>
  </div>
</aside>

<div class="cloud-shell">
<header class="topbar">
  <div class="head-left">
    <button type="button" class="btn ghost sm menu-btn" aria-label="Open Studio sidebar menu" onclick="document.getElementById('cloudRail').classList.add('open');document.getElementById('cloudRailBackdrop')?.classList.add('open')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
      <span>Menu</span>
    </button>
    <div class="crumb">
      <span class="crumb-root">Compare &amp; Launch</span>
      <span class="crumb-sep">›</span>
      <span class="crumb-cur">Side-by-Side Showdown Lab</span>
      <span class="tag gold" id="runStatusBadge">Loading runs...</span>
    </div>
  </div>

  <div class="head-right">
    <a href="/?tab=fleet" class="btn ghost sm" id="sdFleetPill" title="Inspect Online GPU Workers"><span class="dot" id="sdFleetDot"></span><span id="sdFleetTxt">Fleet</span></a>
    <button type="button" class="btn accent sm" onclick="toggleNewShowdownDrawer()">+ New Showdown</button>
    <a href="/?tab=cinema_studio" class="btn ghost sm">Wizard / Cinema ↗</a>
    <div class="theme-switch" role="group" aria-label="Theme Switcher">
      <button type="button" id="sdLightBtn" onclick="setTheme('light')" aria-pressed="true">Light</button>
      <button type="button" id="sdDarkBtn" onclick="setTheme('dark')" aria-pressed="false">Midnight</button>
      <button type="button" id="sdNoirBtn" onclick="setTheme('noir')" aria-pressed="false">Noir</button>
    </div>
  </div>
</header>

<div class="main">
  <a class="gen-q-banner" id="sdGenBanner" href="/?tab=queue" title="Open All Generating &amp; Generated Assets">
    <div class="gen-q-top">
      <div class="gen-q-left">
        <span class="dot" id="sdGenDot"></span>
        <span class="tag gold" id="sdGenTag">GENERATION QUEUE</span>
        <span class="gen-q-headline" id="sdGenHeadline">Checking active GPU &amp; Cloud generations...</span>
      </div>
      <div class="gen-q-right">
        <span class="gen-q-meta" id="sdGenMeta">—</span>
        <span class="gen-q-cta">View Generating &amp; Generated →</span>
      </div>
    </div>
    <div class="gen-q-track-row">
      <div class="gen-q-track"><div class="gen-q-fill" id="sdGenFill" style="width:0%"></div></div>
      <span class="gen-q-pct" id="sdGenPct">0%</span>
    </div>
  </a>

  <!-- Hero Controls & Animated Showdown Visual Atlas -->
  <div class="card">
    <div class="row" style="justify-content:space-between;align-items:flex-start;margin-bottom:12px">
      <div>
        <span class="tag gold">DUAL-GPU A/B DECK · WIPE CURTAIN · DIRECTOR SCORECARD</span>
        <h2 style="margin:6px 0 4px">Side-by-Side Model &amp; Workflow Showdown</h2>
        <div class="meta">Compare Mac M5 Max (MLX Q4), Windows RTX 3090 (CUDA / ComfyUI), C++ 3D Motion Guides, and Cloud APIs side-by-side in 2.39:1 / 16:9, scrub synchronized timelines, and crown winners into reusable Studio Workflows.</div>
      </div>
      <div class="row">
        <select id="runSelect" aria-label="Select Showdown Run" onchange="selectRun(this.value)" style="width:auto;min-width:260px"></select>
        <button type="button" class="btn ghost sm" onclick="boot()">↻ Refresh</button>
      </div>
    </div>

    <div class="atlas-grid" style="margin-bottom:14px">
      ${atlasShowdownCards
        .map(
          (c) => `<div class="atlas-card">
            <div class="mt-visual-frame ${c.motion}">
              <img src="${c.img}" loading="lazy" alt="" />
              <div class="mt-visual-vignette"></div>
              ${c.wipeOverlay ? '<div class="mt-ab-wipe"></div>' : ""}
              <div style="position:absolute;top:8px;left:8px;z-index:2"><span class="mt-hud-pill">${c.badge}</span></div>
            </div>
            <div style="padding:10px 12px">
              <strong style="display:block;font-size:13px;color:var(--ink)">${c.title}</strong>
              <span class="meta" style="font-size:11.5px;display:block;margin-top:2px">${c.sub}</span>
            </div>
          </div>`
        )
        .join("")}
    </div>

    <div class="row" style="justify-content:space-between;border-top:1px solid var(--border);padding-top:12px">
      <div class="mod-tabs" role="group" aria-label="Showdown Comparison Layout">
        <button type="button" class="mod-pill active" data-sdlayout="2up" onclick="setSdLayout('2up')">2-Up A/B</button>
        <button type="button" class="mod-pill" data-sdlayout="wipe" onclick="setSdLayout('wipe')">Split Wipe Slider</button>
        <button type="button" class="mod-pill" data-sdlayout="grid" onclick="setSdLayout('grid')">All Variants Grid</button>
        <button type="button" class="mod-pill" data-sdlayout="focus" onclick="setSdLayout('focus')">2.39:1 Cinema Focus</button>
      </div>
      <div class="row" style="gap:6px">
        <span class="meta" style="font-size:11.5px">Speed:</span>
        <button type="button" class="btn ghost sm" data-sdspeed="0.5" onclick="setSdSpeed(0.5)">0.5×</button>
        <button type="button" class="btn accent sm" data-sdspeed="1" onclick="setSdSpeed(1)">1×</button>
        <button type="button" class="btn ghost sm" data-sdspeed="1.5" onclick="setSdSpeed(1.5)">1.5×</button>
        <button type="button" class="btn ghost sm" onclick="stepAbFrame(-1)" title="Step back 1 frame">-1f</button>
        <button type="button" class="btn ghost sm" onclick="stepAbFrame(1)" title="Step forward 1 frame">+1f</button>
        <button type="button" class="btn accent sm" onclick="playAllReels()">▶ Play Synced</button>
        <button type="button" class="btn ghost sm" onclick="pauseAllVideos()">⏸ Pause</button>
      </div>
    </div>
  </div>

  <!-- Collapsible + New Showdown Builder with Codex / DeepSeek Prompt Architect -->
  <div class="card" id="newShowdownDrawer" style="display:none">
    <h2>
      <span>Create New Dual-GPU / Multi-Engine Showdown</span>
      <button type="button" class="btn ghost sm" onclick="toggleNewShowdownDrawer(false)">Close ✕</button>
    </h2>
    <div style="margin-bottom:12px">
      <label class="fld">Visual Setting / Location Reference (Click to Auto-Style Prompt)</label>
      <div class="place-strip" id="nsPlaceStrip"></div>
    </div>
    <div class="grid2" style="margin-bottom:10px">
      <div>
        <label class="fld" for="nsTitle">Showdown Title</label>
        <input id="nsTitle" placeholder="e.g. Gate of Nargothrond — LTX vs Wan 2.1 vs MiniMax H3" />
      </div>
      <div>
        <label class="fld" for="nsImgModel">Shared Master Keyframe Model</label>
        <select id="nsImgModel">
          <option value="black-forest-labs/FLUX.1-dev">FLUX.1-dev (Feature Master)</option>
          <option value="Tongyi-MAI/Z-Image-Turbo">Z-Image-Turbo (Fast Keyframe)</option>
          <option value="black-forest-labs/FLUX.1-schnell">FLUX.1-schnell (Photoreal Fast)</option>
        </select>
      </div>
    </div>
    <div style="margin-bottom:10px">
      <div class="row" style="justify-content:space-between;margin-bottom:5px">
        <label class="fld" for="nsPrompt" style="margin:0">Shared Test Scene Prompt &amp; Concept</label>
        <div class="row" style="gap:6px">
          <select id="nsLlmEngine" aria-label="Showdown Prompt Engine" style="width:auto;padding:4px 8px;font-size:11.5px">
            <option value="codex">Codex</option>
            <option value="deepseek">DeepSeek V3</option>
            <option value="deepseek_r1">DeepSeek R1</option>
          </select>
          <button type="button" class="btn ghost sm" onclick="generateShowdownPrompt()">✨ Generate Showdown Prompt</button>
        </div>
      </div>
      <textarea id="nsPrompt" rows="3" placeholder="65mm anamorphic tracking shot across the burning stone bridge of Nargothrond..."></textarea>
    </div>
    <div class="row" style="justify-content:space-between;margin-top:8px">
      <div class="row" style="gap:12px">
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" id="nsEngMac" checked style="width:auto" /> Mac M5 Max (LTX-2.3 MLX)</label>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" id="nsEngRtxLtx" checked style="width:auto" /> RTX 3090 (LTX Distilled)</label>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" id="nsEngRtxWan" style="width:auto" /> RTX 3090 (Wan 2.1 I2V)</label>
      </div>
      <button type="button" class="btn accent" id="nsCreateBtn" onclick="createNewShowdownRun()">Create Showdown &amp; Queue Renders</button>
    </div>
  </div>

  <div id="appRoot" style="display:flex;flex-direction:column;gap:18px">
    <div class="card">
      <h2><span>Loading Showdown Runs...</span></h2>
      <div class="meta">Fetching master keyframes and multi-engine video reels from Cloud Studio R2...</div>
    </div>
  </div>

  <div class="toast" id="toast"></div>
  <div class="cloud-modal-bg" id="sdMediaModal" onclick="if(event.target===this)closeSdMediaModal()">
    <div class="cloud-modal-panel">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <div>
          <span class="tag gold">SHOWDOWN INSPECTOR</span>
          <h2 id="sdModalTitle" style="margin:6px 0 0;font-size:18px">Preview</h2>
        </div>
        <div class="row">
          <a id="sdModalOpen" href="#" target="_blank" class="btn ghost sm">Open Full Tab ↗</a>
          <button type="button" class="btn ghost sm" onclick="closeSdMediaModal()">Close ✕</button>
        </div>
      </div>
      <div id="sdModalBody" style="display:flex;justify-content:center;align-items:center;background:#090B10;border-radius:12px;overflow:hidden;border:1px solid var(--border)"></div>
    </div>
  </div>
</div>
</div>

<script>
const SD_PLACES = ${placesDataJson};
let ALL_RUNS = [];
let CUR_RUN = null;
let SCORES = {};
let SD_LAYOUT = '2up';
let SD_SPEED = 1;
let SD_WIPE_PCT = 50;
let SD_FOCUS_IDX = 0;
let SD_SELECTED_PLACE = SD_PLACES[1]?.id || SD_PLACES[0]?.id || 'nargothrond';

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__t);
  window.__t = setTimeout(() => { el.style.display = 'none'; }, 3400);
}
function setTheme(mode) {
  const next = (mode === 'dark' || mode === 'noir') ? mode : 'light';
  document.documentElement.classList.add('theme-switching');
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('mt_theme', next); } catch {}
  requestAnimationFrame(() => document.documentElement.classList.remove('theme-switching'));
  const l = document.getElementById('sdLightBtn');
  const d = document.getElementById('sdDarkBtn');
  const n = document.getElementById('sdNoirBtn');
  if (l) { l.className = next === 'light' ? 'active' : ''; l.setAttribute('aria-pressed', String(next === 'light')); }
  if (d) { d.className = next === 'dark' ? 'active' : ''; d.setAttribute('aria-pressed', String(next === 'dark')); }
  if (n) { n.className = next === 'noir' ? 'active' : ''; n.setAttribute('aria-pressed', String(next === 'noir')); }
}
setTheme(document.documentElement.getAttribute('data-theme') || 'light');

function toggleSdRailCollapse() {
  const collapsed = document.body.classList.toggle('rail-collapsed');
  try { localStorage.setItem('mt_rail_collapsed', collapsed ? '1' : '0'); } catch {}
}
function filterSdRailNav() {
  const q = (document.getElementById('railSearchInput')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#tabs a.rail-link').forEach(el => {
    const txt = (el.textContent || '').toLowerCase();
    el.classList.toggle('rail-hidden', Boolean(q) && !txt.includes(q));
  });
}
async function sdLogout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
  location.href = '/login';
}

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')) {
    const rs = document.getElementById('railSearchInput');
    if (rs) { e.preventDefault(); rs.focus(); }
  }
  if (e.key === 'Escape') closeSdMediaModal();
});

function mediaUrl(r2KeyOrUrl) {
  if (!r2KeyOrUrl) return '';
  const s = String(r2KeyOrUrl).trim();
  if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/')) return s;
  return '/api/r2/object/' + encodeURI(s.replace(/^\\/+/, ''));
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function openZoom(src, title) { openSdMediaModal(src, title || 'FLUX Master Keyframe', false); }
function openSdMediaModal(url, title, isVideo) {
  const m = document.getElementById('sdMediaModal');
  const body = document.getElementById('sdModalBody');
  const t = document.getElementById('sdModalTitle');
  const lnk = document.getElementById('sdModalOpen');
  if (!m || !body) return;
  if (t) t.textContent = title || 'Preview';
  if (lnk) lnk.href = url || '#';
  body.innerHTML = isVideo
    ? '<video controls autoplay playsinline style="max-width:100%;max-height:76vh;width:100%;background:#000" src="' + esc(url) + '"></video>'
    : '<img src="' + esc(url) + '" alt="" style="max-width:100%;max-height:76vh;object-fit:contain;display:block" />';
  m.style.display = 'flex';
}
function closeSdMediaModal() {
  const m = document.getElementById('sdMediaModal');
  const body = document.getElementById('sdModalBody');
  if (body) body.innerHTML = '';
  if (m) m.style.display = 'none';
}

function setSdLayout(mode) {
  SD_LAYOUT = mode || '2up';
  document.querySelectorAll('[data-sdlayout]').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-sdlayout') === SD_LAYOUT);
  });
  renderRun();
}
function setSdSpeed(spd) {
  SD_SPEED = Number(spd || 1);
  document.querySelectorAll('[data-sdspeed]').forEach(b => {
    const on = Number(b.getAttribute('data-sdspeed')) === SD_SPEED;
    b.className = 'btn sm ' + (on ? 'accent' : 'ghost');
  });
  document.querySelectorAll('video').forEach(v => { v.playbackRate = SD_SPEED; });
}
function playAllReels() {
  const vids = Array.from(document.querySelectorAll('#sdComparisonStage video, video.full-reel-vid'));
  vids.forEach((v, i) => {
    v.playbackRate = SD_SPEED;
    v.currentTime = 0;
    v.muted = (i !== 0);
    v.play().catch(()=>{});
  });
  toast('Playing synced showdown streams at ' + SD_SPEED + '× speed!');
}
function playShotSynced(shotId) {
  const vids = Array.from(document.querySelectorAll('video[data-shot-id="' + shotId + '"]'));
  vids.forEach((v, i) => { v.playbackRate = SD_SPEED; v.currentTime = 0; v.muted = (i !== vids.length - 1); v.play().catch(()=>{}); });
}
function pauseAllVideos() {
  document.querySelectorAll('video').forEach(v => v.pause());
}
function stepAbFrame(dir) {
  document.querySelectorAll('#sdComparisonStage video').forEach(v => {
    v.pause();
    if (isFinite(v.currentTime)) v.currentTime = Math.max(0, v.currentTime + (dir * (1 / 24)));
  });
}
function scrubAb(sec) {
  const t = Number(sec || 0);
  document.querySelectorAll('#sdComparisonStage video').forEach(v => {
    if (isFinite(v.duration)) v.currentTime = Math.min(v.duration, t);
  });
  const lbl = document.getElementById('sdScrubTimeLbl');
  if (lbl) lbl.textContent = t.toFixed(1) + 's';
}
function updateWipeSplit(pct) {
  SD_WIPE_PCT = Math.max(2, Math.min(98, Number(pct || 50)));
  const topVid = document.getElementById('wipeVidB');
  const div = document.getElementById('wipeDivider');
  const read = document.getElementById('wipeReadout');
  if (topVid) topVid.style.clipPath = 'inset(0 0 0 ' + SD_WIPE_PCT + '%)';
  if (div) div.style.left = SD_WIPE_PCT + '%';
  if (read) read.textContent = Math.round(SD_WIPE_PCT) + '% / ' + Math.round(100 - SD_WIPE_PCT) + '%';
}

function collectVariants(run) {
  if (!run) return [];
  if (Array.isArray(run.engines?.variants) && run.engines.variants.length) return run.engines.variants;
  if (Array.isArray(run.keyframes?.variants) && run.keyframes.variants.length) return run.keyframes.variants;
  return Object.entries(run.engines || {}).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v)).map(([k, v]) => ({
    id: k,
    label: v.label || k,
    engine: v.model || k,
    workflow: v.workflow || v.model || '',
    controlMode: v.hasNativeAudio ? 'Native Audio' : '',
    outputUrl: v.outputUrl || '',
    notes: v.notes || '',
  }));
}

function swapAbSide(side, idx) {
  const vars = collectVariants(CUR_RUN);
  const v = vars[Number(idx)];
  if (!v) return;
  const src = mediaUrl(v.outputUrl || v.url || v.videoPath || '');
  if (SD_LAYOUT === 'wipe') {
    const vid = document.getElementById(side === 'a' ? 'wipeVidA' : 'wipeVidB');
    const lbl = document.getElementById(side === 'a' ? 'wipeLblA' : 'wipeLblB');
    if (vid && src) { vid.src = src; vid.playbackRate = SD_SPEED; }
    if (lbl) lbl.textContent = (side === 'a' ? 'Left: ' : 'Right: ') + v.label;
    return;
  }
  const vid = document.getElementById(side === 'a' ? 'abVidA' : 'abVidB');
  const meta = document.getElementById(side === 'a' ? 'abMetaA' : 'abMetaB');
  if (vid && src) { vid.src = src; vid.playbackRate = SD_SPEED; }
  if (meta) meta.innerHTML = '<code>' + esc(v.engine || v.model || v.id) + '</code>' + (v.notes ? ' · ' + esc(v.notes) : '');
}
function setAbAudio(mode) {
  const a = document.getElementById(SD_LAYOUT === 'wipe' ? 'wipeVidA' : 'abVidA');
  const b = document.getElementById(SD_LAYOUT === 'wipe' ? 'wipeVidB' : 'abVidB');
  if (a) a.muted = mode !== 'a';
  if (b) b.muted = mode !== 'b';
}
function setFocusVariant(idx) {
  SD_FOCUS_IDX = Number(idx || 0);
  renderRun();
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

function toggleNewShowdownDrawer(force) {
  const dr = document.getElementById('newShowdownDrawer');
  if (!dr) return;
  const open = typeof force === 'boolean' ? force : (dr.style.display === 'none');
  dr.style.display = open ? 'block' : 'none';
  if (open) renderNsPlaces();
}
function renderNsPlaces() {
  const box = document.getElementById('nsPlaceStrip');
  if (!box) return;
  box.innerHTML = SD_PLACES.map(p =>
    '<button type="button" class="place-chip ' + (SD_SELECTED_PLACE === p.id ? 'active' : '') + '" onclick="pickNsPlace(\\'' + p.id + '\\')" title="' + esc(p.name) + '">' +
      '<img src="' + esc(p.img) + '" loading="lazy" alt="" />' +
      '<div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 35%,rgba(8,10,14,0.88) 100%);display:flex;align-items:flex-end;padding:6px 8px">' +
        '<span style="color:#FFF;font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(p.name.split('—')[0].trim()) + '</span>' +
      '</div>' +
    '</button>'
  ).join('');
}
function pickNsPlace(id) {
  SD_SELECTED_PLACE = id;
  renderNsPlaces();
  const p = SD_PLACES.find(x => x.id === id);
  const pr = document.getElementById('nsPrompt');
  const tl = document.getElementById('nsTitle');
  if (p && pr && !pr.value.trim()) pr.value = p.prompt + ' Shot on ' + p.recommendedLens + '.';
  if (p && tl && !tl.value.trim()) tl.value = p.name.split('—')[0].trim() + ' — Multi-Engine Showdown';
}
async function generateShowdownPrompt() {
  const backend = document.getElementById('nsLlmEngine')?.value || 'codex';
  const place = SD_PLACES.find(x => x.id === SD_SELECTED_PLACE) || SD_PLACES[0];
  const pr = document.getElementById('nsPrompt');
  const tl = document.getElementById('nsTitle');
  const idea = (pr?.value || '').trim() || (tl?.value || '').trim() || (place?.prompt || 'Epic mythic showdown scene');
  toast('Generating showdown prompt via ' + backend + '...');
  try {
    const r = await fetch('/api/prompt-enhancer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idea,
        backend,
        mode: 'sfw',
        placeContext: place,
        targetArchitecture: 'LTX-2.3 / Wan 2.1 / MiniMax H3 Showdown',
      }),
    });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || 'Prompt generation failed');
    if (pr && d.positivePrompt) pr.value = d.positivePrompt;
    if (tl && !tl.value.trim() && d.sceneTitle) tl.value = d.sceneTitle + ' Showdown';
    toast('Prompt ready via ' + (d.backendUsed || backend) + '!');
  } catch (e) {
    toast(String(e.message || e));
  }
}
async function createNewShowdownRun() {
  const title = (document.getElementById('nsTitle')?.value || '').trim() || 'Custom Multi-Engine Showdown';
  const prompt = (document.getElementById('nsPrompt')?.value || '').trim() || '65mm anamorphic cinema showdown shot across ancient stone arches at dusk.';
  const imageModel = document.getElementById('nsImgModel')?.value || 'black-forest-labs/FLUX.1-dev';
  const runId = 'showdown_' + Date.now();
  const engines = {};
  const variants = [];
  if (document.getElementById('nsEngMac')?.checked) {
    engines.mac_mlx = { label: 'Mac M5 Max (LTX-2.3 MLX Q4)', model: 'dgrauet/ltx-2.3-mlx-q4', totalWallSec: 0, outputUrl: '', shots: [] };
    variants.push({ id: 'mac_mlx', label: 'Mac M5 Max · LTX-2.3 MLX Q4', engine: 'Apple MLX', model: 'dgrauet/ltx-2.3-mlx-q4', outputUrl: '', notes: 'Queued for Apple Silicon MLX' });
    await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobType: 't2v', targetBackend: 'apple_mlx_mps', priority: 25, label: title + ' · Mac MLX', prompt }) }).catch(() => null);
  }
  if (document.getElementById('nsEngRtxLtx')?.checked) {
    engines.rtx_ltx = { label: 'RTX 3090 (LTX Distilled)', model: 'Lightricks/LTX-Video-0.9.7-distilled', totalWallSec: 0, outputUrl: '', shots: [] };
    variants.push({ id: 'rtx_ltx', label: 'RTX 3090 · LTX-Video Distilled', engine: 'NVIDIA CUDA FP8', model: 'Lightricks/LTX-Video-0.9.7-distilled', outputUrl: '', notes: 'Queued for RTX 3090' });
    await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobType: 't2v', targetBackend: 'nvidia_cuda', priority: 25, label: title + ' · RTX LTX', prompt }) }).catch(() => null);
  }
  if (document.getElementById('nsEngRtxWan')?.checked) {
    engines.rtx_wan = { label: 'RTX 3090 (Wan 2.1 I2V)', model: 'Wan-AI/Wan2.1-I2V-14B-480P-Diffusers', totalWallSec: 0, outputUrl: '', shots: [] };
    variants.push({ id: 'rtx_wan', label: 'RTX 3090 · Wan 2.1 14B', engine: 'NVIDIA CUDA', model: 'Wan-AI/Wan2.1-I2V-14B-480P-Diffusers', outputUrl: '', notes: 'Queued for Wan 2.1' });
    await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobType: 't2v', targetBackend: 'nvidia_cuda', priority: 24, label: title + ' · Wan 2.1', prompt }) }).catch(() => null);
  }
  engines.variants = variants;
  const r = await fetch('/api/showdowns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: runId, title, concept: prompt, imageModel, keyframes: [], engines }),
  });
  const d = await r.json();
  if (d.ok) {
    toggleNewShowdownDrawer(false);
    toast('Showdown created & render jobs dispatched to fleet!');
    await boot(runId);
  } else {
    toast(d.error || 'Could not save Showdown');
  }
}

function renderRun() {
  const root = document.getElementById('appRoot');
  if (!CUR_RUN) {
    document.getElementById('runStatusBadge').textContent = 'NO RUNS YET';
    root.innerHTML = '<div class="card"><h2><span>No Side-by-Side Showdown Runs Uploaded Yet</span></h2>' +
      '<div class="meta" style="line-height:1.7">Click <strong>+ New Showdown</strong> above to launch a fresh Dual-GPU comparison, or sync runs via <code>node scripts/sync_showdowns_to_cloud.mjs</code>.</div></div>';
    return;
  }
  document.getElementById('runStatusBadge').textContent = CUR_RUN.winnerEngine ? ('🏆 Winner: ' + CUR_RUN.winnerEngine) : 'READY TO SCORE';
  const kfs = Array.isArray(CUR_RUN.keyframes) ? CUR_RUN.keyframes : [];
  const engObj = CUR_RUN.engines || {};
  const engEntries = Object.entries(engObj).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
  const engList = engEntries.map(([k, v]) => ({ key: k, ...v }));
  const allVariants = collectVariants(CUR_RUN);

  SCORES.engines = SCORES.engines || {};
  for (const e of engList) {
    SCORES.engines[e.key] = SCORES.engines[e.key] || { visual: 8, motion: 8, fidelity: 8, audio: 8, notes: '', shots: {} };
  }

  let html = '';

  // Interactive Comparison Deck (4 Modes: 2-Up A/B, Split Wipe Slider, All Variants Grid, 2.39:1 Cinema Focus)
  if (allVariants.length > 0) {
    const idxA = 0;
    const idxB = allVariants.length > 1 ? 1 : 0;
    const optsA = allVariants.map((v, i) => '<option value="' + i + '"' + (i === idxA ? ' selected' : '') + '>' + esc(v.label) + '</option>').join('');
    const optsB = allVariants.map((v, i) => '<option value="' + i + '"' + (i === idxB ? ' selected' : '') + '>' + esc(v.label) + '</option>').join('');
    const deckHead = '<div class="card" id="sdComparisonStage">' +
      '<h2><span>' + esc(CUR_RUN.title) + ' (' + allVariants.length + ' Variants)</span>' +
      '<div class="row">' +
        '<span class="tag gold">Master: ' + esc(CUR_RUN.imageModel || 'FLUX.1-dev') + '</span>' +
        (CUR_RUN.comparisonUrl ? '<a class="btn ghost sm" href="' + esc(mediaUrl(CUR_RUN.comparisonUrl)) + '" target="_blank">Split Master MP4 ↗</a>' : '') +
        '<button type="button" class="btn ok sm" onclick="saveScores(false)">💾 Save Scores</button>' +
      '</div></h2>' +
      '<div class="meta" style="margin-bottom:12px">' + esc(CUR_RUN.concept || '') + '</div>';

    let bodyHtml = '';
    if (SD_LAYOUT === 'wipe') {
      const va = allVariants[idxA], vb = allVariants[idxB];
      bodyHtml = '<div class="row" style="justify-content:space-between;margin-bottom:10px">' +
          '<div class="row" style="flex:1;min-width:220px"><label class="fld" style="margin:0">Left (A):</label><select id="abSelA" aria-label="Choose Left Variant" onchange="swapAbSide(\\'a\\', this.value)" style="max-width:320px">' + optsA + '</select></div>' +
          '<div class="row" style="flex:1;min-width:220px"><label class="fld" style="margin:0">Right (B):</label><select id="abSelB" aria-label="Choose Right Variant" onchange="swapAbSide(\\'b\\', this.value)" style="max-width:320px">' + optsB + '</select></div>' +
          '<div class="row"><button type="button" class="btn ghost sm" onclick="setAbAudio(\\'a\\')">Audio A</button><button type="button" class="btn ghost sm" onclick="setAbAudio(\\'b\\')">Audio B</button></div>' +
        '</div>' +
        '<div class="wipe-stage">' +
          '<video id="wipeVidA" playsinline preload="metadata" loop></video>' +
          '<video id="wipeVidB" playsinline preload="metadata" loop muted style="clip-path:inset(0 0 0 ' + SD_WIPE_PCT + '%)"></video>' +
          '<div id="wipeDivider" class="wipe-divider" style="left:' + SD_WIPE_PCT + '%"></div>' +
          '<span id="wipeLblA" class="wipe-badge-l">Left: ' + esc(va?.label || 'Variant A') + '</span>' +
          '<span id="wipeLblB" class="wipe-badge-r">Right: ' + esc(vb?.label || 'Variant B') + '</span>' +
        '</div>' +
        '<div class="row" style="margin-top:10px">' +
          '<span class="meta">Split Curtain:</span>' +
          '<input type="range" aria-label="Split Wipe Position" min="2" max="98" value="' + SD_WIPE_PCT + '" style="flex:1;accent-color:var(--accent)" oninput="updateWipeSplit(this.value)" />' +
          '<span id="wipeReadout" class="meta" style="font-family:var(--font-mono)">' + Math.round(SD_WIPE_PCT) + '% / ' + Math.round(100 - SD_WIPE_PCT) + '%</span>' +
        '</div>';
    } else if (SD_LAYOUT === 'focus') {
      const fIdx = Math.max(0, Math.min(allVariants.length - 1, SD_FOCUS_IDX));
      const fv = allVariants[fIdx];
      const fUrl = mediaUrl(fv.outputUrl || fv.url || fv.videoPath || '');
      bodyHtml = '<div class="mod-tabs" style="margin-bottom:10px">' +
          allVariants.map((v, i) => '<button type="button" class="mod-pill ' + (i === fIdx ? 'active' : '') + '" onclick="setFocusVariant(' + i + ')">' + esc(v.label) + '</button>').join('') +
        '</div>' +
        '<div class="reel-card">' +
          '<div class="row" style="justify-content:space-between"><strong>' + esc(fv.label) + '</strong><div class="row"><button type="button" class="btn ghost sm" onclick="openSdMediaModal(\\'' + esc(fUrl) + '\\',\\'' + esc(fv.label).replace(/'/g, '') + '\\',true)">Expand Modal</button></div></div>' +
          '<div class="meta"><code>' + esc(fv.engine || fv.model || fv.id) + '</code>' + (fv.notes ? ' · ' + esc(fv.notes) : '') + '</div>' +
          (fUrl ? '<video controls playsinline preload="metadata" style="width:100%;aspect-ratio:21/9;background:#000;border-radius:10px" src="' + esc(fUrl) + '"></video>' : '<div class="meta">Pending R2 upload</div>') +
        '</div>';
    } else if (SD_LAYOUT === 'grid') {
      const cards = allVariants.map(v => {
        const u = mediaUrl(v.outputUrl || v.url || v.videoPath || '');
        return '<div class="reel-card">' +
          '<div class="row" style="justify-content:space-between"><strong>' + esc(v.label) + '</strong>' + (v.hasNativeAudio ? '<span class="pill audio">Native Audio</span>' : '') + '</div>' +
          '<div class="meta"><code>' + esc(v.engine || v.model || v.id) + '</code></div>' +
          (u ? '<video class="full-reel-vid" controls playsinline preload="metadata" src="' + esc(u) + '"></video>' : '<div class="meta" style="padding:28px;text-align:center">Pending render / R2 sync</div>') +
          '<div class="row" style="justify-content:space-between">' +
            '<span class="meta" style="font-size:11.5px">' + esc(v.notes || '') + '</span>' +
            (u ? '<button type="button" class="btn ghost sm" onclick="openSdMediaModal(\\'' + esc(u) + '\\',\\'' + esc(v.label).replace(/'/g, '') + '\\',true)">Modal ↗</button>' : '') +
          '</div>' +
        '</div>';
      }).join('');
      bodyHtml = '<div class="reel-grid">' + cards + '</div>';
    } else {
      bodyHtml = '<div class="row" style="justify-content:space-between;margin-bottom:10px">' +
          '<div class="row"><button type="button" class="btn ghost sm" onclick="setAbAudio(\\'a\\')">Audio: A</button><button type="button" class="btn ghost sm" onclick="setAbAudio(\\'b\\')">Audio: B</button><button type="button" class="btn ghost sm" onclick="setAbAudio(\\'mute\\')">Mute All</button></div>' +
          '<div class="row"><span class="meta">Scrub: <strong id="sdScrubTimeLbl">0.0s</strong></span><input type="range" aria-label="Synchronized scrub position" min="0" max="60" step="0.5" value="0" style="width:180px;accent-color:var(--accent)" oninput="scrubAb(this.value)" /></div>' +
        '</div>' +
        '<div class="reel-grid">' +
          '<div class="reel-card">' +
            '<div class="row" style="justify-content:space-between"><span class="pill gold">Variant A</span><button type="button" class="btn ghost sm" onclick="const v=document.getElementById(\\'abVidA\\');if(v?.src)openSdMediaModal(v.src,\\'Variant A\\',true)">Modal</button></div>' +
            '<select id="abSelA" aria-label="Choose Variant A" onchange="swapAbSide(\\'a\\', this.value)">' + optsA + '</select>' +
            '<div class="meta" id="abMetaA"></div>' +
            '<video id="abVidA" controls playsinline preload="metadata"></video>' +
          '</div>' +
          '<div class="reel-card">' +
            '<div class="row" style="justify-content:space-between"><span class="pill gold">Variant B</span><button type="button" class="btn ghost sm" onclick="const v=document.getElementById(\\'abVidB\\');if(v?.src)openSdMediaModal(v.src,\\'Variant B\\',true)">Modal</button></div>' +
            '<select id="abSelB" aria-label="Choose Variant B" onchange="swapAbSide(\\'b\\', this.value)">' + optsB + '</select>' +
            '<div class="meta" id="abMetaB"></div>' +
            '<video id="abVidB" controls playsinline preload="metadata" muted></video>' +
          '</div>' +
        '</div>';
    }
    html += deckHead + bodyHtml + '</div>';
  }

  // Hardware Speed Benchmark (Collapsible Details so Comparison Stage Stays Primary)
  html += '<details class="card"><summary style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;list-style:none;font-family:var(--font-display);font-size:18px;font-weight:500"><span>⚡ Hardware Speed Benchmark: Windows RTX 3090 vs Mac M5 Max (Click to Expand)</span><span class="pill fast">RTX 3090 = 1.85×–2.09× · Dual-Node = 2.85×</span></summary>' +
    '<div style="overflow-x:auto;margin-top:14px"><table style="width:100%;border-collapse:collapse;font-size:12.5px">' +
      '<thead><tr style="text-align:left;border-bottom:1px solid var(--border);color:var(--ink-soft)">' +
        '<th style="padding:8px 10px">Node &amp; Engine</th><th style="padding:8px 10px">Warm Speed</th><th style="padding:8px 10px">Render / 1s Video</th><th style="padding:8px 10px">Est. 180-Shot Part</th><th style="padding:8px 10px">Best Role</th>' +
      '</tr></thead><tbody>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>RTX 3090 · Z-Image-Turbo (CUDA)</strong></td><td style="padding:8px 10px;color:var(--ok)"><strong>5.5s</strong> / 1024×576</td><td style="padding:8px 10px">—</td><td style="padding:8px 10px">2.09× faster</td><td style="padding:8px 10px">Fast Series Keyframes</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>Mac M5 Max · Z-Image-Turbo (MLX Q4)</strong></td><td style="padding:8px 10px">11.4s / 1024×576</td><td style="padding:8px 10px">—</td><td style="padding:8px 10px">Baseline (1.0×)</td><td style="padding:8px 10px">Parallel Mac Keyframes</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>RTX 3090 · FLUX.1-dev (12B FP8)</strong></td><td style="padding:8px 10px;color:var(--gold)"><strong>46.3s</strong> / 1280×720</td><td style="padding:8px 10px">—</td><td style="padding:8px 10px">Hero Stills</td><td style="padding:8px 10px">Explainers, Cast &amp; Viral Hooks</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>🏆 RTX 3090 · LTX-Video 0.9.7 Distilled</strong></td><td style="padding:8px 10px;color:var(--ok)"><strong>32.1s</strong> / 4.6s clip</td><td style="padding:8px 10px;color:var(--ok)"><strong>8.37s</strong></td><td style="padding:8px 10px;color:var(--ok)">~16.0 hrs</td><td style="padding:8px 10px">Primary Animated Series</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 10px"><strong>Mac M5 Max · LTX-2.3 MLX Q4</strong></td><td style="padding:8px 10px">~80.0s / 5.0s clip</td><td style="padding:8px 10px">16.00s</td><td style="padding:8px 10px">~29.6 hrs (Dual: ~10.4h)</td><td style="padding:8px 10px">2nd Parallel Series Node</td></tr>' +
        '<tr><td style="padding:8px 10px"><strong>🎬 RTX 3090 · MiniMax-H3 Q4_K GGUF</strong></td><td style="padding:8px 10px;color:var(--info)"><strong>154.8s</strong> / 4.5s clip</td><td style="padding:8px 10px">34.40s</td><td style="padding:8px 10px">Hero Shots (~11m/18s)</td><td style="padding:8px 10px">Acting &amp; Native 32kHz Audio</td></tr>' +
      '</tbody></table></div></details>';

  // Shot-by-Shot Keyframe & Video Matrix
  if (kfs.length > 0) {
    html += '<div class="card"><h2><span>🎞️ Shot-by-Shot Keyframe &amp; Engine Matrix</span><span class="meta">Click any keyframe or video to inspect</span></h2>';
    for (const kf of kfs) {
      const hasShotNum = kf.shot !== undefined && kf.shot !== null;
      const sid = hasShotNum ? kf.shot : (kf.shotId || 'qa');
      const shotHeading = hasShotNum ? ('Shot ' + sid + ': ' + esc(kf.title || ('Shot ' + sid))) : esc(kf.title || kf.prompt || 'QA Contact Sheet');
      const engColumns = hasShotNum
        ? engList.map(e => {
            const sh = (e.shots || []).find(x => Number(x.shot) === Number(sid));
            const curSc = (SCORES.engines[e.key]?.shots?.[sid]) || 8;
            return '<div class="col-box">' +
              '<div class="row" style="justify-content:space-between"><strong style="font-size:12px">' + esc(e.label || e.key) + '</strong><span class="pill fast">' + (sh && sh.wallSec ? sh.wallSec + 's' : '—') + '</span></div>' +
              (sh && sh.url
                ? '<video data-shot-id="' + sid + '" controls playsinline preload="metadata" src="' + esc(mediaUrl(sh.url)) + '"></video>'
                : '<div class="meta" style="padding:36px 8px;text-align:center">' + esc(e.error || 'Pending') + '</div>') +
              '<div class="score-row"><span>Score</span><input type="range" min="1" max="10" step="0.5" value="' + curSc + '" oninput="updateScore(\\'' + e.key + '\\',\\'shot:' + sid + '\\',this.value)" onchange="saveScores(true)" /><span class="score-val" id="sv_' + e.key + '_shot_' + sid + '">' + curSc + '/10</span></div>' +
            '</div>';
          }).join('')
        : '<div class="col-box" style="grid-column:span 3"><div class="meta">Full master reels &amp; audio-synced variants are loaded in the <strong>Side-by-Side Showdown Deck</strong> above.</div></div>';
      html += '<div class="shot-row" style="margin-bottom:14px">' +
        '<div class="row" style="justify-content:space-between"><strong>' + shotHeading + '</strong>' +
          (hasShotNum ? '<button type="button" class="btn accent sm" onclick="playShotSynced(' + sid + ')">▶ Play Shot ' + sid + ' Synced</button>' : '<span class="pill gold">QA Contact Sheet</span>') +
        '</div>' +
        (kf.narration ? '<div class="meta" style="font-style:italic">"' + esc(kf.narration) + '"</div>' : '') +
        '<div class="shot-grid">' +
          '<div class="col-box">' +
            '<div class="row" style="justify-content:space-between"><span class="pill gold">' + (hasShotNum ? 'FLUX.1 Master' : 'Contact Sheet') + '</span><span class="meta">' + (kf.wallSec ? kf.wallSec + 's' : 'verified') + '</span></div>' +
            (kf.url ? '<img src="' + esc(mediaUrl(kf.url)) + '" alt="" onclick="openZoom(this.src, \\'' + esc(shotHeading).replace(/'/g, '') + '\\')" />' : '<div class="meta">No image</div>') +
          '</div>' +
          engColumns +
        '</div></div>';
    }
    html += '</div>';
  }

  // Director Scorecard & Crown Winner Panel
  if (engList.length > 0) {
    html += '<div class="card"><h2><span>🏆 Director Scorecard &amp; Crown Winning Workflow</span><button type="button" class="btn ok sm" onclick="saveScores(false)">💾 Save Scores</button></h2>' +
      '<div class="score-board">' +
      engList.map(e => {
        const sc = SCORES.engines[e.key] || { visual: 8, motion: 8, fidelity: 8, audio: 8, notes: '' };
        const avg = engineAvg(e.key);
        const isWin = CUR_RUN.winnerEngine === e.key;
        const sliders = [
          ['visual', 'Visual Sharpness'],
          ['motion', 'Motion Fluidity'],
          ['fidelity', 'Prompt Lock'],
          ['audio', 'Audio / Foley'],
        ].map(([f, lbl]) =>
          '<div class="score-row"><span>' + lbl + '</span><input type="range" min="1" max="10" step="0.5" value="' + (sc[f] || 8) + '" oninput="updateScore(\\'' + e.key + '\\',\\'' + f + '\\',this.value)" onchange="saveScores(true)" /><span class="score-val" id="sv_' + e.key + '_' + f + '">' + (sc[f] || 8) + '/10</span></div>'
        ).join('');
        return '<div class="reel-card ' + (isWin ? 'winner' : '') + '">' +
          '<div class="row" style="justify-content:space-between"><strong>' + esc(e.label || e.key) + '</strong><span class="big-score" id="avg_' + e.key + '">' + (avg ? avg.toFixed(2) + ' / 10' : '—') + '</span></div>' +
          '<div class="meta">Time: <strong>' + (e.totalWallSec || 0) + 's</strong> · Model: <code>' + esc(e.model || e.key) + '</code></div>' +
          sliders +
          '<textarea rows="2" aria-label="Director notes for ' + esc(e.label || e.key) + '" placeholder="Director notes..." oninput="updateScore(\\'' + e.key + '\\',\\'notes\\',this.value)" onblur="saveScores(true)">' + esc(sc.notes || '') + '</textarea>' +
          '<button type="button" class="btn ' + (isWin ? 'ok' : 'accent') + '" onclick="crownWinner(\\'' + e.key + '\\',\\'' + esc(e.label || e.key).replace(/'/g, '') + '\\',\\'' + esc(e.model || '') + '\\')">' + (isWin ? '🏆 Crowned Winner & Saved' : '🏆 Crown Winner & Save Workflow') + '</button>' +
        '</div>';
      }).join('') +
      '</div></div>';
  }

  root.innerHTML = html;
  if (allVariants.length > 0 && (SD_LAYOUT === '2up' || SD_LAYOUT === 'wipe')) {
    swapAbSide('a', 0);
    swapAbSide('b', allVariants.length > 1 ? 1 : 0);
  }
}

function selectRun(id) {
  CUR_RUN = ALL_RUNS.find(r => r.id === id) || ALL_RUNS[0] || null;
  SCORES = (CUR_RUN && CUR_RUN.scores) ? JSON.parse(JSON.stringify(CUR_RUN.scores)) : { engines: {} };
  renderRun();
}

async function boot(preferId) {
  try {
    if (localStorage.getItem('mt_rail_collapsed') === '1' && window.innerWidth >= 640) {
      document.body.classList.add('rail-collapsed');
    }
  } catch {}
  try {
    const r = await fetch('/api/showdowns', { cache: 'no-store' });
    if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json();
    ALL_RUNS = d.runs || [];
    const sel = document.getElementById('runSelect');
    if (ALL_RUNS.length) {
      sel.innerHTML = ALL_RUNS.map(x => {
        const dt = (x.createdAt || x.updatedAt || '').slice(0, 16);
        return '<option value="' + esc(x.id) + '">' + esc(x.title) + (dt ? ' (' + esc(dt) + ')' : '') + '</option>';
      }).join('');
      const chosen = (preferId && ALL_RUNS.some(x => x.id === preferId)) ? preferId : (CUR_RUN?.id && ALL_RUNS.some(x => x.id === CUR_RUN.id) ? CUR_RUN.id : ALL_RUNS[0].id);
      sel.value = chosen;
      selectRun(chosen);
    } else {
      sel.innerHTML = '<option value="">No showdown runs yet</option>';
      selectRun(null);
    }
  } catch (e) {
    document.getElementById('appRoot').innerHTML = '<div class="card"><h2>Error loading showdowns</h2><div class="meta">' + esc(e) + '</div></div>';
  }
}

async function loadShowdownQueueBanner() {
  try {
    const r = await fetch('/api/generation-queue', { cache: 'no-store' });
    if (!r.ok) return;
    const d = await r.json();
    const qs = d.queueStats || {};
    const workers = d.workers || [];
    const jobs = d.jobs || [];
    const busy = workers.filter(w => w.busy || w.active_job);
    const activeJobs = jobs.filter(j => j.status === 'claimed' || j.status === 'running');
    const running = Math.max(busy.length, activeJobs.length, Number(qs.claimed || 0) + Number(qs.running || 0));
    const queued = Number(qs.queued || 0);
    const completed = Math.max(Number(qs.completed || 0), Number(d.mediaCount || 0));
    const onlineWorkers = workers.filter(w => {
      if (!w.last_seen_at) return Boolean(w.online);
      const t = Date.parse(String(w.last_seen_at).replace(' ', 'T') + (String(w.last_seen_at).includes('Z') ? '' : 'Z'));
      return Number.isFinite(t) ? (Date.now() - t < 180000) : true;
    }).length;
    const ft = document.getElementById('sdFleetTxt');
    const fd = document.getElementById('sdFleetDot');
    if (ft) ft.textContent = 'Fleet ' + onlineWorkers + '/' + workers.length;
    if (fd) fd.className = 'dot ' + (onlineWorkers > 0 ? 'on' : '');

    const banner = document.getElementById('sdGenBanner');
    const dot = document.getElementById('sdGenDot');
    const tag = document.getElementById('sdGenTag');
    const head = document.getElementById('sdGenHeadline');
    const meta = document.getElementById('sdGenMeta');
    const fill = document.getElementById('sdGenFill');
    const pctEl = document.getElementById('sdGenPct');
    const badge = document.getElementById('sdRailQueueBadge');
    let pct = 100;
    let hl = 'All GPU Workers Ready — ' + completed + ' Generated Assets';
    let isActive = false;
    if (running > 0) {
      isActive = true;
      const w = busy[0];
      const lbl = w ? ((w.activeRender && w.activeRender.label) || w.active_job || 'Rendering on GPU') : (activeJobs[0]?.label || 'Rendering on GPU');
      hl = (w ? (w.worker_name + ': ') : '') + lbl + (running > 1 ? (' (+' + (running - 1) + ' more)') : '');
      const m = String(lbl).match(/\\b(\\d+)\\s*\\/\\s*(\\d+)\\b/);
      pct = (w && w.activeRender && w.activeRender.pct) ? Math.round(w.activeRender.pct) : (m ? Math.max(8, Math.min(96, Math.round(((Number(m[1]) - 0.35) / Number(m[2])) * 100))) : 45);
      if (tag) { tag.textContent = 'GENERATING LIVE'; tag.className = 'tag run'; }
      if (dot) dot.className = 'dot busy';
    } else if (queued > 0) {
      isActive = true;
      const nextJob = jobs.find(j => j.status === 'queued');
      hl = nextJob ? ('Queued Next: ' + (nextJob.label || nextJob.job_type)) : (queued + ' Render Jobs Waiting in Queue');
      pct = Math.max(6, Math.min(95, Math.round((completed / (queued + completed)) * 100)));
      if (tag) { tag.textContent = queued + ' QUEUED'; tag.className = 'tag gold'; }
      if (dot) dot.className = 'dot busy';
    } else {
      if (tag) { tag.textContent = 'QUEUE IDLE'; tag.className = 'tag ok'; }
      if (dot) dot.className = 'dot on';
    }
    if (banner) banner.className = 'gen-q-banner' + (isActive ? ' is-active' : '');
    if (head) head.textContent = hl;
    if (meta) meta.textContent = running + ' Running · ' + queued + ' Queued · ' + completed + ' Generated';
    if (fill) fill.style.width = pct + '%';
    if (pctEl) pctEl.textContent = pct + '%';
    if (badge) badge.textContent = (running + queued) > 0 ? ((running + queued) + ' Active') : (completed + ' Done');
  } catch {}
}

boot();
loadShowdownQueueBanner();
setInterval(() => { if (!document.hidden) loadShowdownQueueBanner(); }, 10000);
</script>
</body>
</html>`;
}

export const SHOWDOWN_STUDIO_HTML = renderShowdownStudioHtml();
