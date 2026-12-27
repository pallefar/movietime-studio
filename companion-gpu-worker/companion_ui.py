"""
MovieTime GPU Companion v2.0.0 — Executive Pro Cinema Workstation UI
Obsidian Cinema Dark + Brushed Champagne Gold & Ember aesthetic inspired by Frame.io, Linear & DaVinci Resolve Cloud.
Views:
  1. Overview (Dual Local + Cloud Sync, GPU/RAM/SSD Telemetry, Auto Update + What's New Banner, Active Job Monitor)
  2. Setup Wizard (4-Workflow Selector, Auto-Link Local/Cloud, 1-Click Model Installer)
  3. Generated Media Gallery (Edge-to-edge cinema cards, HTML5 video playback, Local + Cloudflare R2 direct links)
  4. Models & AI Engines (Mac MLX + Windows CUDA catalog, 1-click Download & Activate)
  5. Studio & Cloud Sync (1-Click Email+Password Cloud Pairing, Multi-Subnet LAN Scanner, Hardware Optimizer)
  6. Diagnostics & Debug (12-card Telemetry Inspector, Console Stream, Raw JSON Support Bundle)
"""

PRO_DASHBOARD_HTML = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MovieTime Studio — GPU Companion Workstation</title>
<style>
  :root {
    --bg: #07080B;
    --bg-elev: #0E1016;
    --panel: #12151E;
    --panel-soft: #171B26;
    --panel-hover: #1D2230;
    --border: rgba(255, 255, 255, 0.08);
    --border-hi: rgba(226, 190, 120, 0.34);
    --ink: #F4F2EC;
    --ink-soft: #9CA3B2;
    --ink-muted: #687082;
    --gold: #E2BE78;
    --gold-soft: rgba(226, 190, 120, 0.13);
    --ember: #E05A3F;
    --ember-soft: rgba(224, 90, 63, 0.14);
    --ok: #22C55E;
    --ok-bg: rgba(34, 197, 94, 0.14);
    --err: #F87171;
    --err-bg: rgba(248, 113, 113, 0.14);
    --radius: 14px;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', 'Segoe UI', sans-serif;
    background:
      radial-gradient(900px 420px at 70% -10%, rgba(226, 190, 120, 0.09), transparent 60%),
      radial-gradient(640px 380px at 15% 0%, rgba(224, 90, 63, 0.07), transparent 60%),
      var(--bg);
    color: var(--ink);
    display: flex;
    min-height: 100vh;
    -webkit-font-smoothing: antialiased;
  }

  /* Pro Workstation Sidebar */
  aside {
    width: 264px;
    flex-shrink: 0;
    background: linear-gradient(180deg, #0D0F15 0%, #090A0E 100%);
    border-right: 1px solid var(--border);
    padding: 20px 14px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: sticky;
    top: 0;
    height: 100vh;
    overflow-y: auto;
  }
  .brand { padding: 4px 10px 18px; border-bottom: 1px solid var(--border); margin-bottom: 14px; }
  .brand-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .brand-mark { display: flex; align-items: center; gap: 10px; }
  .crest {
    width: 32px; height: 32px; border-radius: 9px;
    background: linear-gradient(135deg, rgba(226,190,120,0.25), rgba(224,90,63,0.22));
    border: 1px solid rgba(226,190,120,0.45);
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 18px rgba(226,190,120,0.16);
  }
  .brand h1 { font-family: Georgia, 'Times New Roman', serif; font-size: 17px; font-weight: 400; margin: 0; letter-spacing: 0.02em; color: #FFF; }
  .ver-pill {
    font-family: ui-monospace, 'SF Mono', Consolas, monospace;
    font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 999px;
    background: var(--gold-soft); color: var(--gold); border: 1px solid rgba(226,190,120,0.3);
  }
  .brand-sub { font-size: 11px; color: var(--ink-muted); margin-top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .nav-label {
    font-family: ui-monospace, Consolas, monospace;
    font-size: 9.5px; letter-spacing: 0.12em; text-transform: uppercase;
    color: var(--ink-muted); padding: 6px 12px 6px;
  }
  .nav { display: flex; flex-direction: column; gap: 3px; }
  .nav button {
    width: 100%; border: 1px solid transparent; background: transparent;
    color: var(--ink-soft); font-size: 12.8px; font-weight: 500;
    padding: 9px 12px; border-radius: 10px; cursor: pointer;
    text-align: left; display: flex; align-items: center; justify-content: space-between;
    transition: all 0.15s ease;
  }
  .nav button:hover { background: rgba(255,255,255,0.04); color: #FFF; }
  .nav button.active {
    background: linear-gradient(90deg, rgba(226,190,120,0.15), rgba(226,190,120,0.04));
    border-color: rgba(226,190,120,0.28);
    color: #FFF; font-weight: 600;
  }
  .nav .cnt {
    font-family: ui-monospace, Consolas, monospace; font-size: 10px; font-weight: 700;
    padding: 2px 7px; border-radius: 999px; background: rgba(255,255,255,0.07); color: var(--ink-soft);
  }
  .nav button.active .cnt { background: var(--gold-soft); color: var(--gold); }

  .side-foot { border-top: 1px solid var(--border); padding-top: 14px; display: flex; flex-direction: column; gap: 7px; }
  .sync-chip {
    display: flex; align-items: center; justify-content: space-between;
    padding: 9px 11px; border-radius: 10px;
    background: rgba(255,255,255,0.03); border: 1px solid var(--border);
    font-size: 11.5px; color: var(--ink); text-decoration: none;
    transition: border-color 0.15s, background 0.15s;
  }
  .sync-chip:hover { border-color: var(--border-hi); background: rgba(255,255,255,0.06); }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; background: #4B5563; vertical-align: middle; }
  .dot.ok { background: var(--ok); box-shadow: 0 0 10px rgba(34,197,94,0.7); }
  .dot.busy { background: #F59E0B; box-shadow: 0 0 10px rgba(245,158,11,0.85); animation: pulse 1.3s infinite; }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } }

  /* Main Stage */
  .shell { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .topbar {
    position: sticky; top: 0; z-index: 20;
    background: rgba(8, 9, 13, 0.82); backdrop-filter: blur(18px);
    border-bottom: 1px solid var(--border);
    padding: 13px 26px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .topbar-left { display: flex; align-items: center; gap: 12px; }
  .topbar h2 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; color: #FFF; }
  .content { padding: 24px 28px 42px; max-width: 1420px; width: 100%; }

  /* Automatic Update + What's New Banner */
  .update-banner {
    display: none;
    margin-bottom: 20px;
    padding: 18px 22px;
    border-radius: 16px;
    background: linear-gradient(135deg, rgba(226,190,120,0.14) 0%, rgba(224,90,63,0.12) 55%, rgba(18,21,30,0.96) 100%);
    border: 1px solid rgba(226,190,120,0.42);
    box-shadow: 0 16px 40px rgba(0,0,0,0.45);
  }
  .update-banner.show { display: block; }
  .update-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
  .update-title { font-size: 14.5px; font-weight: 700; color: #FFF; display: flex; align-items: center; gap: 10px; }
  .whats-new-list {
    margin: 12px 0 0; padding: 12px 16px 12px 30px;
    background: rgba(7, 8, 11, 0.55); border: 1px solid rgba(255,255,255,0.08); border-radius: 11px;
    font-size: 12.5px; line-height: 1.65; color: #E5E1D6;
  }
  .whats-new-list li { margin-bottom: 4px; }
  .whats-new-list li::marker { color: var(--gold); }

  .view { display: none; }
  .view.active { display: flex; flex-direction: column; gap: 18px; }

  .grid4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 16px; }

  .card {
    background: linear-gradient(180deg, rgba(23,27,38,0.92) 0%, rgba(16,19,27,0.95) 100%);
    border: 1px solid var(--border);
    border-top-color: rgba(255,255,255,0.12);
    border-radius: var(--radius);
    padding: 20px 22px;
    box-shadow: 0 12px 32px rgba(0,0,0,0.28);
  }
  .stat {
    background: linear-gradient(180deg, rgba(23,27,38,0.94) 0%, rgba(15,18,26,0.96) 100%);
    border: 1px solid var(--border);
    border-top-color: rgba(255,255,255,0.11);
    border-radius: var(--radius);
    padding: 16px 18px;
    position: relative;
    overflow: hidden;
  }
  .stat::after {
    content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px;
    background: linear-gradient(90deg, transparent, rgba(226,190,120,0.45), transparent);
    opacity: 0.6;
  }
  .stat label {
    display: block; font-family: ui-monospace, Consolas, monospace;
    font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.09em;
    color: var(--ink-muted); margin-bottom: 8px;
  }
  .stat strong { font-size: 21px; font-weight: 700; color: #FFF; font-variant-numeric: tabular-nums; }
  .stat .sub { font-size: 11.5px; color: var(--ink-soft); margin-top: 6px; }
  .bar { height: 6px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; margin-top: 10px; }
  .bar-fill { height: 100%; background: linear-gradient(90deg, var(--gold), var(--ember)); width: 0%; transition: width 0.45s ease; border-radius: 999px; }

  .card h2 { font-size: 14px; font-weight: 600; color: #FFF; margin: 0 0 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .meta { font-size: 12px; color: var(--ink-soft); }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }

  .btn {
    padding: 8px 15px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.12);
    font-size: 12.2px; font-weight: 600; cursor: pointer;
    background: #1F2433; color: #FFF; text-decoration: none;
    display: inline-flex; align-items: center; gap: 7px;
    transition: all 0.15s ease;
  }
  .btn:hover { background: #293044; border-color: rgba(255,255,255,0.22); }
  .btn.accent {
    background: linear-gradient(135deg, #E2BE78 0%, #C89B4B 100%);
    color: #0B0C10; border-color: rgba(255,240,200,0.4); font-weight: 700;
  }
  .btn.accent:hover { filter: brightness(1.08); }
  .btn.ember {
    background: linear-gradient(135deg, #E05A3F 0%, #C44127 100%);
    color: #FFF; border-color: rgba(255,180,160,0.3);
  }
  .btn.ghost { background: rgba(255,255,255,0.04); color: var(--ink); border-color: var(--border); }
  .btn.ghost:hover { background: rgba(255,255,255,0.09); border-color: var(--border-hi); }
  .btn.sm { padding: 5px 10px; font-size: 11px; border-radius: 7px; }
  .btn:disabled { opacity: 0.5; cursor: default; }

  .badge-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--ember); box-shadow: 0 0 8px var(--ember); }

  input, select {
    padding: 10px 13px; border-radius: 9px;
    border: 1px solid var(--border); background: #0B0D13;
    font-size: 12.8px; color: #FFF; outline: none;
    transition: border-color 0.15s;
  }
  input:focus, select:focus { border-color: var(--gold); }
  label.fld {
    display: block; font-family: ui-monospace, Consolas, monospace;
    font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--ink-muted); margin-bottom: 6px;
  }

  .tag {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 3px 9px; border-radius: 999px;
    font-size: 10px; font-weight: 700; text-transform: uppercase;
    font-family: ui-monospace, Consolas, monospace; letter-spacing: 0.04em;
  }
  .tag.ok { background: var(--ok-bg); color: #4ADE80; border: 1px solid rgba(34,197,94,0.28); }
  .tag.run { background: var(--ember-soft); color: #FB927A; border: 1px solid rgba(224,90,63,0.35); }
  .tag.gold { background: var(--gold-soft); color: var(--gold); border: 1px solid rgba(226,190,120,0.34); }
  .tag.wait { background: rgba(255,255,255,0.07); color: var(--ink-soft); }
  .tag.err { background: var(--err-bg); color: var(--err); border: 1px solid rgba(248,113,113,0.3); }

  .active-box {
    padding: 15px 18px; border-radius: 12px;
    border: 1px solid var(--border); background: rgba(7,8,11,0.55);
  }
  .active-box.running { border-color: rgba(224,90,63,0.55); background: rgba(224,90,63,0.08); }

  table { width: 100%; border-collapse: collapse; font-size: 12.4px; }
  th {
    text-align: left; font-family: ui-monospace, Consolas, monospace;
    font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--ink-muted); border-bottom: 1px solid var(--border); padding: 9px 10px;
  }
  td { padding: 11px 10px; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: middle; color: var(--ink); }
  tr:hover td { background: rgba(255,255,255,0.02); }

  code {
    background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.08);
    padding: 2px 6px; border-radius: 5px; font-size: 11px; color: var(--gold);
    font-family: ui-monospace, 'SF Mono', Consolas, monospace;
  }
  .logs {
    background: #06070A; color: #D7DBE4; border: 1px solid var(--border);
    font-family: ui-monospace, 'SF Mono', Consolas, monospace;
    font-size: 11.4px; line-height: 1.6; height: 260px; overflow-y: auto;
    padding: 14px 16px; border-radius: 11px; white-space: pre-wrap;
  }

  /* Cinema Media Gallery */
  .gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
  .media-card {
    border: 1px solid var(--border); border-radius: 13px; overflow: hidden;
    background: #0D1017; display: flex; flex-direction: column;
    transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
  }
  .media-card:hover { transform: translateY(-2px); border-color: var(--border-hi); box-shadow: 0 14px 32px rgba(0,0,0,0.45); }
  .media-thumb { width: 100%; height: 164px; background: #050608; position: relative; overflow: hidden; }
  .media-thumb img, .media-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .media-badge {
    position: absolute; top: 9px; left: 9px;
    background: rgba(7,8,11,0.82); backdrop-filter: blur(8px);
    color: var(--gold); border: 1px solid rgba(226,190,120,0.35);
    font-family: ui-monospace, Consolas, monospace; font-size: 9.5px; font-weight: 700;
    padding: 3px 8px; border-radius: 999px; text-transform: uppercase;
  }
  .media-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
  .media-title { font-size: 12.8px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .media-links { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }

  .kv-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 11px; }
  .kv { background: rgba(7,8,11,0.55); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; }
  .kv .k { font-family: ui-monospace, Consolas, monospace; font-size: 10px; text-transform: uppercase; color: var(--ink-muted); margin-bottom: 4px; }
  .kv .v { font-size: 12.2px; font-weight: 600; color: var(--ink); word-break: break-word; }

  /* Crisp Segmented Light / Dark Theme Switcher */
  .theme-switch {
    display: inline-flex; align-items: center; padding: 2px; border-radius: 999px;
    background: rgba(255,255,255,0.06); border: 1px solid var(--border); gap: 2px;
  }
  .theme-switch button {
    border: none; background: transparent; color: var(--ink-soft); cursor: pointer;
    font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px;
    transition: all 0.15s ease;
  }
  .theme-switch button.active {
    background: linear-gradient(135deg, #E2BE78 0%, #C89B4B 100%);
    color: #0B0C10; box-shadow: 0 2px 8px rgba(0,0,0,0.2);
  }

  .wf-card {
    cursor: pointer; padding: 15px; border-radius: 12px;
    border: 1px solid var(--border); background: rgba(7,8,11,0.55);
    transition: all 0.16s ease;
  }
  .wf-card:hover { border-color: rgba(255,255,255,0.2); background: rgba(255,255,255,0.03); }
  .wf-card.selected { border-color: var(--gold); background: linear-gradient(135deg, rgba(226,190,120,0.14), rgba(224,90,63,0.07)); }

  .dl-bar {
    display: none; cursor: pointer; padding: 13px 18px; border-radius: 13px;
    background: linear-gradient(135deg, rgba(245,158,11,0.15) 0%, rgba(226,190,120,0.08) 100%);
    border: 1px solid rgba(245,158,11,0.42);
    box-shadow: 0 10px 28px rgba(0,0,0,0.32);
    transition: border-color 0.16s, transform 0.15s;
  }
  .dl-bar.show { display: flex; flex-direction: column; gap: 8px; }
  .dl-bar:hover { border-color: var(--gold); transform: translateY(-1px); }
  .dl-bar-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .dl-track { height: 7px; border-radius: 999px; background: rgba(255,255,255,0.09); overflow: hidden; width: 100%; }
  .dl-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #F59E0B, #E2BE78, #4ADE80); transition: width 0.5s ease; }

  .modal-back {
    display: none; position: fixed; inset: 0; z-index: 95;
    background: rgba(5,6,10,0.82); backdrop-filter: blur(10px);
    align-items: center; justify-content: center; padding: 24px;
  }
  .modal-back.show { display: flex; }
  .modal-box {
    width: 100%; max-width: 680px; max-height: 86vh; overflow-y: auto;
    background: linear-gradient(180deg, #161A25 0%, #0D1017 100%);
    border: 1px solid rgba(226,190,120,0.38); border-radius: 18px;
    padding: 24px 26px; box-shadow: 0 28px 72px rgba(0,0,0,0.68);
  }
  .guide-box {
    background: rgba(7,8,11,0.58); border: 1px solid var(--border);
    border-radius: 11px; padding: 13px 15px; line-height: 1.6;
  }
  .pf-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
  .pf-item {
    background: rgba(7,8,11,0.6); border: 1px solid var(--border); border-radius: 11px;
    padding: 11px 13px; display: flex; flex-direction: column; gap: 4px;
    transition: border-color 0.16s;
  }
  .pf-item.ok { border-color: rgba(34,197,94,0.28); }
  .pf-item.warn { border-color: rgba(245,158,11,0.38); }
  .pf-item.err { border-color: rgba(248,113,113,0.45); background: rgba(248,113,113,0.06); }
  .toast-wrap {
    position: fixed; right: 22px; bottom: 22px; z-index: 120;
    display: flex; flex-direction: column; gap: 8px; pointer-events: none;
  }
  .toast {
    pointer-events: auto; min-width: 260px; max-width: 420px;
    padding: 11px 15px; border-radius: 11px; font-size: 12.4px; font-weight: 500;
    background: rgba(18,21,30,0.96); backdrop-filter: blur(12px);
    border: 1px solid rgba(226,190,120,0.45); color: #FFF;
    box-shadow: 0 14px 36px rgba(0,0,0,0.55); animation: toastIn 0.2s ease-out;
  }
  .toast.err { border-color: rgba(248,113,113,0.55); color: #FECACA; }
  @keyframes toastIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  .cmd-list { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; max-height: 360px; overflow-y: auto; }
  .cmd-item {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 13px; border-radius: 10px; border: 1px solid transparent;
    background: rgba(255,255,255,0.03); color: #EAECEF; cursor: pointer; text-align: left; font-size: 12.8px;
  }
  .cmd-item:hover { background: rgba(226,190,120,0.14); border-color: rgba(226,190,120,0.34); color: #FFF; }
  kbd {
    font-family: ui-monospace, Consolas, monospace; font-size: 10px; padding: 2px 6px;
    border-radius: 5px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: var(--ink-soft);
  }

  @media (max-width: 920px) {
    body { flex-direction: column; }
    aside { width: 100%; height: auto; position: relative; border-right: none; border-bottom: 1px solid var(--border); }
  }

  /* ===== LUXURY EXECUTIVE LIGHT THEME (Default) ===== */
  html[data-theme="light"] {
    --bg: #F6F7FB;
    --bg-elev: #FFFFFF;
    --panel: #FFFFFF;
    --panel-soft: #F1F4F9;
    --panel-hover: #E8EEF7;
    --border: rgba(15, 23, 42, 0.10);
    --border-hi: rgba(180, 120, 20, 0.42);
    --ink: #0F172A;
    --ink-soft: #475569;
    --ink-muted: #64748B;
    --gold: #9A6700;
    --gold-soft: rgba(180, 120, 20, 0.12);
    --ember: #C2410C;
    --ember-soft: rgba(194, 65, 12, 0.10);
    --ok: #047857;
    --ok-bg: rgba(16, 185, 129, 0.14);
    --err: #B91C1C;
    --err-bg: rgba(239, 68, 68, 0.12);
  }
  html[data-theme="light"] body {
    background:
      radial-gradient(960px 440px at 72% -10%, rgba(217, 155, 43, 0.10), transparent 62%),
      radial-gradient(640px 380px at 14% 0%, rgba(194, 65, 12, 0.06), transparent 60%),
      var(--bg);
    color: var(--ink);
  }
  html[data-theme="light"] aside {
    background: linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%);
    border-right: 1px solid rgba(15, 23, 42, 0.09);
    box-shadow: 2px 0 18px rgba(15, 23, 42, 0.03);
  }
  html[data-theme="light"] .brand h1,
  html[data-theme="light"] .topbar h2,
  html[data-theme="light"] .card h2,
  html[data-theme="light"] .card h3,
  html[data-theme="light"] .update-title,
  html[data-theme="light"] .stat .val,
  html[data-theme="light"] .stat strong,
  html[data-theme="light"] td strong,
  html[data-theme="light"] .guide-box strong,
  html[data-theme="light"] .pf-item strong,
  html[data-theme="light"] .model-card h3 { color: #0F172A !important; }
  html[data-theme="light"] #reclaimBanner { background: rgba(239, 68, 68, 0.08) !important; border-color: rgba(220, 38, 38, 0.45) !important; }
  html[data-theme="light"] #verifySummaryBox { background: rgba(16, 185, 129, 0.06) !important; border-color: rgba(16, 185, 129, 0.36) !important; }
  html[data-theme="light"] .nav button { color: #475569; }
  html[data-theme="light"] .nav button:hover { background: rgba(15, 23, 42, 0.05); color: #0F172A; }
  html[data-theme="light"] .nav button.active {
    background: linear-gradient(90deg, rgba(180, 120, 20, 0.14), rgba(180, 120, 20, 0.04));
    border-color: rgba(180, 120, 20, 0.32);
    color: #0F172A;
  }
  html[data-theme="light"] .nav .cnt { background: rgba(15, 23, 42, 0.07); color: #334155; }
  html[data-theme="light"] .sync-chip { background: #F8FAFC; border-color: rgba(15, 23, 42, 0.10); color: #0F172A; }
  html[data-theme="light"] .sync-chip:hover { background: #F1F5F9; border-color: var(--border-hi); }
  html[data-theme="light"] .topbar {
    background: rgba(255, 255, 255, 0.86);
    border-bottom: 1px solid rgba(15, 23, 42, 0.09);
  }
  html[data-theme="light"] .card,
  html[data-theme="light"] .stat,
  html[data-theme="light"] .model-card,
  html[data-theme="light"] .tier-card,
  html[data-theme="light"] .media-card {
    background: #FFFFFF !important;
    border-color: rgba(15, 23, 42, 0.10) !important;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.045) !important;
  }
  html[data-theme="light"] .sub-box,
  html[data-theme="light"] .active-box,
  html[data-theme="light"] .guide-box,
  html[data-theme="light"] .pf-item,
  html[data-theme="light"] .kv,
  html[data-theme="light"] .tier-mod {
    background: #F8FAFC !important;
    color: #0F172A !important;
    border-color: rgba(15, 23, 42, 0.11) !important;
  }
  html[data-theme="light"] .active-box.running {
    background: rgba(194, 65, 12, 0.08) !important;
    border-color: rgba(194, 65, 12, 0.40) !important;
  }
  html[data-theme="light"] [style*="background:rgba(15,23,42"],
  html[data-theme="light"] [style*="background:rgba(18,21,30"],
  html[data-theme="light"] [style*="background:rgba(7,8,11"],
  html[data-theme="light"] [style*="background:#12151E"],
  html[data-theme="light"] [style*="background:#161A24"] {
    background: #F8FAFC !important;
    color: #0F172A !important;
  }
  html[data-theme="light"] .pf-item.ok { border-color: rgba(16, 185, 129, 0.35) !important; background: rgba(16, 185, 129, 0.05) !important; }
  html[data-theme="light"] .pf-item.warn { border-color: rgba(217, 119, 6, 0.40) !important; background: rgba(245, 158, 11, 0.06) !important; }
  html[data-theme="light"] .pf-item.err { border-color: rgba(220, 38, 38, 0.40) !important; background: rgba(239, 68, 68, 0.06) !important; }
  html[data-theme="light"] .update-banner {
    background: linear-gradient(135deg, rgba(217, 155, 43, 0.14) 0%, rgba(255, 255, 255, 0.98) 65%, rgba(194, 65, 12, 0.08) 100%);
    border-color: rgba(180, 120, 20, 0.42);
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
  }
  html[data-theme="light"] .whats-new-list { background: #F8FAFC; border-color: rgba(15, 23, 42, 0.08); color: #1E293B; }
  html[data-theme="light"] .btn.ghost {
    background: #FFFFFF; color: #1E293B; border-color: rgba(15, 23, 42, 0.14);
  }
  html[data-theme="light"] .btn.ghost:hover { background: #F1F5F9; border-color: var(--border-hi); color: #0F172A; }
  html[data-theme="light"] input,
  html[data-theme="light"] select,
  html[data-theme="light"] textarea {
    background: #FFFFFF !important; color: #0F172A !important; border-color: rgba(15, 23, 42, 0.16) !important;
  }
  html[data-theme="light"] code {
    background: rgba(15, 23, 42, 0.06) !important; color: #9A6700 !important;
  }
  html[data-theme="light"] .bar,
  html[data-theme="light"] .dl-track,
  html[data-theme="light"] .prog-track { background: #E2E8F0 !important; }
  html[data-theme="light"] .dl-bar {
    background: linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%) !important;
    border-color: rgba(180, 120, 20, 0.48) !important;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08) !important;
    color: #0F172A !important;
  }
  html[data-theme="light"] .dl-bar strong,
  html[data-theme="light"] .dl-bar #dlBarTitle,
  html[data-theme="light"] .modal-box h2,
  html[data-theme="light"] .kv .v,
  html[data-theme="light"] .media-title,
  html[data-theme="light"] #activity { color: #0F172A !important; }
  html[data-theme="light"] .dl-bar #dlBarStats { color: #92400E !important; font-weight: 700; }
  html[data-theme="light"] .dl-bar #dlBarFile { color: #334155 !important; }
  html[data-theme="light"] .theme-switch { background: #F1F5F9; border-color: rgba(15, 23, 42, 0.14); }
  html[data-theme="light"] .theme-switch button { color: #475569; }
  html[data-theme="light"] .theme-switch button.active { background: #0F172A; color: #FFFFFF; }
  html[data-theme="light"] .tag.ok { background: rgba(16, 185, 129, 0.14); color: #047857; border-color: rgba(16, 185, 129, 0.32); }
  html[data-theme="light"] .tag.gold { background: rgba(180, 120, 20, 0.12); color: #92400E; border-color: rgba(180, 120, 20, 0.35); }
  html[data-theme="light"] .tag.err { background: rgba(239, 68, 68, 0.12); color: #B91C1C; border-color: rgba(239, 68, 68, 0.32); }
  html[data-theme="light"] .tag.wait { background: rgba(15, 23, 42, 0.06); color: #475569; border-color: rgba(15, 23, 42, 0.12); }
  html[data-theme="light"] .tag.run { background: rgba(217, 119, 6, 0.14); color: #B45309; border-color: rgba(217, 119, 6, 0.35); }
  html[data-theme="light"] .toast { background: #FFFFFF; color: #0F172A; border-color: var(--border-hi); box-shadow: 0 14px 36px rgba(15, 23, 42, 0.16); }
  html[data-theme="light"] .toast.err { background: #FEF2F2; color: #991B1B; border-color: rgba(220, 38, 38, 0.45); }
  html[data-theme="light"] .cmd-item { background: #F8FAFC; color: #0F172A; }
  html[data-theme="light"] .cmd-item:hover { background: rgba(180, 120, 20, 0.14); color: #0F172A; }
  html[data-theme="light"] kbd { background: #F1F5F9; border-color: #CBD5E1; color: #334155; }
  html[data-theme="light"] .modal-box,
  html[data-theme="light"] [id$="Modal"] > div {
    background: #FFFFFF !important; color: #0F172A !important; border-color: rgba(180, 120, 20, 0.35) !important;
    box-shadow: 0 24px 64px rgba(15, 23, 42, 0.2) !important;
  }
  html[data-theme="light"] [style*="color:#FFF"],
  html[data-theme="light"] [style*="color: #FFF"],
  html[data-theme="light"] [style*="color:#fff"],
  html[data-theme="light"] [style*="color:#EAECEF"],
  html[data-theme="light"] [style*="color:#F4F2EC"],
  html[data-theme="light"] [style*="color:#E5E1D6"] { color: #0F172A !important; }
  html[data-theme="light"] [style*="color:#E2BE78"],
  html[data-theme="light"] [style*="color: #E2BE78"] { color: #9A6700 !important; }
  html[data-theme="light"] [style*="color:#4ADE80"],
  html[data-theme="light"] [style*="color: #4ADE80"] { color: #047857 !important; }
  html[data-theme="light"] [style*="color:#FCA5A5"],
  html[data-theme="light"] [style*="color:#FECACA"],
  html[data-theme="light"] [style*="color:#F87171"] { color: #B91C1C !important; }
  html[data-theme="light"] [style*="color:#F59E0B"] { color: #B45309 !important; }
  html[data-theme="light"] [style*="border-bottom:1px solid rgba(255,255,255"],
  html[data-theme="light"] [style*="border-top:1px solid rgba(255,255,255"] { border-color: rgba(15, 23, 42, 0.10) !important; }
  html[data-theme="light"] [style*="background:#080A0F"],
  html[data-theme="light"] [style*="background:#0A0C12"],
  html[data-theme="light"] [style*="background:rgba(255,255,255,0.03)"] { background: #F1F5F9 !important; color: #1E293B !important; }
  html[data-theme="light"] pre.logs,
  html[data-theme="light"] .logs { background: #0F172A !important; color: #E2E8F0 !important; border-color: #1E293B !important; }

  /* Keep the queue and Studio handoff above detailed diagnostics. */
  .nav .nav-label { margin-top: 12px; }
  .nav .remote-link {
    display:flex; justify-content:space-between; text-decoration:none; padding:9px 12px;
    color:var(--ink-soft); font-size:12.8px; border-radius:9px;
  }
  .nav .remote-link:hover { background:var(--gold-soft); color:var(--ink); }
  .topbar-left { flex-wrap:wrap; }
  .shot-panel {
    display:grid; grid-template-columns: minmax(0, 1.65fr) minmax(220px, 1fr);
    gap:26px; align-items:center; background:var(--panel); border:1px solid var(--border);
    border-radius:var(--radius); padding:22px; overflow-wrap:anywhere;
  }
  .shot-panel h2 { margin:0; font-size:20px; letter-spacing:-.03em; }
  .shot-panel p { margin:9px 0 14px; font-size:13px; color:var(--ink-soft); line-height:1.55; }
  .shot-panel .route { border-left:1px solid var(--border); padding-left:24px; }
  .shot-panel .route h3 { margin:0; font-size:13px; color:var(--ink); }
  .shot-panel .route p { margin-bottom:0; }
  .shot-panel [hidden] { display:none; }
  .shot-title { display:flex; gap:9px; align-items:center; }
  #preflightCard summary { cursor:pointer; font-size:14px; font-weight:600; }
  #preflightCard summary .meta { font-weight:400; margin-left:8px; }
  #preflightCard > .row { margin:14px 0; }
  .table-scroll { overflow-x:auto; }
  .grid4 { grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr)); }
  .grid2 { grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr)); }
  .card, .stat, .active-box { min-width:0; overflow-wrap:anywhere; }
  :is(a,button,summary):focus-visible { outline:2px solid var(--gold); outline-offset:3px; }
  @media (max-width: 1030px) {
    .shot-panel { grid-template-columns:1fr; gap:18px; }
    .shot-panel .route { padding:14px 0 0; border-top:1px solid var(--border); border-left:0; }
  }
  @media (max-width: 920px) {
    aside { padding:12px 16px; flex-basis:auto; }
    aside .brand { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:0 0 9px; margin-bottom:6px; }
    aside .brand-row { gap:10px; }
    aside .brand-sub { margin-top:0; }
    aside .nav-label, .side-foot > .nav-label, #dualSub { display:none; }
    .nav { flex-direction:row; overflow-x:auto; padding:4px; }
    .nav button, .nav .remote-link { flex:0 0 auto; width:auto; gap:8px; }
    .side-foot { flex-direction:row; align-items:center; flex-wrap:wrap; padding-top:7px; }
    .side-foot .sync-chip { gap:8px; padding:6px; }
    .topbar { position:static; padding:10px 16px; }
    .content { padding:14px 16px 26px; }
    .shot-panel, .card { padding:16px; }
    .grid4 { grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
    .stat { padding:12px; }
    .stat strong { font-size:16px; }
    .stat .sub { font-size:11px; }
    .video-models { min-width:0; overflow-wrap:anywhere; }
    .video-models span { max-width:100%; }
  }
</style>
<script>
(function(){
  const t = localStorage.getItem('mt_theme') || 'light';
  document.documentElement.setAttribute('data-theme', t);
})();
</script>
</head>
<body>
<aside>
  <div>
    <div class="brand">
      <div class="brand-row">
        <div class="brand-mark">
          <div class="crest">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#E2BE78" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          </div>
          <h1>MovieTime</h1>
        </div>
        <span class="ver-pill" id="appVer">v2.0.0</span>
      </div>
      <div class="brand-sub" id="sideChip">Cinema GPU Render Node</div>
    </div>

    <div class="nav-label">Workspace</div>
    <nav class="nav" id="sideNav">
      <button class="active" onclick="switchView('overview', this)"><span>Overview</span><span class="cnt" id="cntJobs">0</span></button>
      <button onclick="switchView('wizard', this)"><span>Setup</span></button>
      <button onclick="switchView('gallery', this)"><span>Gallery</span><span class="cnt" id="cntMedia">0</span></button>
      <button onclick="switchView('models', this)"><span>Models</span><span class="cnt" id="cntModels">0</span></button>
      <button onclick="switchView('connection', this)"><span>Connections</span></button>
      <button onclick="switchView('debug', this)"><span>Diagnostics</span></button>
      <div class="nav-label">Studio tools</div>
      <a class="remote-link" href="/studio" id="sideEmbeddedStudioLink">Embedded Studio &amp; Fleet <span>→</span></a>
      <a class="remote-link" href="https://studio.chroniclesofarda.com/#director" target="_blank" rel="noopener noreferrer">Cloud Shot Director <span>→</span></a>
      <a class="remote-link" href="https://studio.chroniclesofarda.com/showdown" target="_blank" rel="noopener noreferrer" id="sideShowdownLink">Showdown Lab <span>→</span></a>
    </nav>
  </div>

  <div class="side-foot">
    <div class="row" style="justify-content:space-between;padding:0 4px 4px">
      <div class="nav-label" style="padding:0">Appearance</div>
      <div class="theme-switch" role="group" aria-label="Theme Switcher">
        <button id="sideLightBtn" onclick="setTheme('light')">Light</button>
        <button id="sideDarkBtn" onclick="setTheme('dark')">Dark</button>
      </div>
    </div>
    <div class="nav-label" style="padding:0 4px 2px">Connections</div>
    <a id="openLocalLink" rel="noopener noreferrer" target="_blank" class="sync-chip">
      <span><span class="dot" id="localDot"></span>Local Studio</span>
      <span class="meta" id="localMs">—</span>
    </a>
    <a id="openCloudLink" href="https://studio.chroniclesofarda.com" target="_blank" class="sync-chip">
      <span><span class="dot" id="cloudDot"></span>Cloud Studio</span>
      <span class="meta" id="cloudMs">—</span>
    </a>
    <div class="meta" style="padding:4px 6px;font-size:10.5px;color:var(--ink-muted)" id="dualSub">Checking connections…</div>
  </div>
</aside>

<div class="shell">
  <div class="topbar">
    <div class="topbar-left">
      <h2 id="viewHeading">Overview</h2>
      <span class="tag wait" id="stateBadge">CONNECTING</span>
    </div>
    <div class="row">
      <button class="btn ghost sm" onclick="openCmdPalette()" title="Quick Actions & Search (Cmd/Ctrl+K)">Quick actions</button>
      <button class="btn ghost sm" id="dlNavBtn" onclick="openDownloadsModal()" style="display:none">
        <span class="dot busy" style="margin-right:2px"></span>
        <span id="dlNavTxt">Downloads</span>
      </button>
      <button class="btn ghost sm" id="updateNavBtn" onclick="checkAndPromptUpdate()">
        <span id="updateNavDot" class="badge-dot" style="display:none"></span>
        <span id="updateNavTxt">Updates</span>
      </button>
      <button class="btn ghost sm" id="pauseBtn" onclick="togglePause()">Pause GPU</button>
      <button class="btn accent sm" onclick="loadGallery(); refresh();">Refresh</button>
    </div>
  </div>

  <div class="content">
    <!-- LIVE MODEL DOWNLOAD STATUS BAR (CLICKABLE -> OPENS LIVE DOWNLOADS MODAL) -->
    <div class="dl-bar" id="dlStatusBar" onclick="openDownloadsModal()" role="button" tabindex="0">
      <div class="dl-bar-top">
        <div class="row" style="gap:9px">
          <span class="dot busy"></span>
          <span class="tag gold">DOWNLOADING MODEL</span>
          <strong id="dlBarTitle" style="color:#FFF;font-size:13px">Preparing download...</strong>
        </div>
        <div class="row" style="gap:10px">
          <span class="meta" id="dlBarStats" style="font-family:ui-monospace,Consolas,monospace;color:#E2BE78">0%</span>
          <span class="btn ghost sm">Inspect Queue ↗</span>
        </div>
      </div>
      <div class="dl-track"><div class="dl-fill" id="dlBarFill" style="width:2%"></div></div>
      <div class="meta" id="dlBarFile" style="font-size:11.2px">Click this bar to inspect active files, throughput, cache location &amp; download history.</div>
    </div>

    <!-- AUTOMATIC UPDATE + WHAT'S NEW CHANGELOG BANNER -->
    <div class="update-banner" id="updateBanner">
      <div class="update-head">
        <div>
          <div class="update-title">
            <span class="tag gold" id="updatePill">UPDATE AVAILABLE</span>
            <span id="updateText">Checking for updates...</span>
          </div>
          <div class="meta" id="updateSub" style="margin-top:4px"></div>
        </div>
        <div class="row">
          <a id="releaseUrlBtn" href="https://github.com/pallefar/movietime-studio/releases" target="_blank" class="btn ghost sm" style="display:none">Release Notes ↗</a>
          <button class="btn accent sm" id="applyUpdateBtn" style="display:none" onclick="applyUpdateNow()">Update &amp; Restart</button>
          <button class="btn ghost sm" onclick="dismissUpdateBanner()">Hide</button>
        </div>
      </div>
      <ul class="whats-new-list" id="whatsNewList" style="display:none"></ul>
    </div>

    <!-- RECLAIMABLE / OVERSIZED CACHE DISK ALERT BANNER (e.g. 464 GB MiniMax-H3) -->
    <div id="reclaimBanner" class="guide-box" style="display:none;margin-bottom:18px;border-color:rgba(248,113,113,0.55);background:rgba(248,113,113,0.10)"></div>

    <!-- VIEW 1: OVERVIEW -->
    <section id="view-overview" class="view active">
      <div id="forgeWorld"></div>
      <section class="shot-panel" aria-labelledby="shotTitle">
        <div>
          <div class="shot-title">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 2 22 7v10l-10 5-10-5V7z M2 7l10 5 10-5 M12 12v10 M7 4.5l10 5"/>
            </svg>
            <h2 id="shotTitle">3D Studio</h2>
          </div>
          <p>Open a project in <strong>Director &amp; Storyboard → 3D Studio</strong>. Stage the shot, set the camera and export a preview. Review the take and send it to the timeline bin.</p>
          <div class="row">
            <a id="libraryLink" class="btn accent" target="_blank" rel="noopener noreferrer" hidden>Open project library <svg width="13" height="13" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8"/></svg></a>
            <button id="linkStudioBtn" class="btn ghost" onclick="switchView('connection', document.querySelectorAll('#sideNav button')[4])">Set up Studio</button>
            <span class="meta" id="libraryHost"></span>
          </div>
        </div>
        <div class="route">
          <div class="row"><h3>Local video model</h3><span class="tag wait" id="directorBadge">Checking</span></div>
          <p id="directorStatus">Checking this worker’s video model.</p>
        </div>
      </section>
      <div class="grid4">
        <div class="stat">
          <label id="memLabel">Unified GPU Memory</label>
          <strong id="vram">—</strong>
          <div class="bar"><div class="bar-fill" id="memBar"></div></div>
          <div class="sub" id="gpuSub">Detecting silicon...</div>
        </div>
        <div class="stat">
          <label id="tempLabel">Compute Engine</label>
          <strong id="temp">—</strong>
          <div class="sub" id="ssdSub">SSD &amp; RAM telemetry...</div>
        </div>
        <div class="stat">
          <label>Completed Renders</label>
          <strong id="jobs">0</strong>
          <div class="sub" id="uptimeSub">Uptime: 0m</div>
        </div>
        <div class="stat">
          <label>Node LAN Endpoint</label>
          <strong id="workerUrl" style="font-size:14.5px">—</strong>
          <div class="sub">Local LAN + Cloudflare Pull-Queue</div>
        </div>
      </div>

      <details class="card" id="preflightCard">
        <summary>System checks <span id="pfCount" class="meta">Checking…</span></summary>
        <div class="row">
          <span class="meta" id="pfCheckedAt">Checking on startup...</span>
          <button class="btn ghost sm" onclick="verifyAllModels()">Check again</button>
          <button class="btn ghost sm" onclick="runQuickGpuTest()">Run GPU test</button>
        </div>
        <div class="pf-grid" id="pfGrid">
          <div class="pf-item"><strong style="font-size:12px;color:#FFF">Running Startup Self-Check...</strong><div class="meta">Auditing GPU, Python deps (tiktoken/protobuf), FFmpeg &amp; model shards...</div></div>
        </div>
      </details>

      <div class="card">
        <h2>
          <span>Render monitor</span>
          <div class="row video-models">
            <span class="meta">Video: <code id="vidModel">—</code> <span id="vidStatus" class="tag wait">idle</span></span>
            <span class="meta">Image: <code id="imgModel">—</code> <span id="imgStatus" class="tag wait">idle</span></span>
          </div>
        </h2>
        <div class="active-box" id="activeBox">
          <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">
            <div id="activeThumbWrap" style="display:none;width:192px;aspect-ratio:16/9;border-radius:10px;overflow:hidden;border:1px solid var(--border-hi);background:#000;flex-shrink:0;position:relative">
              <img id="activeThumb" src="" alt="Active Render Frame" style="width:100%;height:100%;object-fit:cover;display:block" />
              <span id="activeThumbBadge" style="position:absolute;bottom:6px;left:6px;font-size:10px;font-weight:700;padding:2px 6px;border-radius:5px;background:rgba(10,12,18,0.82);color:#E2BE78;border:1px solid rgba(226,190,120,0.4)">LIVE</span>
            </div>
            <div style="flex:1;min-width:240px">
              <div class="row" style="justify-content:space-between;align-items:center">
                <div style="font-weight:700;font-size:14px;color:var(--ink)" id="activity">Initializing GPU Companion...</div>
                <span id="activeModelBadge" class="tag wait" style="display:none"></span>
              </div>
              <div class="meta" id="activePhase" style="margin-top:4px;font-weight:600;color:var(--gold)"></div>
              <div id="activeProgWrap" style="display:none;margin-top:8px">
                <div class="bar" style="height:8px;margin-top:0"><div class="bar-fill" id="activeProgBar" style="width:0%"></div></div>
                <div class="row" style="justify-content:space-between;margin-top:4px">
                  <span class="meta" id="activeStepMeta" style="font-family:ui-monospace,Consolas,monospace;font-size:11px"></span>
                  <span class="meta" id="activeSyncBadge" style="font-size:11px;color:var(--ok)"></span>
                </div>
              </div>
              <div class="meta" id="activePrompt" style="margin-top:6px;line-height:1.45"></div>
              <div class="row" id="activeLinksRow" style="margin-top:8px;display:none"></div>
              <div class="meta" id="errBox" style="margin-top:6px;color:var(--err)"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>
          <span>Recent renders</span>
          <button class="btn ghost sm" onclick="switchView('gallery', document.querySelectorAll('#sideNav button')[2])">Open gallery</button>
        </h2>
        <div class="table-scroll">        <table>
          <thead><tr><th>Time</th><th>Job</th><th>Type</th><th>Duration</th><th>Status</th><th>Direct Links</th></tr></thead>
          <tbody id="jobsTable"><tr><td colspan="6" class="meta">No renders in this session yet.</td></tr></tbody>
        </table></div>
      </div>
    </section>

    <!-- VIEW 1b: HARDWARE QUALITY-TIER MODEL PROVISIONER (WORKFLOWS ARE CHOSEN INSIDE MOVIETIME STUDIO!) -->
    <section id="view-wizard" class="view">
      <div class="card">
        <h2>
          <span>Hardware Quality-Tier Model Provisioner</span>
          <div class="row">
            <button class="btn ghost sm" onclick="verifyAllModels()">Verify All Tiers</button>
            <button class="btn accent sm" onclick="provisionTier('all')">Provision ALL Quality Tiers</button>
          </div>
        </h2>
        <div class="guide-box" style="margin-bottom:16px;border-color:rgba(226,190,120,0.35)">
          <strong style="color:#E2BE78">How Companion &amp; Studio Work Together:</strong>
          <span class="meta"> Creative workflows (Series, Explainers, Shorts, Feature Movies &amp; Mix-and-Match APIs like Kling, Seedance 2.5, ElevenLabs &amp; HeyGen) are chosen inside <strong>MovieTime Studio</strong>. Use this screen only to ensure your local GPU has every model &amp; Python package <strong>VERIFIED READY</strong> for each Quality Tier.</span>
        </div>
        <div class="grid2" id="compWizCards" style="margin-bottom:14px"></div>
        <div id="compWizStatus" class="meta" style="margin-top:8px;font-weight:600;color:#4ADE80"></div>
      </div>
    </section>

    <!-- VIEW 2: GENERATED MEDIA GALLERY -->
    <section id="view-gallery" class="view">
      <div class="card">
        <h2>
          <span>Cinema Media Gallery (Launchpad &amp; Workflow Labs)</span>
          <div class="row">
            <select id="galFilter" onchange="renderGallery()" style="padding:6px 11px;font-size:12px">
              <option value="launch">🚀 Ready for Launch (Book + Explainers + Shorts)</option>
              <option value="book_animation">📖 Book Animations (Full Masters)</option>
              <option value="explainer">🎙️ Explainers &amp; Documentaries</option>
              <option value="short">⚡ 9:16 Vertical Shorts</option>
              <option value="labs">🧪 Workflow Labs &amp; Test Outputs</option>
              <option value="shot">🎞️ 1080p Storyboard Shots</option>
              <option value="image">🎨 Thumbnails, Oil Plates &amp; Keyframes</option>
              <option value="all">All Generated Media</option>
            </select>
            <button class="btn ghost sm" onclick="loadGallery()">Refresh Vault</button>
          </div>
        </h2>
        <div class="meta" style="margin-bottom:16px">Play rendered MP4s inline or jump straight to local files and zero-egress Cloudflare R2 links.</div>
        <div class="gallery-grid" id="galleryGrid"><div class="meta">Scanning generated media...</div></div>
      </div>
    </section>

    <!-- VIEW 3: MODELS & ENGINES -->
    <section id="view-models" class="view">
      <div class="card">
        <h2>
          <span>Local AI Model Catalog, Integrity Audit &amp; Usage Guides</span>
          <div class="row">
            <button class="btn accent sm" onclick="verifyAllModels()">Deep Verify All Files &amp; Clean Temp Blobs</button>
            <button class="btn ghost sm" onclick="cleanCloudSyncedStorage(this)">Clean Cloud-Backed Files</button>
            <button class="btn ghost sm" onclick="openDownloadsModal()">Download Manager</button>
            <button class="btn ghost sm" onclick="preloadModels()">Pre-Load Active Models</button>
          </div>
        </h2>
        <div id="depAuditBox" class="guide-box" style="margin-bottom:14px;display:none"></div>
        <div id="verifySummaryBox" class="guide-box" style="margin-bottom:14px;display:none"></div>
        <div class="guide-box" style="margin-bottom:14px">
          <div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div style="flex:1;min-width:260px">
              <strong style="color:#FFF;font-size:12.6px">HuggingFace Access Token (for Gated Models like <code>FLUX.1-dev</code>)</strong>
              <div class="meta" id="hfTokStatus" style="margin-top:2px">Saved securely in <code>companion_secrets.json</code> (never synced to Git).</div>
              <div class="meta" id="hfDiagMsg" style="margin-top:4px;font-size:11.5px;display:none"></div>
            </div>
            <div class="row" style="gap:7px;flex-wrap:wrap">
              <a href="https://huggingface.co/black-forest-labs/FLUX.1-dev" target="_blank" class="btn ghost sm">1. Accept FLUX.1-dev License ↗</a>
              <a href="https://huggingface.co/settings/tokens/new?tokenType=read" target="_blank" class="btn ghost sm">2. Create Read Token ↗</a>
              <input id="hfTokInput" type="password" placeholder="hf_..." style="width:190px;padding:7px 10px;font-size:12px" />
              <button class="btn accent sm" onclick="saveHfToken()">Save &amp; Test Token</button>
              <button class="btn ghost sm" onclick="testHfAccess()">Test FLUX.1-dev Access</button>
            </div>
          </div>
        </div>
        <div class="meta" style="margin-bottom:12px">Every model runs a live <strong>7-point file &amp; dependency audit</strong>: required sub-components (<code>transformer</code>, <code>vae</code>, <code>text_encoder</code>, <code>image_encoder</code>, <code>voices</code>), <code>*.index.json</code> shard completeness, required companion repos (e.g. Gemma-3 text encoder, Vocos 24kHz vocoder), zero <code>.incomplete</code> blobs, Python packages &amp; pipeline support.</div>
        <div class="row" id="modelModFilter" style="gap:6px;margin-bottom:14px">
          <button class="btn accent sm" onclick="setModelFilter('all', this)">All Models</button>
          <button class="btn ghost sm" onclick="setModelFilter('t2i', this)">Text-to-Image (T2I)</button>
          <button class="btn ghost sm" onclick="setModelFilter('i2v', this)">Image-to-Video (I2V)</button>
          <button class="btn ghost sm" onclick="setModelFilter('t2v', this)">Text-to-Video (T2V)</button>
          <button class="btn ghost sm" onclick="setModelFilter('voice', this)">Voice / TTS</button>
          <button class="btn ghost sm" onclick="setModelFilter('audio', this)">Audio &amp; Subtitles</button>
        </div>
        <table>
          <thead><tr><th>Model, Sub-Files &amp; Best Use</th><th>Modality</th><th>Disk / Shards</th><th>Readiness</th><th>Action</th></tr></thead>
          <tbody id="modelsTable"><tr><td colspan="5" class="meta">Loading catalog...</td></tr></tbody>
        </table>
      </div>
    </section>

    <!-- VIEW 4: CONNECTION & CLOUD SYNC -->
    <section id="view-connection" class="view">
      <div class="card">
        <h2>
          <span>1-Click Cloud Studio Sign In (Zero Token Copy-Pasting)</span>
          <span class="tag gold" id="cloudAuthBadge">Email &amp; Password Pairing</span>
        </h2>
        <div class="meta" style="margin-bottom:14px">Sign in with your Cloud Studio admin email &amp; password — Companion securely pairs with <code>studio.chroniclesofarda.com</code> AND automatically learns your Mac's current LAN address.</div>
        <div class="grid2" style="margin-bottom:14px">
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
        <h2>Dual-Studio Network &amp; Hardware Profile</h2>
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
        <div class="meta" id="scanStatus" style="margin-top:10px;font-weight:600;color:var(--gold)"></div>
        <div class="meta" id="profileBox" style="margin-top:12px;padding:12px 14px;border-radius:10px;background:rgba(7,8,11,0.55);border:1px solid var(--border);display:none;line-height:1.6"></div>
      </div>
    </section>

    <!-- VIEW 5: DIAGNOSTICS & DEBUG -->
    <section id="view-debug" class="view">
      <div class="card">
        <h2>
          <span>Live Cloud Debug Bridge &amp; System Diagnostics</span>
          <div class="row">
            <button class="btn accent sm" onclick="pushDebugToCloud()">Push Deep Snapshot to Cloud Now</button>
            <a href="https://studio.chroniclesofarda.com" target="_blank" class="btn ghost sm">Open Cloud Debug Hub ↗</a>
            <button class="btn ghost sm" onclick="loadDebug()">Run Local Diagnostics</button>
            <button class="btn ghost sm" onclick="copyDebugBundle()">Copy Debug JSON</button>
          </div>
        </h2>
        <div id="debugBridgeBanner" class="guide-box" style="margin-bottom:12px;border-color:rgba(34,197,94,0.34)">
          <strong style="color:#4ADE80">✓ Cloud Debug Bridge Active</strong> <span class="meta">· Automatically streaming sanitized logs, errors, disk alerts &amp; model verification telemetry to <code>studio.chroniclesofarda.com</code> (Debug Hub) on every 8s heartbeat — supports remote diagnostics, verification &amp; 1-click fixes.</span>
        </div>
        <div class="kv-grid" id="debugGrid">
          <div class="kv"><div class="k">Status</div><div class="v">Loading diagnostics...</div></div>
        </div>
      </div>

      <div class="card">
        <h2>Live Activity &amp; Console Stream</h2>
        <div class="logs" id="logs">Waiting for events...</div>
      </div>

      <div class="card">
        <h2>Raw /diagnostics JSON Payload</h2>
        <pre class="logs" id="rawJson" style="height:190px">Click Run Diagnostics to inspect full JSON...</pre>
      </div>
    </section>
  </div>
</div>

<!-- LIVE DOWNLOADS INSPECTOR MODAL -->
<div class="modal-back" id="dlModal" onclick="if(event.target===this)closeDownloadsModal()">
  <div class="modal-box">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div>
        <span class="tag gold">LIVE DOWNLOAD TELEMETRY</span>
        <h2 style="margin:6px 0 0;font-size:18px;color:#FFF">Active &amp; Recent Model Downloads</h2>
      </div>
      <button class="btn ghost sm" onclick="closeDownloadsModal()">Close ✕</button>
    </div>
    <div id="dlModalBody" style="display:flex;flex-direction:column;gap:12px">
      <div class="meta">No active downloads right now.</div>
    </div>
  </div>
</div>

<!-- MODEL DETAILS & HOW-TO-USE GUIDE MODAL -->
<div class="modal-back" id="modelDetailModal" onclick="if(event.target===this)closeModelDetailModal()">
  <div class="modal-box">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div>
        <span class="tag gold" id="mdTierTag">MODEL GUIDE</span>
        <h2 id="mdTitle" style="margin:6px 0 0;font-size:18px;color:#FFF">Model Details</h2>
        <div class="meta" style="margin-top:4px"><code id="mdRepoId"></code></div>
      </div>
      <button class="btn ghost sm" onclick="closeModelDetailModal()">Close ✕</button>
    </div>
    <div id="mdBody" style="display:flex;flex-direction:column;gap:12px"></div>
  </div>
</div>

<!-- COMMAND PALETTE (Cmd/Ctrl+K) -->
<div class="modal-back" id="cmdModal" onclick="if(event.target===this)closeCmdPalette()">
  <div class="modal-box" style="max-width:560px">
    <div class="row" style="justify-content:space-between;margin-bottom:10px">
      <strong style="color:#E2BE78;font-size:12px;letter-spacing:0.08em;text-transform:uppercase">Quick Command Palette</strong>
      <kbd>ESC</kbd>
    </div>
    <input id="cmdSearch" oninput="filterCmdPalette()" placeholder="Type a command (Verify Models, Install tiktoken, Gallery, Downloads, Cloud Studio)..." style="width:100%" />
    <div class="cmd-list" id="cmdList"></div>
  </div>
</div>

<!-- CINEMA LIGHTBOX MODAL -->
<div class="modal-back" id="lightboxModal" onclick="if(event.target===this)closeLightbox()">
  <div class="modal-box" style="max-width:960px">
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <strong id="lbTitle" style="color:#FFF;font-size:15px">Preview</strong>
      <div class="row">
        <a id="lbOpenBtn" href="#" target="_blank" class="btn ghost sm">Open Raw ↗</a>
        <button class="btn ghost sm" onclick="closeLightbox()">Close ✕</button>
      </div>
    </div>
    <div id="lbMedia" style="background:#050608;border-radius:12px;overflow:hidden;display:flex;align-items:center;justify-content:center;max-height:70vh"></div>
  </div>
</div>

<div class="toast-wrap" id="toastWrap"></div>

<script>
let paused = false;
let lastHealth = null;
let lastDebug = null;
let allGallery = [];
let updateBannerDismissed = false;
let selectedCompWf = 'series';
let activeModelModFilter = 'all';
function setModelFilter(mod, btn) {
  activeModelModFilter = mod;
  document.querySelectorAll('#modelModFilter button').forEach(b => { b.className = 'btn ghost sm'; });
  if (btn) btn.className = 'btn accent sm';
  _csig['models'] = '';
  if (lastHealth) renderModelsTable(lastHealth.models || []);
}
function modalityMatches(m, flt) {
  if (flt === 'all') return true;
  const mod = m.modality || m.kind || '';
  if (flt === 'i2v') return mod === 'i2v' || mod === 'i2v_t2v';
  if (flt === 't2v') return mod === 't2v' || mod === 'i2v_t2v';
  return mod === flt;
}
function modalityBadgeHtml(m) {
  const mod = m.modality || m.kind || '';
  const lbl = m.modalityLabel || mod.toUpperCase();
  const cls = mod === 'voice' ? 'ok' : (mod === 'audio' ? 'gold' : (mod === 't2v' ? 'run' : (mod === 'i2v' || mod === 'i2v_t2v' ? 'gold' : 'wait')));
  return `<span class="tag ${cls}">${escHtml(lbl)}</span>`;
}
const _csig = {};
function setCompIfChanged(k, sig, fn) {
  if (_csig[k] === sig) return;
  _csig[k] = sig;
  fn();
}

const VIEW_TITLES = {
  overview: 'Overview',
  wizard: 'Hardware Quality-Tier Model Provisioner',
  gallery: 'Cinema Media Gallery',
  models: 'AI Models & Compute Engines',
  connection: 'Dual Studio & Cloud Sync',
  debug: 'Diagnostics & Debug Inspector',
};

const COMP_WFS = [
  { id: 'series', name: '1. Daily Animated Series', badge: 'Series Fast', desc: 'Chapter-by-chapter Silmarillion renders using native LTX-2.3 MLX / LTX Distilled + Z-Image-Turbo.' },
  { id: 'shorts', name: '2. Viral Shorts & Explainers', badge: 'Zero-GPU CPU', desc: 'High-CTR 1080p documentaries, Elvish Shorts & EN/ES/PT-BR dubs with -14 LUFS sidechain audio.' },
  { id: 'cinema', name: '3. Phase 3 Feature Movie', badge: 'Cinema Tier', desc: 'Wan 2.1 14B 720p I2V + HunyuanVideo 13B T2V + FLUX.1-dev with 3-tier VRAM/RAM/NVMe SSD streaming.' },
  { id: 'podcast', name: '4. Podcast & 5-Hr Sleep', badge: 'Cloudflare R2', desc: 'Zero-egress Spotify/Apple RSS + 5-Hour Sleep Marathons + 9-platform syndication.' },
];

function escHtml(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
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

function renderUpdateBanner(info, forceOpen) {
  const banner = document.getElementById('updateBanner');
  const pill = document.getElementById('updatePill');
  const txt = document.getElementById('updateText');
  const sub = document.getElementById('updateSub');
  const btn = document.getElementById('applyUpdateBtn');
  const relBtn = document.getElementById('releaseUrlBtn');
  const list = document.getElementById('whatsNewList');
  const navDot = document.getElementById('updateNavDot');
  const navTxt = document.getElementById('updateNavTxt');

  if (!info || !info.ok) return;
  const avail = Boolean(info.updateAvailable);
  navDot.style.display = avail ? 'inline-block' : 'none';
  navTxt.textContent = avail ? `Update Ready: v${info.latestVersion}` : `v${info.currentVersion} · What's New`;

  if (!forceOpen && (!avail || updateBannerDismissed)) return;

  banner.classList.add('show');
  pill.className = avail ? 'tag run' : 'tag ok';
  pill.textContent = avail ? `NEW UPDATE · v${info.latestVersion}` : `UP TO DATE · v${info.currentVersion}`;
  txt.textContent = info.releaseTitle || (avail ? `MovieTime GPU Companion v${info.latestVersion} is ready` : `Running latest MovieTime GPU Companion v${info.currentVersion}`);
  sub.textContent = avail
    ? `Installed: v${info.currentVersion} → Latest: v${info.latestVersion} (source: ${info.source}) · Your models & settings are preserved automatically.`
    : `Checked via ${info.source}. You can review what's new below or force re-sync files.`;

  btn.style.display = 'inline-flex';
  btn.textContent = avail ? `Update to v${info.latestVersion} & Restart` : 'Re-Sync Latest & Restart';
  if (info.releaseUrl) {
    relBtn.href = info.releaseUrl;
    relBtn.style.display = 'inline-flex';
  }
  const bullets = (info.changelogBullets && info.changelogBullets.length)
    ? info.changelogBullets
    : (lastHealth?.localChangelog || []);
  if (bullets.length) {
    list.innerHTML = bullets.map(b => `<li>${escHtml(b)}</li>`).join('');
    list.style.display = 'block';
  } else {
    list.style.display = 'none';
  }
}

function dismissUpdateBanner() {
  updateBannerDismissed = true;
  document.getElementById('updateBanner').classList.remove('show');
}

function renderCompWizard(d) {
  const wrap = document.getElementById('compWizCards');
  if (!wrap || !d) return;
  const tiers = Array.isArray(d.qualityTiers) ? d.qualityTiers : [];
  if (!tiers.length) { wrap.innerHTML = '<div class="meta">Loading hardware quality tiers...</div>'; return; }
  wrap.innerHTML = tiers.map(t => {
    const statusTag = t.allReady
      ? '<span class="tag ok">ALL READY (' + t.readyCount + '/' + t.totalCount + ')</span>'
      : '<span class="tag run">' + t.readyCount + '/' + t.totalCount + ' READY · ' + t.missingGb + ' GB TO INSTALL</span>';
    const modRows = (t.models || []).map(m => {
      const mTag = m.verifiedReady
        ? '<span class="tag ok">VERIFIED</span>'
        : (m.downloading
            ? '<span class="tag run">DL...</span>'
            : (m.state === 'partial'
                ? `<span class="tag err">${escHtml(m.label || 'MISSING FILES')}</span>`
                : (m.state === 'needs_deps'
                    ? '<span class="tag run">NEEDS DEPS</span>'
                    : '<span class="tag wait">' + m.sizeGb + ' GB</span>')));
      return `<div class="row" style="justify-content:space-between;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06)">
        <div><div class="row" style="gap:6px"><strong style="color:#FFF;font-size:12px">${escHtml(m.name)}</strong>${modalityBadgeHtml(m)}</div><div class="meta"><code>${escHtml(m.id)}</code>${m.missingFilesCount && m.state === 'partial' ? ' · <span style="color:#FCA5A5">' + m.missingFilesCount + ' missing file(s)/companion(s)</span>' : ''}</div></div>
        ${mTag}
      </div>`;
    }).join('');
    const depsAllOk = Boolean(d.dependencyAudit && d.dependencyAudit.ok);
    const btn = t.allReady
      ? `<span class="tag ok" style="padding:6px 12px">✓ Ready for MovieTime Studio Jobs</span>`
      : `<button class="btn accent sm" onclick="provisionTier('${t.id}')">${depsAllOk ? 'Download Missing Models' : 'Provision Missing Models &amp; Deps'} (${t.missingGb} GB)</button>`;
    return `<div class="guide-box" style="${t.allReady ? 'border-color:rgba(34,197,94,0.38)' : 'border-color:rgba(226,190,120,0.3)'}">
      <div class="row" style="justify-content:space-between;margin-bottom:6px">
        <strong style="color:#FFF;font-size:14px">${escHtml(t.name)}</strong>
        ${statusTag}
      </div>
      <div class="meta" style="margin-bottom:10px"><span class="tag gold" style="margin-right:6px">${escHtml(t.badge)}</span>${escHtml(t.desc)}</div>
      <div style="margin-bottom:12px">${modRows}</div>
      <div class="row" style="justify-content:flex-end">${btn}</div>
    </div>`;
  }).join('');
}

async function provisionTier(tierId) {
  const st = document.getElementById('compWizStatus');
  if (st) st.textContent = 'Provisioning missing models & verifying Python packages...';
  showToast('Provisioning Quality Tier (' + tierId + ') — watch live download bar above!');
  const r = await fetch('/tiers/provision', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ tierId, installDeps: true }),
  });
  const d = await r.json();
  if (st) st.textContent = `Queued ${(d.queuedDownloads || []).length} download(s) · Already verified: ${(d.alreadyReady || []).length}`;
  if ((d.queuedDownloads || []).length) openDownloadsModal();
  refresh();
}

function fmtEta(sec) {
  if (sec == null || !isFinite(sec) || sec <= 0) return 'Calculating...';
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return m >= 60 ? `${Math.floor(m/60)}h ${m%60}m` : (m ? `${m}m ${s}s` : `${s}s`);
}

function renderDownloadTelemetry(d) {
  const active = Array.isArray(d.activeDownloads) ? d.activeDownloads : [];
  const resumable = Array.isArray(d.resumableDownloads) ? d.resumableDownloads : [];
  const hist = Array.isArray(d.downloadHistory) ? d.downloadHistory : [];
  const bar = document.getElementById('dlStatusBar');
  const navBtn = document.getElementById('dlNavBtn');
  const navTxt = document.getElementById('dlNavTxt');

  if (active.length) {
    bar.classList.add('show');
    navBtn.style.display = 'inline-flex';
    const primary = active[0];
    const avgPct = Math.round(active.reduce((a, x) => a + (x.percent || 0), 0) / active.length);
    const stallNote = (primary.stalledSec && primary.stalledSec >= 20)
      ? ` · STALLED ${primary.stalledSec}s (auto-resume at ${primary.stallTimeoutSec || 120}s)`
      : ` · Attempt ${primary.attempt || 1}/${primary.maxAttempts || 8} · Auto-Resume ON`;
    document.getElementById('dlBarTitle').textContent = active.length > 1
      ? `${primary.name} (+${active.length - 1} more downloading)`
      : primary.name;
    document.getElementById('dlBarStats').textContent =
      `${primary.percent || 0}% · ${primary.downloadedGb || 0} / ${primary.totalGb || '?'} GB · ${primary.speedMbps || 0} MB/s · ETA ${fmtEta(primary.etaSec)}`;
    document.getElementById('dlBarFill').style.width = Math.max(2, Math.min(100, primary.percent || 2)) + '%';
    document.getElementById('dlBarFile').textContent =
      `File: ${primary.currentFile || 'Streaming shards...'}${stallNote} · Click bar to inspect / Force Resume ↗`;
    navTxt.textContent = `Downloading (${avgPct}%)`;
  } else if (resumable.length) {
    bar.classList.remove('show');
    navBtn.style.display = 'inline-flex';
    navTxt.textContent = `Resume (${resumable.length})`;
  } else {
    bar.classList.remove('show');
    if (hist.length) {
      navBtn.style.display = 'inline-flex';
      navTxt.textContent = `Downloads (${hist.length})`;
    } else {
      navBtn.style.display = 'none';
    }
  }

  if (document.getElementById('dlModal').classList.contains('show')) {
    renderDownloadsModalBody(d);
  }
}

async function forceResumeDownload(modelId) {
  showToast('Resuming ' + (modelId ? modelId.split('/').pop() : 'all interrupted downloads') + ' from exact byte offset...');
  await fetch('/models/download/resume', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(modelId ? { modelId } : { all: true }),
  });
  refresh();
}

async function pauseDownload(modelId) {
  showToast('Pausing ' + modelId.split('/').pop() + ' (keeping partial weights on disk for resume)...');
  await fetch('/models/download/cancel', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ modelId }),
  });
  refresh();
}

function openDownloadsModal() {
  document.getElementById('dlModal').classList.add('show');
  if (lastHealth) renderDownloadsModalBody(lastHealth);
}
function closeDownloadsModal() {
  document.getElementById('dlModal').classList.remove('show');
}

function renderDownloadsModalBody(d) {
  const active = Array.isArray(d.activeDownloads) ? d.activeDownloads : [];
  const resumable = Array.isArray(d.resumableDownloads) ? d.resumableDownloads : [];
  const rawHist = Array.isArray(d.downloadHistory) ? d.downloadHistory : [];
  const activeIds = new Set(active.map(a => String(a.modelId || '').toLowerCase()));
  const readyIds = new Set((d.models || []).filter(m => m.verifiedReady || (m.readiness && (m.readiness.state === 'ready' || m.readiness.state === 'needs_deps'))).map(m => String(m.id || '').toLowerCase()));
  const dedupMap = new Map();
  for (const h of rawHist) {
    const key = String(h.modelId || h.name || '').toLowerCase();
    if (!key) continue;
    const isOk = String(h.status || '').toLowerCase() === 'completed';
    if (!isOk && (activeIds.has(key) || readyIds.has(key))) continue;
    const prev = dedupMap.get(key);
    if (!prev || (isOk && String(prev.status || '').toLowerCase() !== 'completed')) {
      dedupMap.set(key, h);
    }
  }
  const hist = Array.from(dedupMap.values());
  const body = document.getElementById('dlModalBody');
  let html = '';

  if (active.length) {
    html += active.map(x => {
      const stalledBadge = (x.stalledSec && x.stalledSec >= 20)
        ? `<span class="tag err">STALLED ${x.stalledSec}s · AUTO-RESUME AT ${x.stallTimeoutSec || 120}s</span>`
        : `<span class="tag ok">AUTO-RESUME ON · ATTEMPT ${x.attempt || 1}/${x.maxAttempts || 8}</span>`;
      return `
      <div class="guide-box" style="border-color:rgba(245,158,11,0.45)">
        <div class="row" style="justify-content:space-between;margin-bottom:6px">
          <strong style="color:#FFF;font-size:13.5px">${escHtml(x.name)}</strong>
          <span class="row" style="gap:6px">${stalledBadge}<span class="tag run">${x.percent || 0}% · ${x.speedMbps || 0} MB/s</span></span>
        </div>
        <div class="meta" style="margin-bottom:8px"><code>${escHtml(x.modelId)}</code> · Source: ${escHtml(x.source || 'Companion')}${x.transport ? ' · <span style="color:#E2BE78">' + escHtml(x.transport) + '</span>' : ''}${x.resumes ? ' · Auto-resumes: <strong>' + x.resumes + '</strong>' : ''}</div>
        <div class="dl-track" style="margin-bottom:8px"><div class="dl-fill" style="width:${Math.max(2, x.percent || 2)}%"></div></div>
        <div class="kv-grid" style="margin-top:8px">
          <div class="kv"><div class="k">Transferred</div><div class="v">${x.downloadedGb || 0} / ${x.totalGb || '?'} GB</div></div>
          <div class="kv"><div class="k">Speed &amp; ETA</div><div class="v">${x.speedMbps || 0} MB/s · ${fmtEta(x.etaSec)}</div></div>
          <div class="kv"><div class="k">Active File / Watchdog</div><div class="v" style="font-size:11px">${escHtml(x.currentFile || 'Streaming...')}</div></div>
          <div class="kv"><div class="k">Files / Elapsed</div><div class="v">${x.filesDone || 0}${x.filesTotal ? ' / ' + x.filesTotal : ''} files · ${Math.round(x.elapsedSec || 0)}s</div></div>
        </div>
        <div class="row" style="justify-content:space-between;margin-top:10px">
          <span class="meta" style="font-size:10.8px">Path: <code>${escHtml(x.cachePath || '')}</code></span>
          <div class="row" style="gap:6px">
            <button class="btn accent sm" onclick="forceResumeDownload('${escHtml(x.modelId)}')">Force Restart / Resume</button>
            <button class="btn ghost sm" onclick="pauseDownload('${escHtml(x.modelId)}')">Pause (Keep Bytes)</button>
          </div>
        </div>
      </div>`;
    }).join('');
  } else {
    html += `<div class="guide-box"><strong style="color:#FFF">No active model downloads right now.</strong><div class="meta" style="margin-top:4px">All downloads run in an isolated crash-proof &amp; stall-detecting process — if your Wi-Fi stalls (120s) or the app restarts, downloads resume automatically from the exact byte offset!</div></div>`;
  }

  if (resumable.length) {
    html += `<div class="guide-box" style="border-color:rgba(226,190,120,0.48);background:rgba(226,190,120,0.06)">
      <div class="row" style="justify-content:space-between;margin-bottom:8px">
        <strong style="color:#E2BE78;font-size:12.8px">Interrupted / Paused Downloads Ready to Resume (${resumable.length})</strong>
        <button class="btn accent sm" onclick="forceResumeDownload('')">Resume All Interrupted</button>
      </div>` +
      resumable.map(r => `
        <div class="row" style="justify-content:space-between;padding:7px 0;border-top:1px solid rgba(255,255,255,0.07)">
          <div>
            <strong style="color:#FFF;font-size:12.2px">${escHtml(r.name)}</strong>
            <div class="meta"><code>${escHtml(r.modelId)}</code> · ${r.downloadedGb || 0}/${r.totalGb || '?'} GB saved · <span class="tag run">${escHtml(r.status)}</span></div>
            ${r.lastError ? `<div class="meta" style="color:#FCA5A5;font-size:10.6px;margin-top:2px">${escHtml(r.lastError)}</div>` : ''}
          </div>
          <button class="btn accent sm" onclick="forceResumeDownload('${escHtml(r.modelId)}')">Resume ↗</button>
        </div>`).join('') + `</div>`;
  }

  if (hist.length) {
    html += `<div style="margin-top:6px"><label class="fld">Recent Completed / Failed Downloads (This Session)</label>` +
      hist.map(h => `
        <div class="guide-box" style="margin-top:8px;padding:10px 13px">
          <div class="row" style="justify-content:space-between">
            <strong style="color:#FFF;font-size:12.5px">${escHtml(h.name)}</strong>
            <span class="tag ${h.status === 'completed' ? 'ok' : 'err'}">${escHtml(h.status)}</span>
          </div>
          <div class="meta" style="margin-top:4px">${h.downloadedGb || 0} GB · ${h.elapsedSec || 0}s · avg ${h.speedMbps || 0} MB/s · finished ${escHtml(h.finishedAt || '')}${h.error ? ' · ' + escHtml(h.error) : ''}</div>
        </div>
      `).join('') + `</div>`;
  }
  body.innerHTML = html;
}

function openModelDetailModal(idx) {
  const m = (lastHealth?.models || [])[idx];
  if (!m) return;
  document.getElementById('mdTierTag').textContent = (m.usageTag || m.tier || 'AI MODEL').toUpperCase();
  document.getElementById('mdTitle').textContent = m.name;
  document.getElementById('mdRepoId').textContent = m.id;

  const rd = m.readiness || {};
  const statusTagHtml = m.active
    ? '<span class="tag ok">ACTIVE ENGINE</span>'
    : (m.downloading
        ? '<span class="tag run">DOWNLOADING NOW</span>'
        : (rd.state === 'partial'
            ? '<span class="tag err">INCOMPLETE / PARTIAL</span>'
            : (rd.state === 'needs_deps'
                ? '<span class="tag run">' + escHtml(rd.label || 'NEEDS PACKAGES') + '</span>'
                : (m.verifiedReady ? '<span class="tag ok">VERIFIED READY</span>' : '<span class="tag wait">NOT DOWNLOADED YET</span>'))));

  const diskStr = m.diskSizeGb > 0
    ? `${m.diskSizeGb} GB on disk (${m.weightFiles || 0} weights · ${m.nbFiles || '—'} files${m.incompleteFiles ? ' · ' + m.incompleteFiles + ' incomplete!' : ''}${m.lastModified ? ' · ' + m.lastModified : ''})`
    : `~${m.sizeGb} GB download size (not cached yet)`;

  const issuesHtml = (rd.issues && rd.issues.length)
    ? `<div class="guide-box" style="border-color:rgba(248,113,113,0.45);background:rgba(248,113,113,0.08)">
        <div style="font-weight:700;color:#FCA5A5;margin-bottom:5px;font-size:12px;text-transform:uppercase">Missing Files / Integrity Issues Found</div>
        <ul style="margin:0;padding-left:18px;color:#FECACA;font-size:12.4px">${rd.issues.map(i => `<li>${escHtml(i)}</li>`).join('')}</ul>
       </div>`
    : (m.verifiedReady ? `<div class="guide-box" style="border-color:rgba(34,197,94,0.38);background:rgba(34,197,94,0.07)"><strong style="color:#4ADE80">8-Point Deep File Verification Passed</strong> <span class="meta">· Pipeline: <code>${escHtml(rd.pipelineClass || 'Ready')}</code> · Every <code>model_index.json</code> component, weight shard manifest, <code>.safetensors</code> binary header, companion repo &amp; package verified intact on disk.</span></div>` : '');

  const comps = Array.isArray(rd.components) ? rd.components : [];
  const compPills = comps.length
    ? `<div class="guide-box"><div style="font-weight:700;color:#E2BE78;margin-bottom:7px;font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em">Required Model Sub-Files &amp; Components (${comps.filter(c => c.ok).length}/${comps.length})</div><div class="row" style="gap:6px">${comps.map(c => `<span class="tag ${c.ok ? 'ok' : 'err'}">${c.ok ? '✓' : '✗'} ${escHtml(c.name)}${c.ok && c.sizeGb > 0 ? ' (' + c.sizeGb + ' GB · ' + (c.fileCount || 1) + 'f)' : (c.ok && c.fileCount ? ' (' + c.fileCount + 'f)' : '')}</span>`).join('')}</div>${rd.shardsExpected ? `<div class="meta" style="margin-top:8px">Shard Manifest: <strong style="color:${(rd.missingShards||[]).length ? '#FCA5A5' : '#4ADE80'}">${rd.shardsPresent || 0}/${rd.shardsExpected} shards verified</strong>${rd.safetensorsVerified ? ' · <strong style="color:#4ADE80">✓ Safetensors headers valid</strong>' : ''}</div>` : (rd.safetensorsVerified ? `<div class="meta" style="margin-top:8px"><strong style="color:#4ADE80">✓ All ${m.weightFiles || 0} weight file header(s) verified intact</strong></div>` : '')}</div>`
    : '';

  const companions = Array.isArray(rd.companions) ? rd.companions : [];
  const companionHtml = companions.length
    ? `<div class="guide-box" style="border-color:rgba(226,190,120,0.34)"><div style="font-weight:700;color:#E2BE78;margin-bottom:7px;font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em">Required Companion / Auxiliary Model Repos (Auto-Downloaded Together)</div>${companions.map(cp => `<div class="row" style="justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.06)"><div><code style="color:#FFF">${escHtml(cp.id)}</code><div class="meta">${escHtml(cp.role)} · ${cp.diskSizeGb > 0 ? (cp.diskSizeGb + ' GB on disk') : ('~' + cp.sizeGb + ' GB')}</div></div><span class="tag ${cp.ok ? 'ok' : 'err'}">${cp.ok ? '✓ VERIFIED' : '✗ MISSING'}</span></div>`).join('')}</div>`
    : '';

  const deleteBtn = (m.diskSizeGb > 0 && !m.downloading)
    ? `<button class="btn ghost sm" style="color:#F87171;border-color:rgba(248,113,113,0.4)" onclick="deleteModelCache('${escHtml(m.id)}', ${m.diskSizeGb}, this)">Delete Cache (Free ${m.diskSizeGb} GB)</button>`
    : '';

  let actionBtns = '';
  if (m.downloading) {
    actionBtns = `<button class="btn accent" onclick="closeModelDetailModal();openDownloadsModal()">Watch Live Download Progress ↗</button>`;
  } else if (rd.state === 'needs_deps') {
    actionBtns = `${deleteBtn}<button class="btn ember" onclick="installMissingDeps(true);closeModelDetailModal()">Install / Upgrade Missing Packages Now</button>`;
  } else if (rd.state === 'partial') {
    actionBtns = `${deleteBtn}<button class="btn ember" onclick="downloadModel('${m.id}');closeModelDetailModal();openDownloadsModal()">Fetch Missing Files &amp; Companions</button>`;
  } else if (m.active) {
    actionBtns = `${deleteBtn}<span class="tag ok" style="padding:7px 12px">Currently Active for ${escHtml(m.modalityLabel || m.kind.toUpperCase())}</span>`;
  } else if (m.verifiedReady || m.downloaded) {
    actionBtns = `${deleteBtn}<button class="btn accent" onclick="selectModel('${m.kind}','${m.id}');closeModelDetailModal()">Activate This Model Now</button>`;
  } else {
    actionBtns = `<button class="btn accent" onclick="downloadModel('${m.id}');closeModelDetailModal();openDownloadsModal()">Download All Required Files (~${m.sizeGb} GB)</button>`;
  }

  document.getElementById('mdBody').innerHTML = `
    <div class="row" style="justify-content:space-between">${statusTagHtml}<span class="row" style="gap:6px">${modalityBadgeHtml(m)}<span class="meta">Tier: <strong style="color:#E2BE78">${escHtml(m.tier)}</strong></span></span></div>
    ${issuesHtml}
    ${compPills}
    ${companionHtml}
    <div class="kv-grid">
      <div class="kv"><div class="k">Disk &amp; Cache Status</div><div class="v">${escHtml(diskStr)}</div></div>
      <div class="kv"><div class="k">Memory &amp; Offload Tier</div><div class="v">${m.vramGb} GB VRAM · ${escHtml(m.offload || 'auto')}</div></div>
      <div class="kv"><div class="k">Estimated Speed</div><div class="v">${escHtml(m.speedEstimate || 'Hardware optimized')}</div></div>
      <div class="kv"><div class="k">Recommended Settings</div><div class="v">${escHtml(m.recommendedSettings || 'Auto-configured')}</div></div>
    </div>
    <div class="guide-box">
      <div style="font-weight:700;color:#E2BE78;margin-bottom:5px;font-size:12px;text-transform:uppercase;letter-spacing:0.06em">Best Used For</div>
      <div style="color:#FFF;font-size:13px">${escHtml(m.bestFor || 'General cinematic AI generation inside MovieTime Studio.')}</div>
    </div>
    <div class="guide-box" style="border-color:rgba(226,190,120,0.32)">
      <div style="font-weight:700;color:#4ADE80;margin-bottom:5px;font-size:12px;text-transform:uppercase;letter-spacing:0.06em">How to Use It in MovieTime Studio</div>
      <div style="color:#EAECEF;font-size:13px">${escHtml(m.howToUse || 'Click Activate, then dispatch a render job from Local Studio or Cloud Studio.')}</div>
    </div>
    <div class="meta" style="font-size:11px">Local Cache Path: <code>${escHtml(m.cachePath || '')}</code></div>
    <div class="row" style="justify-content:flex-end;margin-top:4px">${actionBtns}</div>
  `;
  document.getElementById('modelDetailModal').classList.add('show');
}
function closeModelDetailModal() {
  document.getElementById('modelDetailModal').classList.remove('show');
}

function studioBase(raw) {
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    url.search = '';
    url.hash = '';
    url.pathname = url.pathname.replace(/\/+$/, '') + '/';
    return url;
  } catch { return null; }
}

function updateStudioPanel(d) {
  const local = studioBase(d.studioUrl);
  const link = document.getElementById('libraryLink');
  const side = document.getElementById('openLocalLink');
  link.hidden = !local;
  document.getElementById('linkStudioBtn').hidden = !!local;
  if (local) {
    side.href = local.href;
    link.href = local.href + '#library';
  } else {
    side.removeAttribute('href');
    link.removeAttribute('href');
  }
  document.getElementById('libraryHost').textContent = local
    ? local.host + (d.studioConnected ? '' : ' · Connection unconfirmed')
    : 'Add a local Studio address in Connections.';

  const video = d.directorVideo;
  const badge = document.getElementById('directorBadge');
  const ready = video?.ready && video?.imageToVideo;
  badge.className = ready && !d.paused && !d.busy ? 'tag ok' : 'tag wait';
  badge.textContent = !video ? 'Unknown' : d.paused ? 'Paused' : d.busy ? 'Busy' : ready ? 'Ready' : 'Unavailable';
  const info = document.getElementById('directorStatus');
  if (!video) {
    info.textContent = 'This worker hasn’t reported its video capabilities.';
    return;
  }
  const model = [video.model, video.engine].filter(Boolean).join(' · ');
  const adapters = video.loras?.length ? ' · ' + video.loras.length + (video.loras.length === 1 ? ' LoRA file' : ' LoRA files') : '';
  info.textContent = [model + adapters, !ready && (video.reason || 'Choose a compatible image-to-video model in Models.')].filter(Boolean).join(' — ');
}

async function refresh() {
  try {
    const r = await fetch('/health', { cache: 'no-store' });
    if (!r.ok) throw new Error('Worker unavailable');
    const d = await r.json();
    updateStudioPanel(d);
    lastHealth = d;
    paused = d.paused;

    document.getElementById('appVer').textContent = 'v' + (d.version || '2.0.0');
    document.getElementById('sideChip').textContent = d.workerName || d.gpuName;
    document.getElementById('cntJobs').textContent = d.jobsCompleted || 0;
    document.getElementById('cntModels').textContent = (d.models || []).filter(m => m.downloaded).length;

    const sb = document.getElementById('stateBadge');
    if (d.paused) { sb.className = 'tag wait'; sb.textContent = 'PAUSED'; }
    else if (d.busy) { sb.className = 'tag run'; sb.textContent = `RENDERING (${d.activeJobElapsedSec}s)`; }
    else { sb.className = 'tag ok'; sb.textContent = 'ONLINE · READY'; }

    // Automatic update banner whenever a newer release exists!
    // Pending zero-disruption core restart banner
    const ub = document.getElementById('updateBanner');
    if (d.pendingRestartUpdate && ub) {
      const pr = d.pendingRestartUpdate;
      ub.style.display = 'flex';
      document.getElementById('updatePill').className = 'tag gold';
      document.getElementById('updatePill').textContent = `STAGED v${pr.toVersion} · HOT-RELOADED LIVE`;
      document.getElementById('updateText').innerHTML = `UI &amp; helper modules hot-reloaded live with zero disruption. Core <code>v${escHtml(pr.toVersion)}</code> will auto-restart cleanly &amp; resume queued jobs as soon as <strong>${escHtml(pr.waitingFor || 'active job')}</strong> finishes.`;
      const ab = document.getElementById('applyUpdateBtn');
      if (ab) { ab.style.display = 'none'; }
    } else if (d.updateInfo) renderUpdateBanner(d.updateInfo, false);
    renderReclaimBanner(d.reclaimableCaches || []);
    renderDownloadTelemetry(d);
    renderPreflight(d.preflight, d.hasHfToken, d.dependencyAudit);

    // Telemetry
    document.getElementById('memLabel').textContent = d.isAppleSilicon ? 'Unified GPU Memory' : 'RTX VRAM Telemetry';
    document.getElementById('tempLabel').textContent = d.isAppleSilicon ? 'Compute Engine' : 'GPU Temp & Load';
    const pct = d.vramTotalMb ? Math.min(100, Math.round((d.vramUsedMb / d.vramTotalMb) * 100)) : 0;
    document.getElementById('vram').textContent = d.vramTotalMb ? `${(d.vramUsedMb/1024).toFixed(1)} / ${(d.vramTotalMb/1024).toFixed(1)} GB` : '—';
    document.getElementById('memBar').style.width = pct + '%';
    document.getElementById('gpuSub').textContent = d.gpuName || 'Detecting...';
    document.getElementById('temp').textContent = d.isAppleSilicon
      ? (d.mlxReady ? (d.mlxWarmActive ? 'Warm MLX (Resident · No-Audio)' : 'Native MLX (Warm Ready)') : 'PyTorch MPS')
      : (d.vramTotalMb ? `${d.tempC}°C · ${d.gpuUtilPct}%` : 'CUDA');
    const sceneTag = (d.assembledScenes && d.assembledScenes.length)
      ? ` · Scenes: ${d.assembledScenes.length} ready`
      : (d.sceneQueueDepth ? ` · Scene CPU: ${d.sceneQueueDepth}` : '');
    document.getElementById('ssdSub').textContent = `SSD Free: ${d.ssdFreeGb || '—'} GB · RAM: ${d.ramTotalGb || '—'} GB${sceneTag}`;
    document.getElementById('jobs').textContent = d.jobsCompleted + (d.avgRenderSec ? ` (${d.avgRenderSec}s avg)` : '');
    document.getElementById('uptimeSub').textContent = 'Uptime: ' + fmtUptime(d.uptimeSec || 0);
    document.getElementById('workerUrl').textContent = d.workerUrl;

    // Dual Studio Sync Chips
    const ldot = document.getElementById('localDot');
    const cdot = document.getElementById('cloudDot');
    ldot.className = d.studioConnected ? (d.busy ? 'dot busy' : 'dot ok') : 'dot';
    cdot.className = d.cloudConnected ? (d.busy ? 'dot busy' : 'dot ok') : 'dot';
    document.getElementById('localMs').textContent = d.studioConnected ? `${d.localLatencyMs || '<10'}ms` : 'Off';
    document.getElementById('cloudMs').textContent = d.cloudConnected ? `${d.cloudLatencyMs || 'ok'}ms` : (d.hasWorkerToken ? 'Wait' : 'Sign In');

    const cloud = studioBase(d.cloudStudioUrl);
    if (cloud) document.getElementById('openCloudLink').href = cloud.href;
    document.getElementById('dualSub').textContent =
      (d.studioConnected && d.cloudConnected) ? 'Local and cloud connected' :
      (d.cloudConnected ? 'Cloud connected' : (d.studioConnected ? 'Local Studio connected' : 'Waiting for Studio link...'));
    const ab = document.getElementById('cloudAuthBadge');
    if (ab) {
      ab.className = d.cloudConnected ? 'tag ok' : 'tag gold';
      ab.textContent = d.cloudConnected ? 'PAIRED · ONLINE' : 'Sign in once';
    }

    if (!document.getElementById('studioUrl').value && d.studioUrl) document.getElementById('studioUrl').value = d.studioUrl;
    if (!document.getElementById('cloudStudioUrl').value && d.cloudStudioUrl) document.getElementById('cloudStudioUrl').value = d.cloudStudioUrl;
    if (!document.getElementById('workerName').value && d.workerName) document.getElementById('workerName').value = d.workerName;

    // Live Cinema Render Monitor
    document.getElementById('vidModel').textContent = d.videoModel || '—';
    const vs = document.getElementById('vidStatus'); vs.textContent = d.videoModelStatus; vs.className = badgeClass(d.videoModelStatus);
    document.getElementById('imgModel').textContent = d.imageModel || '—';
    const ims = document.getElementById('imgStatus'); ims.textContent = d.imageModelStatus; ims.className = badgeClass(d.imageModelStatus);
    document.getElementById('activeBox').className = d.busy ? 'active-box running' : 'active-box';
    const lastDone = d.lastCompletedRender || null;
    const thumbWrap = document.getElementById('activeThumbWrap');
    const thumbImg = document.getElementById('activeThumb');
    const thumbBadge = document.getElementById('activeThumbBadge');
    const modelBadge = document.getElementById('activeModelBadge');
    const phaseEl = document.getElementById('activePhase');
    const progWrap = document.getElementById('activeProgWrap');
    const progBar = document.getElementById('activeProgBar');
    const stepMeta = document.getElementById('activeStepMeta');
    const syncBadge = document.getElementById('activeSyncBadge');
    const linksRow = document.getElementById('activeLinksRow');

    if (d.busy) {
      document.getElementById('activity').textContent = `[${d.activeJobType || 'GPU Render'}] ${d.activeJob || 'Rendering...'} · ${d.activeJobElapsedSec || 0}s`;
      modelBadge.style.display = 'inline-flex';
      modelBadge.className = 'tag run';
      modelBadge.textContent = (d.activeJobModel || '').split('/').pop() || (d.activeJobType || 'GPU');
      phaseEl.textContent = d.activeJobPhase || 'Running on GPU...';
      progWrap.style.display = 'block';
      const pct = Math.max(3, Math.min(100, Number(d.activeJobPct || 0)));
      progBar.style.width = pct + '%';
      const stepTxt = d.activeJobTotalSteps
        ? `Step ${d.activeJobStep || 0}/${d.activeJobTotalSteps} (${pct.toFixed(0)}%)${d.activeJobSecPerStep ? ' · ' + d.activeJobSecPerStep + 's/step' : ''}${d.activeJobEtaSec != null ? ' · ETA ' + d.activeJobEtaSec + 's' : ''}`
        : `Elapsed ${d.activeJobElapsedSec || 0}s`;
      stepMeta.textContent = stepTxt;
      syncBadge.textContent = 'Sync: ' + (d.activeJobSyncTarget || 'Local Studio (:3100) → Cloud R2');
      if (d.activeJobPreview) {
        thumbWrap.style.display = 'block';
        if (thumbImg.src !== d.activeJobPreview) thumbImg.src = d.activeJobPreview;
        thumbBadge.textContent = 'RENDERING LIVE';
      } else {
        thumbWrap.style.display = 'none';
      }
      const cloudBase = (d.cloudStudioUrl || 'https://studio.chroniclesofarda.com').replace(/\/+$/, '');
      const isShowdownJob = /showdown/i.test(String(d.activeJob || '') + ' ' + String(d.activeJobSyncTarget || ''));
      if (isShowdownJob) {
        linksRow.style.display = 'flex';
        linksRow.innerHTML = `<a class="btn accent sm" href="${cloudBase}/showdown" target="_blank">⚔️ Open Side-by-Side Showdown Page ↗</a><a class="btn ghost sm" href="${cloudBase}" target="_blank">Open Cloud Studio ↗</a>`;
      } else {
        linksRow.style.display = 'none';
      }
      document.getElementById('activePrompt').textContent = d.activeJobPrompt || '';
    } else if (d.paused) {
      document.getElementById('activity').textContent = 'Paused — not accepting new GPU jobs (Local & Cloud heartbeats live)';
      modelBadge.style.display = 'none';
      phaseEl.textContent = '';
      progWrap.style.display = 'none';
      thumbWrap.style.display = 'none';
      linksRow.style.display = 'none';
      document.getElementById('activePrompt').textContent = '';
    } else if (lastDone) {
      const cloudBase = (d.cloudStudioUrl || 'https://studio.chroniclesofarda.com').replace(/\/+$/, '');
      const isShowdownDone = /showdown/i.test(String(lastDone.label || '') + ' ' + String(lastDone.syncTarget || ''));
      document.getElementById('activity').textContent = `Last Rendered: [${lastDone.type}] ${lastDone.label} (${lastDone.durationSec}s · ${lastDone.time})`;
      modelBadge.style.display = 'inline-flex';
      modelBadge.className = 'tag ok';
      modelBadge.textContent = (lastDone.model || '').split('/').pop() || 'COMPLETED';
      phaseEl.textContent = isShowdownDone
        ? 'Showdown render ready — open Side-by-Side Showdown Page to compare & score all models!'
        : `Completed & pushed → ${lastDone.syncTarget || 'Local Studio (:3100) & Cloud Studio (R2)'}`;
      progWrap.style.display = 'none';
      if (lastDone.preview) {
        thumbWrap.style.display = 'block';
        if (thumbImg.src !== lastDone.preview) thumbImg.src = lastDone.preview;
        thumbBadge.textContent = 'LAST OUTPUT';
      } else {
        thumbWrap.style.display = 'none';
      }
      const lks = [];
      if (isShowdownDone) lks.push(`<a class="btn accent sm" href="${cloudBase}/showdown" target="_blank">⚔️ Compare &amp; Score Showdown ↗</a>`);
      if (lastDone.localUrl) lks.push(`<a class="btn ${isShowdownDone ? 'ghost' : 'accent'} sm" href="${lastDone.localUrl}" target="_blank">Preview Output ↗</a>`);
      const localStudio = studioBase(d.studioUrl);
      if (localStudio) lks.push(`<a class="btn ghost sm" href="${escHtml(localStudio.href)}" target="_blank" rel="noopener noreferrer">Open Local Studio ↗</a>`);
      if (d.cloudStudioUrl) lks.push(`<a class="btn ghost sm" href="${cloudBase}" target="_blank">Open Cloud Studio ↗</a>`);
      linksRow.style.display = lks.length ? 'flex' : 'none';
      linksRow.innerHTML = lks.join(' ');
      document.getElementById('activePrompt').textContent = lastDone.detail || 'Standing by for next shot...';
    } else {
      document.getElementById('activity').textContent = 'Waiting for the next render';
      modelBadge.style.display = 'none';
      phaseEl.textContent = '';
      progWrap.style.display = 'none';
      thumbWrap.style.display = 'none';
      linksRow.style.display = 'none';
      document.getElementById('activePrompt').textContent = '';
    }
    document.getElementById('pauseBtn').textContent = d.paused ? 'Resume GPU' : 'Pause GPU';
    document.getElementById('errBox').textContent = [d.lastError, d.cloudError].filter(Boolean).join(' · ');

    const pb = document.getElementById('profileBox');
    if (d.systemProfile) {
      const p = d.systemProfile;
      pb.style.display = 'block';
      pb.innerHTML = `<strong style="color:var(--ink)">Auto-Optimized Profile:</strong> ${escHtml(p.tierLabel)} · <code>${escHtml(p.precision.toUpperCase())}</code> · Offload: <code>${escHtml(p.recommendedOffloadMode)}</code> · SSD: <code>${p.bestDriveFreeGb} GB free (${p.ssdWriteMbPerSec || 0} MB/s)</code> · Cinema Pick: <code>${escHtml(p.recommendedCinemaVideo)}</code>`;
    }

    const tb = document.getElementById('jobsTable');
    setCompIfChanged('jobs', JSON.stringify((d.recentJobs || []).map(j => [j.time, j.label, j.status, j.durationSec, j.localUrl, j.cloudUrl])), () => {
      if (d.recentJobs && d.recentJobs.length) {
        const cloudBaseJobs = (d.cloudStudioUrl || 'https://studio.chroniclesofarda.com').replace(/\/+$/, '');
        tb.innerHTML = d.recentJobs.map(j => {
          const links = [];
          if (/showdown/i.test(String(j.label || '') + ' ' + String(j.syncTarget || ''))) {
            links.push(`<a class="btn accent sm" href="${cloudBaseJobs}/showdown" target="_blank">⚔️ Showdown ↗</a>`);
          }
          if (j.localUrl) links.push(`<a class="btn ghost sm" href="${j.localUrl}" target="_blank">Preview ↗</a>`);
          if (j.cloudUrl) links.push(`<a class="btn accent sm" href="${j.cloudUrl}" target="_blank">Cloud R2 ↗</a>`);
          const thumbHtml = j.preview
            ? `<img src="${j.preview}" alt="" style="width:54px;height:30px;object-fit:cover;border-radius:5px;border:1px solid var(--border);vertical-align:middle;margin-right:8px" />`
            : '';
          return `<tr><td>${escHtml(j.time)}</td><td><div style="display:flex;align-items:center">${thumbHtml}<div><strong>${escHtml(j.label)}</strong><div class="meta">${escHtml(j.detail || '')}</div></div></div></td><td>${escHtml(j.type)}</td><td>${j.durationSec}s</td><td><span class="${badgeClass(j.status)}">${escHtml(j.status)}</span></td><td>${links.join(' ') || '—'}</td></tr>`;
        }).join('');
      }
    });

    const da = d.dependencyAudit;
    const depBox = document.getElementById('depAuditBox');
    if (da && depBox) {
      if (da.installing) {
        depBox.style.display = 'block';
        depBox.style.borderColor = 'rgba(245,158,11,0.5)';
        depBox.innerHTML = `<div class="row" style="justify-content:space-between"><strong style="color:#E2BE78">Installing missing Python packages &amp; FFmpeg...</strong><span class="tag run">INSTALLING</span></div><div class="meta" style="margin-top:4px">Watch Diagnostics &amp; Logs — Companion will automatically refresh &amp; hide this alert once pip completes.</div>`;
      } else if (!da.ok || !da.ffmpegOk || (da.missingPip && da.missingPip.length)) {
        depBox.style.display = 'block';
        depBox.style.borderColor = 'rgba(248,113,113,0.45)';
        const missingList = [...(da.missingPip || [])];
        if (!da.ffmpegOk) missingList.unshift('FFmpeg');
        depBox.innerHTML = `<div class="row" style="justify-content:space-between"><div><strong style="color:#FCA5A5">Missing Required Dependencies:</strong> <code>${escHtml(missingList.join(', '))}</code><div class="meta" style="margin-top:4px">Required by FLUX.1, LTX-Video, CogVideoX, Wan 2.1 &amp; video export. Click once to install cleanly — this banner disappears automatically once installed.</div></div><button class="btn accent sm" onclick="installMissingDeps(false)">Install Missing Packages Now</button></div>`;
      } else {
        // All required dependencies & FFmpeg are installed — hide the dependency banner completely!
        depBox.style.display = 'none';
        depBox.innerHTML = '';
      }
    }

    const vBox = document.getElementById('verifySummaryBox');
    if (vBox) {
      const modsAll = d.models || [];
      const readyMods = modsAll.filter(m => m.verifiedReady);
      const dlMods = modsAll.filter(m => m.downloading);
      const partMods = modsAll.filter(m => !m.downloading && m.readiness && m.readiness.state === 'partial');
      const totalDiskGb = modsAll.reduce((acc, m) => acc + (Number(m.diskSizeGb) || 0), 0).toFixed(1);
      vBox.style.display = 'block';
      vBox.style.borderColor = partMods.length ? 'rgba(245,158,11,0.45)' : 'rgba(34,197,94,0.34)';
      vBox.innerHTML = `<div class="row" style="justify-content:space-between">
        <div>
          <span class="tag ${partMods.length ? 'run' : 'ok'}">${readyMods.length} / ${modsAll.length} VERIFIED READY</span>
          <strong style="color:#FFF;margin-left:8px">${totalDiskGb} GB cached on disk</strong>
          <span class="meta" style="margin-left:8px">${dlMods.length ? dlMods.length + ' downloading · ' : ''}${partMods.length ? partMods.length + ' incomplete (click Deep Verify or Fetch Missing) · ' : 'All cached weights, shards &amp; safetensors headers intact · '}${d.ssdFreeGb || '—'} GB SSD free</span>
        </div>
        <button class="btn ghost sm" onclick="verifyAllModels()">Re-Verify All Files</button>
      </div>`;
    }

    setCompIfChanged('models', activeModelModFilter + '|' + JSON.stringify(d.models || []), () => {
      renderModelsTable(d.models || []);
    });

    setCompIfChanged('wiz', JSON.stringify(d.qualityTiers || []), () => renderCompWizard(d));
    const logTxt = (d.logs || []).join('\n') || 'Worker online — ready.';
    setCompIfChanged('logs', logTxt, () => {
      const lb = document.getElementById('logs');
      lb.textContent = logTxt;
      lb.scrollTop = lb.scrollHeight;
    });
  } catch {
    document.getElementById('stateBadge').className = 'tag wait';
    document.getElementById('stateBadge').textContent = 'RECONNECTING';
    updateStudioPanel({studioUrl: lastHealth?.studioUrl});
  }
}

function renderModelsTable(allModels) {
  const mt = document.getElementById('modelsTable');
  if (!mt) return;
  const rows = [];
  allModels.forEach((m, idx) => {
    if (!modalityMatches(m, activeModelModFilter)) return;
    const dp = m.downloadProgress;
    const rd = m.readiness || {};
    const stTag = m.active && m.verifiedReady
      ? '<span class="tag ok">ACTIVE · READY</span>'
      : (m.downloading
          ? `<span class="tag run" style="cursor:pointer" onclick="openDownloadsModal()">DL ${dp ? (dp.percent + '%') : '...'}</span>`
          : (rd.state === 'partial'
              ? `<span class="tag err">${escHtml(rd.label || 'MISSING FILES')}</span>`
              : (rd.state === 'needs_deps'
                  ? `<span class="tag run">${escHtml(rd.label || 'NEEDS DEPS')}</span>`
                  : (m.verifiedReady ? '<span class="tag ok">VERIFIED READY</span>' : '<span class="tag wait">AVAILABLE</span>'))));
    const dlInline = (m.downloading && dp)
      ? `<div style="margin-top:6px;max-width:260px;cursor:pointer" onclick="openDownloadsModal()"><div class="dl-track"><div class="dl-fill" style="width:${Math.max(3, dp.percent || 3)}%"></div></div><div class="meta" style="font-size:10.5px;margin-top:3px;color:#E2BE78">${dp.downloadedGb}/${dp.totalGb} GB · ${dp.speedMbps} MB/s · ETA ${fmtEta(dp.etaSec)}</div></div>`
      : '';
    const comps = Array.isArray(rd.components) ? rd.components : [];
    const compOk = comps.filter(c => c.ok).length;
    const companions = Array.isArray(rd.companions) ? rd.companions : [];
    const compSummary = (comps.length || companions.length)
      ? `<div class="meta" style="font-size:10.6px;margin-top:3px">${comps.length ? `Files: <strong style="color:${compOk === comps.length ? '#4ADE80' : '#FCA5A5'}">${compOk}/${comps.length} parts</strong>` : ''}${rd.shardsExpected ? ` · Shards: <strong style="color:${(rd.missingShards||[]).length ? '#FCA5A5' : '#4ADE80'}">${rd.shardsPresent}/${rd.shardsExpected}</strong>` : ''}${rd.safetensorsVerified ? ` · <strong style="color:#4ADE80">✓ Headers OK</strong>` : ''}${companions.length ? ` · Companion: <strong style="color:${companions.every(c => c.ok) ? '#4ADE80' : '#F59E0B'}">${companions.map(c => (c.ok ? '✓ ' : '✗ ') + c.id.split('/').pop()).join(', ')}</strong>` : ''}</div>`
      : '';
    const issueNote = (!m.downloading && rd.issues && rd.issues.length)
      ? `<div class="meta" style="color:#FCA5A5;font-size:10.8px;margin-top:3px">⚠ ${escHtml(rd.issues[0])}</div>`
      : '';
    const act = m.downloading
      ? `<button class="btn accent sm" onclick="openDownloadsModal()">Inspect DL</button>`
      : (rd.state === 'partial'
          ? `<div class="row" style="gap:6px"><button class="btn ember sm" onclick="downloadModel('${m.id}');openDownloadsModal()">Fetch Missing</button><button class="btn ghost sm" onclick="openModelDetailModal(${idx})">Checklist</button></div>`
          : (rd.state === 'needs_deps'
              ? `<div class="row" style="gap:6px"><button class="btn accent sm" onclick="installMissingDeps(true)">Fix Deps</button><button class="btn ghost sm" onclick="openModelDetailModal(${idx})">Checklist</button></div>`
              : (m.active
                  ? `<button class="btn ghost sm" onclick="openModelDetailModal(${idx})">Checklist &amp; Guide</button>`
                  : (m.verifiedReady
                      ? `<div class="row" style="gap:6px"><button class="btn accent sm" onclick="selectModel('${m.kind}','${m.id}')">Use Model</button><button class="btn ghost sm" onclick="openModelDetailModal(${idx})">Checklist</button></div>`
                      : `<div class="row" style="gap:6px"><button class="btn ghost sm" onclick="downloadModel('${m.id}');openDownloadsModal()">Download (${m.sizeGb} GB)</button><button class="btn ghost sm" onclick="openModelDetailModal(${idx})">Files</button></div>`))));
    const diskTxt = m.diskSizeGb > 0
      ? `<strong style="color:#FFF">${m.diskSizeGb} GB</strong><div class="meta">${m.weightFiles || 0} weights · ${m.nbFiles || '—'} files${m.incompleteFiles ? ' · <span style="color:#F87171">' + m.incompleteFiles + ' partial</span>' : ''}</div>`
      : `${m.sizeGb} GB<div class="meta">${m.vramGb}GB VRAM · ${escHtml(m.offload || 'auto')}</div>`;
    rows.push(`<tr>
      <td>
        <strong style="cursor:pointer;color:#FFF" onclick="openModelDetailModal(${idx})">${escHtml(m.name)}</strong>
        <div class="meta"><code>${escHtml(m.id)}</code>${m.usageTag ? ' · <span style="color:#E2BE78">' + escHtml(m.usageTag) + '</span>' : ''}</div>
        <div class="meta" style="font-size:11px;margin-top:3px">${escHtml(m.bestFor || '')}</div>
        ${compSummary}${issueNote}${dlInline}
      </td>
      <td>${modalityBadgeHtml(m)}<div class="meta" style="margin-top:4px;font-size:10.5px">${escHtml(m.speedEstimate || '')}</div></td>
      <td>${diskTxt}</td>
      <td>${stTag}</td>
      <td>${act}</td>
    </tr>`);
  });
  mt.innerHTML = rows.length ? rows.join('') : '<tr><td colspan="5" class="meta">No models in this modality filter on this machine.</td></tr>';
}

async function loadGallery() {
  try {
    const r = await fetch('/gallery', { cache: 'no-store' });
    const d = await r.json();
    allGallery = d.items || [];
    document.getElementById('cntMedia').textContent = allGallery.length;
    renderGallery();
  } catch (e) {
    document.getElementById('galleryGrid').innerHTML = '<div class="meta">Could not load gallery: ' + escHtml(e) + '</div>';
  }
}

function renderGallery() {
  const flt = document.getElementById('galFilter').value;
  const items = allGallery.filter(it => {
    if (flt === 'all') return true;
    if (flt === 'launch') return Boolean(it.launchReady);
    return it.category === flt;
  });
  const grid = document.getElementById('galleryGrid');
  if (!items.length) {
    grid.innerHTML = '<div class="meta">No generated items match this category yet.</div>';
    return;
  }
  const catNames = { book_animation: 'BOOK MASTER', explainer: 'EXPLAINER', short: 'SHORT 9:16', labs: 'WORKFLOW LAB', shot: '1080P SHOT', image: 'ART / THUMB' };
  grid.innerHTML = items.map((it, gi) => {
    const mediaEl = it.isVideo
      ? `<video controls preload="none" src="${it.localUrl}" style="${it.aspectHint === '9:16' ? 'object-fit:contain;background:#050608' : ''}"></video>`
      : `<img loading="lazy" style="cursor:zoom-in" onclick="openLightbox(${gi})" src="${it.localUrl}" alt="" />`;
    const cloudBtn = it.cloudUrl ? `<a class="btn accent sm" href="${it.cloudUrl}" target="_blank">Cloud R2 ↗</a>` : '';
    const badgeTxt = catNames[it.category] || it.category;
    return `<div class="media-card">
      <div class="media-thumb">${mediaEl}<span class="media-badge">${escHtml(badgeTxt)}</span></div>
      <div class="media-body">
        <div class="media-title" title="${escHtml(it.title)}">${escHtml(it.title)}</div>
        <div class="meta">${it.sizeMb} MB · ${escHtml(it.modifiedAt)}</div>
        <div class="media-links">
          <button class="btn ghost sm" onclick="openLightbox(${gi})">Lightbox</button>
          <a class="btn ghost sm" href="${it.localUrl}" download="${escHtml(it.filename)}">Download</a>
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
      ['Worker Token Loaded', d.hasWorkerToken ? 'YES (Protected Bearer)' : 'NO (Sign in under Studio & Cloud Sync)'],
      ['Native MLX Engines', `mflux=${d.mlxEngines?.mfluxBin ? 'OK' : 'no'} · ltx-2-mlx=${d.mlxEngines?.ltxMlxBin ? 'OK' : 'no'} · warm=${d.mlxWarmActive ? 'RESIDENT' : 'standby'} · lowRamStream=${d.mlxLowRamStreaming}`],
      ['Async CPU Scenes', `${(d.assembledScenes || []).length} ready · queue=${d.sceneQueueDepth || 0} · RAM=${d.systemRamGb || '?'} GB`],
      ['CUDA / MPS PyTorch', `CUDA=${d.cudaAvailable} · MPS=${d.mpsAvailable}`],
      ['FFmpeg Available', d.ffmpegPath || 'Not found on PATH'],
      ['Proxy & SSL Hygiene', `HTTP_PROXY=${d.httpProxySet ? 'set (bypassed for LAN)' : 'none'} · SSL_CERT_OK=${d.sslCertOk}`],
      ['HF Offline Cache', d.ltxCachedLocally ? 'dgrauet/ltx-2.3-mlx-q4 cached locally' : 'Online download mode'],
      ['Startup Log Path', d.startupLogPath],
    ];
    document.getElementById('debugGrid').innerHTML = rows.map(([k, v]) =>
      `<div class="kv"><div class="k">${escHtml(k)}</div><div class="v">${escHtml(v)}</div></div>`
    ).join('');
    document.getElementById('rawJson').textContent = JSON.stringify(d, null, 2);
  } catch (e) {
    document.getElementById('rawJson').textContent = 'Diagnostics failed: ' + e;
  }
}

function copyDebugBundle() {
  const txt = JSON.stringify({ diagnostics: lastDebug, health: lastHealth }, null, 2);
  navigator.clipboard.writeText(txt);
  showToast('Copied full sanitized Debug Support JSON to clipboard!');
}
async function pushDebugToCloud() {
  showToast('Pushing deep 250-line diagnostic snapshot to Cloud Studio Debug Hub...');
  try {
    const r = await fetch('/debug/push', { method: 'POST' });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.detail || d.error || 'Push failed');
    showToast(`Pushed live debug snapshot (${d.logLines || 0} log lines) to studio.chroniclesofarda.com!`);
    refresh();
  } catch (e) {
    showToast('Debug push failed: ' + e.message, true);
  }
}

async function checkAndPromptUpdate() {
  updateBannerDismissed = false;
  const banner = document.getElementById('updateBanner');
  banner.classList.add('show');
  document.getElementById('updatePill').textContent = 'CHECKING...';
  document.getElementById('updateText').textContent = 'Checking Cloud Studio & GitHub Releases for updates and release notes...';
  document.getElementById('updateSub').textContent = '';
  document.getElementById('applyUpdateBtn').style.display = 'none';
  try {
    const r = await fetch('/update/check', { cache: 'no-store' });
    const d = await r.json();
    if (d.ok) {
      renderUpdateBanner(d, true);
    } else {
      document.getElementById('updatePill').className = 'tag err';
      document.getElementById('updatePill').textContent = 'CHECK FAILED';
      document.getElementById('updateText').textContent = d.error || 'Could not check for updates.';
    }
  } catch (e) {
    document.getElementById('updateText').textContent = 'Update check failed: ' + e;
  }
}

async function applyUpdateNow() {
  const txt = document.getElementById('updateText');
  const btn = document.getElementById('applyUpdateBtn');
  btn.disabled = true;
  txt.textContent = 'Applying zero-disruption modular hot-update (preserving running jobs & downloads)...';
  try {
    const r = await fetch('/update/apply', { method: 'POST' });
    const d = await r.json();
    if (d.ok) {
      if (d.deferredRestart) {
        txt.innerHTML = `<strong>Hot-reloaded UI &amp; modules live!</strong> Core <code>v${escHtml(d.newVersion)}</code> staged — will auto-restart cleanly once <strong>${escHtml(d.waitingFor || 'active job')}</strong> completes. Refreshing UI...`;
        setTimeout(() => location.reload(), 1800);
      } else if (d.restarting) {
        txt.innerHTML = `Updated to <code>v${escHtml(d.newVersion)}</code>! Restarting Companion cleanly...`;
        setTimeout(() => location.reload(), 3200);
      } else {
        txt.innerHTML = `<strong>Hot-reloaded live (zero restart needed)!</strong> Refreshing updated UI...`;
        setTimeout(() => location.reload(), 1200);
      }
    } else {
      txt.textContent = d.error || 'Update failed.';
      btn.disabled = false;
    }
  } catch {
    setTimeout(() => location.reload(), 3000);
  }
}

async function signInCloudCompanion() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const cloudStudioUrl = document.getElementById('cloudStudioUrl').value.trim() || 'https://studio.chroniclesofarda.com';
  const msg = document.getElementById('cloudLoginMsg');
  const btn = document.getElementById('cloudLoginBtn');
  if (!email || !password) { msg.textContent = 'Enter your Cloud Studio email and password.'; msg.style.color = '#F87171'; return; }
  btn.disabled = true;
  msg.textContent = 'Signing into Cloud Studio & pairing Companion...';
  msg.style.color = 'var(--gold)';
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
    msg.style.color = '#4ADE80';
    refresh();
  } catch (ex) {
    msg.textContent = ex.message || 'Sign in failed';
    msg.style.color = '#F87171';
  } finally {
    btn.disabled = false;
  }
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
  st.textContent = `Ready! Local Studio: ${d.studioConnected ? d.studioUrl : 'Cloud Only'} · Activated: ${(d.activated || []).join(', ') || 'None'} · Downloading: ${(d.queuedDownloads || []).join(', ') || 'None'}`;
  if (d.studioUrl) document.getElementById('studioUrl').value = d.studioUrl;
  refresh();
}

async function useThisMacLocal() {
  document.getElementById('studioUrl').value = 'http://127.0.0.1:3100';
  await saveStudio();
  const s = document.getElementById('scanStatus');
  if (s) s.textContent = 'Linked to Local Mac Studio at http://127.0.0.1:3100!';
}

async function scanStudio() {
  const s = document.getElementById('scanStatus');
  if (s) s.textContent = 'Scanning localhost (127.0.0.1:3100) & all LAN adapters for MovieTime Studio...';
  const r = await fetch('/discover', { method: 'POST' });
  const d = await r.json();
  if (d.studioUrl) {
    document.getElementById('studioUrl').value = d.studioUrl;
    if (s) s.textContent = 'Found & connected to MovieTime Studio at ' + d.studioUrl + '!';
  } else {
    if (s) s.textContent = 'No Local Studio found on port 3100 — Cloud Studio sync still works seamlessly from anywhere.';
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
async function verifyAllModels() {
  showToast('Running Deep 8-Point File, Shard & Safetensors Verification + Temp Blob Cleanup...');
  const r = await fetch('/models/verify', { method: 'POST' });
  const d = await r.json();
  const cleanMsg = d.cleanedBlobs ? ` · Cleaned ${d.cleanedBlobs} orphaned .incomplete blob(s) (${d.cleanedGb || 0} GB)!` : '';
  showToast(`Verified: ${d.preflight?.readyModels ?? 0}/${d.preflight?.totalModels ?? 0} models ready on disk${cleanMsg}`);
  refresh();
}
async function cleanCloudSyncedStorage(btnEl) {
  if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Verifying Cloud R2 & Cleaning...'; }
  showToast('Verifying files byte-for-byte on Cloud Studio R2 before cleaning local copies...');
  try {
    const r = await fetch('/storage/cleanup-cloud-synced', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ apply: true }) });
    const d = await r.json();
    if (!d.ok) {
      showToast('Cleanup skipped: ' + (d.error || 'Unknown error'));
    } else {
      showToast(`Cloud-Verified Cleanup: freed ${d.freedGb || 0} GB (${d.removedFiles || 0} files) · SSD Free: ${d.ssdFreeAfterGb || '?'} GB`);
    }
  } catch (e) {
    showToast('Cleanup error: ' + e);
  } finally {
    if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Clean Cloud-Backed Files'; }
    refresh();
  }
}
async function deleteModelCache(modelId, sizeGb, btnEl) {
  // Inline 2-click safety confirmation (never silently blocked by desktop webviews unlike window.confirm!)
  if (btnEl && btnEl.dataset.armed !== '1') {
    btnEl.dataset.armed = '1';
    const origTxt = btnEl.textContent;
    btnEl.textContent = `Click Again to Confirm Delete (${sizeGb || '?'} GB)`;
    btnEl.className = 'btn ember sm';
    setTimeout(() => {
      if (btnEl && btnEl.dataset.armed === '1' && !btnEl.disabled) {
        btnEl.dataset.armed = '';
        btnEl.textContent = origTxt;
      }
    }, 6000);
    return;
  }
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = `Deleting ${sizeGb || ''} GB (please wait)...`;
  }
  showToast(`Force-deleting ${modelId} cache (${sizeGb || ''} GB) — this may take 10–30s on Windows...`);
  try {
    const r = await fetch('/models/delete', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ modelId }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) {
      showToast(d.detail || d.error || 'Could not delete model cache', true);
      if (btnEl) { btnEl.disabled = false; btnEl.dataset.armed = ''; btnEl.textContent = `Retry Delete (${sizeGb || ''} GB)`; }
      return;
    }
    showToast(`✓ Deleted ${modelId} — reclaimed ${d.freedGb || sizeGb || 0} GB SSD space!`);
    refresh();
  } catch (e) {
    showToast('Delete failed: ' + e.message, true);
    if (btnEl) { btnEl.disabled = false; btnEl.dataset.armed = ''; btnEl.textContent = `Retry Delete (${sizeGb || ''} GB)`; }
  }
}
function renderReclaimBanner(items) {
  const el = document.getElementById('reclaimBanner');
  if (!el) return;
  const list = Array.isArray(items) ? items : [];
  if (!list.length) {
    _csig['reclaim'] = '';
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  setCompIfChanged('reclaim', JSON.stringify(list), () => {
    el.style.display = 'block';
    el.innerHTML = list.map(rc => `
      <div class="row" style="justify-content:space-between;gap:12px;padding:4px 0">
        <div style="flex:1;min-width:260px">
          <div class="row" style="gap:8px;margin-bottom:4px">
            <span class="tag ${rc.severity === 'critical' ? 'err' : 'gold'}">${rc.severity === 'critical' ? 'SSD SPACE ALERT' : 'UNUSED CACHE'}</span>
            <strong style="color:#FFF;font-size:13.5px">${escHtml(rc.modelId)} (${rc.diskSizeGb} GB on disk)</strong>
          </div>
          <div class="meta" style="font-size:12px">${escHtml(rc.reason)}</div>
          <div class="meta" style="font-size:10.8px;margin-top:2px">Path: <code>${escHtml(rc.cachePath)}</code></div>
        </div>
        <button class="btn ember sm" onclick="deleteModelCache('${escHtml(rc.modelId)}', ${rc.diskSizeGb}, this)">Delete Cache &amp; Free ${rc.diskSizeGb} GB Now</button>
      </div>
    `).join('<hr style="border:0;border-top:1px solid rgba(255,255,255,0.08);margin:8px 0"/>');
  });
}
async function installMissingDeps(upgradeDiffusers) {
  showToast('Installing missing Python AI packages (tiktoken, sentencepiece, protobuf, etc.)...');
  await fetch('/deps/install?upgrade_diffusers=' + (upgradeDiffusers ? 'true' : 'false'), { method: 'POST' });
  refresh();
}
async function saveHfToken() {
  const inp = document.getElementById('hfTokInput');
  const tok = (inp?.value || '').trim();
  if (!tok.startsWith('hf_')) { showToast('HuggingFace token must start with hf_', true); return; }
  const r = await fetch('/hf/token', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ token: tok }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { showToast(d.detail || 'Could not save HF token', true); return; }
  inp.value = '';
  const diag = d.diagnostic || {};
  const msgEl = document.getElementById('hfDiagMsg');
  if (msgEl && diag.message) {
    msgEl.style.display = 'block';
    msgEl.style.color = diag.ok ? '#047857' : '#B91C1C';
    msgEl.textContent = (diag.ok ? '✓ ' : '⚠ ') + diag.message;
  }
  showToast(diag.message || 'Saved HuggingFace token!', !diag.ok);
  refresh();
}
async function testHfAccess() {
  const msgEl = document.getElementById('hfDiagMsg');
  if (msgEl) { msgEl.style.display = 'block'; msgEl.textContent = 'Checking HuggingFace token & FLUX.1-dev gated license...'; }
  const r = await fetch('/hf/test?repo_id=black-forest-labs/FLUX.1-dev', { method: 'POST' });
  const d = await r.json().catch(() => ({}));
  if (msgEl) {
    msgEl.style.display = 'block';
    msgEl.style.color = d.ok ? '#047857' : '#B91C1C';
    msgEl.textContent = (d.ok ? '✓ ' : '⚠ ') + (d.message || 'Check complete');
  }
  showToast(d.message || 'Checked HF token', !d.ok);
}
async function runQuickGpuTest() {
  const r = await fetch('/test-render', { method: 'POST' });
  const d = await r.json();
  if (!r.ok) { showToast(d.detail || 'GPU is currently busy or paused', true); return; }
  showToast(d.message || 'Started 1-click GPU smoke test!');
  refresh();
}
function showToast(msg, isErr = false) {
  const wrap = document.getElementById('toastWrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err' : '');
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => { el.remove(); }, 4200);
}
function renderPreflight(pf, hasHfTok, depAudit) {
  const hfSt = document.getElementById('hfTokStatus');
  if (hfSt) hfSt.innerHTML = hasHfTok
    ? '<span style="color:#4ADE80">✓ HuggingFace Token Saved</span> — gated models like <code>FLUX.1-dev</code> are unlocked.'
    : 'Optional — paste an <code>hf_...</code> read token from huggingface.co/settings/tokens to download gated models like <code>FLUX.1-dev</code>.';
  if (!pf || !pf.checks) return;
  const sig = JSON.stringify({ pf, depsOk: Boolean(depAudit?.ok) });
  setCompIfChanged('preflight', sig, () => {
    const alerts = pf.checks.filter(c => c.severity === 'err' || c.severity === 'warn');
    document.getElementById('pfCount').textContent = alerts.length
      ? alerts.length + ' to review' : pf.checks.filter(c => c.ok).length + ' passed';
    const panel = document.getElementById('preflightCard');
    if (alerts.length && !panel.dataset.warned) panel.open = true;
    panel.dataset.warned = alerts.length ? 'yes' : '';
    const at = document.getElementById('pfCheckedAt');
    const depsDone = Boolean(depAudit && depAudit.ok && depAudit.ffmpegOk);
    if (at) at.textContent = (depsDone ? '✓ Dependencies & FFmpeg Ready · ' : '') + 'Checked at ' + pf.checkedAt;
    const grid = document.getElementById('pfGrid');
    if (!grid) return;
    // Hide satisfied dependency & FFmpeg tiles once installed so user only sees actionable items + core hardware/models!
    const visibleChecks = pf.checks.filter(c => {
      if ((c.id === 'deps' || c.id === 'ffmpeg') && c.ok) return false;
      if (c.id === 'hf_token' && c.ok) return false;
      return true;
    });
    grid.innerHTML = visibleChecks.map(c => {
      const tagCls = c.severity === 'ok' ? 'ok' : (c.severity === 'err' ? 'err' : (c.severity === 'warn' ? 'run' : 'wait'));
      const tagLbl = c.severity === 'ok' ? 'READY' : (c.severity === 'err' ? 'ACTION NEEDED' : (c.severity === 'warn' ? 'CHECK' : 'OPTIONAL'));
      let btn = '';
      if (c.action === 'install_deps') btn = `<button class="btn accent sm" style="margin-top:6px" onclick="installMissingDeps(false)">Install FFmpeg &amp; Packages Now</button>`;
      else if (c.action === 'models') btn = `<button class="btn ghost sm" style="margin-top:6px" onclick="switchView('models', document.querySelectorAll('#sideNav button')[3])">Inspect Models ↗</button>`;
      else if (c.action === 'hf_token') btn = `<button class="btn ghost sm" style="margin-top:6px" onclick="switchView('models', document.querySelectorAll('#sideNav button')[3])">Add HF Token</button>`;
      return `<div class="pf-item ${c.severity}">
        <div class="row" style="justify-content:space-between"><strong style="font-size:12px;color:#FFF">${escHtml(c.title)}</strong><span class="tag ${tagCls}">${tagLbl}</span></div>
        <div class="meta" style="font-size:11.2px;line-height:1.45">${escHtml(c.detail)}</div>
        ${btn}
      </div>`;
    }).join('');
  });
}
function updateThemeBtn() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const isLight = cur === 'light';
  document.getElementById('sideLightBtn').classList.toggle('active', isLight);
  document.getElementById('sideDarkBtn').classList.toggle('active', !isLight);
}
function setTheme(mode) {
  const next = mode === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('mt_theme', next); } catch {}
  updateThemeBtn();
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  setTheme(cur === 'light' ? 'dark' : 'light');
}
updateThemeBtn();

function openLightbox(idx) {
  const flt = document.getElementById('galFilter').value;
  const items = allGallery.filter(it => flt === 'all' || (flt === 'launch' ? Boolean(it.launchReady) : it.category === flt));
  const it = items[idx];
  if (!it) return;
  document.getElementById('lbTitle').textContent = it.title + ' (' + it.sizeMb + ' MB)';
  document.getElementById('lbOpenBtn').href = it.localUrl;
  document.getElementById('lbMedia').innerHTML = it.isVideo
    ? `<video controls autoplay src="${it.localUrl}" style="max-width:100%;max-height:68vh"></video>`
    : `<img src="${it.localUrl}" style="max-width:100%;max-height:68vh;object-fit:contain" />`;
  document.getElementById('lightboxModal').classList.add('show');
}
function closeLightbox() {
  document.getElementById('lightboxModal').classList.remove('show');
  document.getElementById('lbMedia').innerHTML = '';
}
const COMP_COMMANDS = [
  { label: 'Run 6-Point Startup Preflight & Verify All Models', kbd: 'VERIFY', fn: () => verifyAllModels() },
  { label: 'Install / Fix Missing Python Packages (tiktoken, sentencepiece, protobuf)', kbd: 'PIP', fn: () => installMissingDeps(false) },
  { label: 'Run 1-Click GPU Smoke Test Render', kbd: 'TEST', fn: () => runQuickGpuTest() },
  { label: 'Open Live Download Manager Modal', kbd: 'DL', fn: () => openDownloadsModal() },
  { label: 'Jump to AI Models & Integrity Audit', kbd: '4', fn: () => switchView('models', document.querySelectorAll('#sideNav button')[3]) },
  { label: 'Jump to Cinema Gallery', kbd: '3', fn: () => switchView('gallery', document.querySelectorAll('#sideNav button')[2]) },
  { label: 'Jump to Quality-Tier Setup (Hardware Model Provisioner)', kbd: '2', fn: () => switchView('wizard', document.querySelectorAll('#sideNav button')[1]) },
  { label: 'Jump to Studio & Cloud Sync', kbd: '5', fn: () => switchView('connection', document.querySelectorAll('#sideNav button')[4]) },
  { label: 'Open Cloud Studio -> Growth, Social & Paid Ads Hub', kbd: 'GROW', fn: () => window.open('https://studio.chroniclesofarda.com', '_blank') },
  { label: 'Check Companion Updates & What\'s New', kbd: 'UPD', fn: () => checkAndPromptUpdate() },
];
function openCmdPalette() {
  document.getElementById('cmdModal').classList.add('show');
  const inp = document.getElementById('cmdSearch');
  inp.value = '';
  filterCmdPalette();
  setTimeout(() => inp.focus(), 40);
}
function closeCmdPalette() { document.getElementById('cmdModal').classList.remove('show'); }
function filterCmdPalette() {
  const q = (document.getElementById('cmdSearch')?.value || '').trim().toLowerCase();
  const hits = COMP_COMMANDS.filter(c => !q || c.label.toLowerCase().includes(q));
  document.getElementById('cmdList').innerHTML = hits.map((c, i) =>
    `<button class="cmd-item" onclick="execCompCmd(${COMP_COMMANDS.indexOf(c)})"><span>${escHtml(c.label)}</span><kbd>${c.kbd}</kbd></button>`
  ).join('') || '<div class="meta">No matching command.</div>';
}
function execCompCmd(idx) { closeCmdPalette(); COMP_COMMANDS[idx]?.fn(); }
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
  if (e.key === 'Escape') { closeCmdPalette(); closeDownloadsModal(); closeModelDetailModal(); closeLightbox(); }
});

refresh();
loadGallery();
setInterval(() => { if (!document.hidden) refresh(); }, 4000);
</script>
</body>
</html>
"""

EMBEDDED_STUDIO_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MovieTime Embedded Studio & Fleet Coordinator</title>
<style>
  :root {
    --bg: #08090d; --card: #11131b; --card2: #171a26; --border: rgba(255,255,255,0.09);
    --gold: #e2be78; --sky: #38bdf8; --green: #4ade80; --amber: #fbbf24; --red: #f87171;
    --text: #eef0f6; --muted: #9aa2b6;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; }
  .bar { display:flex; align-items:center; justify-content:space-between; padding:14px 22px; border-bottom:1px solid var(--border); background:#0d0f16; position:sticky; top:0; z-index:20; }
  .bar h1 { margin:0; font-size:17px; color:var(--gold); letter-spacing:0.01em; }
  .bar .links { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  .btn { cursor:pointer; border:1px solid var(--border); background:var(--card2); color:var(--text); border-radius:8px; padding:7px 12px; font-size:12.5px; font-weight:600; text-decoration:none; }
  .btn:hover { border-color:rgba(226,190,120,0.5); color:#fff; }
  .btn.gold { background:rgba(226,190,120,0.16); border-color:rgba(226,190,120,0.45); color:var(--gold); }
  .btn.sky { background:rgba(56,189,248,0.16); border-color:rgba(56,189,248,0.45); color:#7dd3fc; }
  .wrap { max-width:1360px; margin:0 auto; padding:20px; display:grid; gap:18px; }
  .grid2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:14px; }
  .grid3 { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:16px; }
  .card h2 { margin:0 0 10px; font-size:14px; text-transform:uppercase; letter-spacing:0.06em; color:var(--gold); display:flex; justify-content:space-between; align-items:center; }
  .pill { display:inline-flex; align-items:center; gap:6px; padding:3px 9px; border-radius:999px; font-size:11.5px; font-weight:700; border:1px solid var(--border); }
  .pill.on { color:var(--green); border-color:rgba(74,222,128,0.35); background:rgba(74,222,128,0.1); }
  .pill.off { color:var(--red); border-color:rgba(248,113,113,0.35); background:rgba(248,113,113,0.1); }
  .pill.sky { color:#7dd3fc; border-color:rgba(56,189,248,0.35); background:rgba(56,189,248,0.1); }
  .muted { color:var(--muted); font-size:12.5px; }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  input, select, textarea { background:#0b0d13; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:8px 10px; font-size:13px; }
  table { width:100%; border-collapse:collapse; font-size:12.5px; }
  th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--border); }
  th { color:var(--muted); font-weight:600; font-size:11.5px; text-transform:uppercase; }
  .strip-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px; }
  .strip-grid img { width:100%; border-radius:8px; border:1px solid var(--border); }
  .toast { position:fixed; bottom:18px; right:18px; background:#141a26; border:1px solid var(--gold); color:#fff; padding:10px 14px; border-radius:10px; font-size:13px; display:none; z-index:40; }
</style>
</head>
<body>
<div class="bar">
  <h1>🎬 MovieTime Embedded Studio &amp; Multi-Node Fleet Coordinator</h1>
  <div class="links">
    <a class="btn" href="/">← GPU Companion</a>
    <a class="btn sky" href="https://studio.chroniclesofarda.com" target="_blank">Cloud Studio ↗</a>
    <button class="btn gold" onclick="loadAll()">↻ Refresh</button>
  </div>
</div>

<div class="wrap">
  <div class="card">
    <h2>
      <span>Multi-Companion GPU Fleet (Auto-Coordinated)</span>
      <span class="row">
        <select id="roleSelect" onchange="setMyRole(this.value)">
          <option value="episode_runner">Role: Episode Runner (Full Assigned Part)</option>
          <option value="auto">Role: Auto (Dual-GPU Split)</option>
          <option value="video_specialist">Role: Video Specialist (RTX 3090)</option>
          <option value="image_specialist">Role: Keyframe Specialist (Mac M5 Max)</option>
          <option value="all">Role: All Jobs</option>
          <option value="sync_only">Role: Sync Only</option>
        </select>
        <button class="btn" onclick="rebalance('reclaim_stale', 'all', 25)">♻️ Reclaim Stale Jobs</button>
        <button class="btn gold" onclick="rebalance('reprioritize', 'part5', 30)">⚡ Prioritize Part V</button>
        <button class="btn sky" onclick="rebalance('reprioritize', 'explainers', 30)">🎙 Prioritize Explainers</button>
      </span>
    </h2>
    <div id="fleetMeta" class="muted" style="margin-bottom:10px">Loading fleet telemetry...</div>
    <div id="fleetCards" class="grid2" style="margin-bottom:14px"></div>
    <div class="card" style="background:#0d1018;border-color:rgba(226,190,120,0.38)">
      <h2>
        <span>🧭 Visual Workload &amp; Episode Assignment Wizard (Synced with Cloud &amp; Local Studio)</span>
        <button class="btn gold" onclick="applyCompWizard()">⚡ Apply Routing Live</button>
      </h2>
      <div class="row" style="margin-bottom:10px">
        <button class="btn gold" onclick="pickCompPreset('parallel_saga_p5_p6')">⚔️ Parallel Saga: RTX=Part V · Mac=Part VI</button>
        <button class="btn" onclick="pickCompPreset('dual_gpu_turbo')">⚡ Dual-GPU Part V Split</button>
        <button class="btn" onclick="pickCompPreset('explainers_sprint')">🎙 Explainers First</button>
        <button class="btn" onclick="pickCompPreset('rtx_solo')">🎬 RTX 3090 Solo</button>
        <select id="compPrio">
          <option value="balanced_dual_gpu">Priority: Parallel Saga Balanced (RTX=Part V, Mac=Part VI)</option>
          <option value="explainers_first">Priority: Explainers First → Part V &amp; VI</option>
          <option value="part5_first">Priority: Part V First → Explainers</option>
        </select>
        <label class="row" style="font-size:12px;color:#E2BE78;gap:6px;cursor:pointer">
          <input type="checkbox" id="compAutoCharEvo" checked onchange="COMP_ROUTING.autoCharacterEvolution=this.checked" />
          Auto-Generate New/Evolved Characters Each Part
        </label>
      </div>
      <div id="compWorkloadGrid" class="grid2"></div>
    </div>
  </div>

  <div class="grid2">
    <div class="card">
      <h2><span>Local Full Studio (:3100) Host Control</span><span id="localSrvBadge" class="pill">Checking...</span></h2>
      <div id="localSrvInfo" class="muted" style="margin-bottom:12px">Detecting Next.js MovieTime Studio installation...</div>
      <div class="row">
        <button class="btn gold" onclick="studioServer('start')">▶ Start Local Studio (:3100)</button>
        <button class="btn" onclick="studioServer('stop')">■ Stop</button>
        <a id="openLocalBtn" class="btn sky" href="http://127.0.0.1:3100" target="_blank">Open :3100 ↗</a>
      </div>
    </div>

    <div class="card">
      <h2><span>Quick Dispatch to Cloud Studio 24/7 Queue</span></h2>
      <div class="row" style="margin-bottom:8px">
        <select id="qType"><option value="image">Image (Keyframe)</option><option value="video">Video (I2V)</option></select>
        <select id="qBackend"><option value="any">Any GPU (Auto-Split)</option><option value="nvidia_cuda">Windows RTX 3090</option><option value="apple_mlx_mps">Apple M5 Max</option></select>
        <input id="qPriority" type="number" value="25" style="width:82px" title="Priority" />
      </div>
      <input id="qLabel" placeholder="Job label (e.g. Part 5 · Hero Retake)" style="width:100%;margin-bottom:8px" />
      <textarea id="qPrompt" rows="2" placeholder="Cinematic prompt..." style="width:100%;margin-bottom:8px"></textarea>
      <button class="btn gold" onclick="dispatchJob()">🚀 Enqueue 24/7 Job</button>
    </div>
  </div>

  <div class="card">
    <h2><span>Episodes &amp; 3×22-Min Explainers Status</span></h2>
    <div id="explainerGrid" class="grid3" style="margin-bottom:14px"></div>
    <div style="overflow-x:auto">
      <table>
        <thead><tr><th>Ep</th><th>Title</th><th>Status</th><th>Ready / Total Shots</th><th>Action</th></tr></thead>
        <tbody id="episodesBody"><tr><td colspan="5" class="muted">Loading episodes...</td></tr></tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>
      <span>Episode Storyboard &amp; Live Queue</span>
      <span class="row">
        <select id="epSelect" onchange="loadStoryboard(this.value)">
          <option value="6">Part VI — Túrin Turambar (Mac MLX)</option>
          <option value="5" selected>Part V — Beren &amp; Lúthien (RTX 3090)</option>
          <option value="4">Part IV — Siege of Angband</option>
          <option value="3">Part III — Kin-Slaying</option>
          <option value="2">Part II — Silmarils</option>
          <option value="1">Part I — Ainulindalë</option>
        </select>
      </span>
    </h2>
    <div id="storyboardSummary" class="muted" style="margin-bottom:10px">Loading storyboard...</div>
    <div style="overflow-x:auto;max-height:340px;overflow-y:auto">
      <table>
        <thead><tr><th>Job / Shot</th><th>Status</th><th>Priority</th><th>Updated</th></tr></thead>
        <tbody id="recentJobsBody"><tr><td colspan="4" class="muted">Loading recent queue jobs...</td></tr></tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2><span>Anti-Morphing QA Filmstrips &amp; Audit</span></h2>
    <div id="qaSummary" class="muted" style="margin-bottom:10px">Checking local QA reports...</div>
    <div id="qaStrips" class="strip-grid"></div>
  </div>
</div>
<div id="toast" class="toast"></div>
<script>
const $ = (id) => document.getElementById(id);
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.display = 'block'; setTimeout(() => t.style.display = 'none', 3200); }
function esc(s) { return String(s||'').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }

async function loadAll() {
  try {
    const [fleet, ov, srv, qa] = await Promise.all([
      fetch('/fleet/status?refresh=true').then(r => r.json()),
      fetch('/api/local-studio/overview').then(r => r.json()),
      fetch('/api/local-studio/server/status').then(r => r.json()),
      fetch('/api/local-studio/qa-filmstrips').then(r => r.json()),
    ]);
    $('roleSelect').value = fleet.configuredRole || 'auto';
    $('fleetMeta').innerHTML = `This node: <b>${esc(fleet.selfWorkerName)}</b> (v${esc(fleet.version)}) · Effective Role: <b>${esc(fleet.effectiveRole)}</b> · Sleep Guard: <b>${fleet.sleepGuardActive ? 'ACTIVE' : 'Standby'}</b> · Last sync: ${esc(fleet.lastSyncAt || 'just now')}`;
    $('fleetCards').innerHTML = (fleet.peers || []).map(p => `
      <div class="card" style="background:#151824">
        <div class="row" style="justify-content:space-between;margin-bottom:6px">
          <b>${esc(p.workerName || p.workerId)}</b>
          <span class="pill ${p.online ? 'on' : 'off'}">${p.online ? '● ONLINE' : '○ OFFLINE'} · v${esc(p.version)}</span>
        </div>
        <div class="muted">${esc(p.gpuName || p.backend)} · VRAM ${p.vramUsedMb||0}/${p.vramTotalMb||0} MB · Done: <b>${p.jobsCompleted||0}</b></div>
        <div class="muted" style="margin:6px 0">Active: <span style="color:#fff">${esc(p.activeJob || 'Idle')}</span></div>
        <div class="row">
          <button class="btn" onclick="peerCmd('${esc(p.workerId)}','apply_update',{force:false})">⬆ Update</button>
          <button class="btn" onclick="peerCmd('${esc(p.workerId)}','sync_canon_to_cloud',{force:true})">☁ Sync Canon</button>
          <button class="btn" onclick="peerCmd('${esc(p.workerId)}','ping',{})">📡 Ping</button>
        </div>
      </div>`).join('') || '<div class="muted">No peers registered on Cloud Studio yet.</div>';

    $('localSrvBadge').className = 'pill ' + (srv.connected ? 'on' : (srv.installed ? 'sky' : 'off'));
    $('localSrvBadge').textContent = srv.connected ? 'CONNECTED :3100' : (srv.installed ? 'INSTALLED (STOPPED)' : 'CLOUD MODE');
    $('localSrvInfo').textContent = srv.installed ? `Workspace: ${srv.workspacePath}` : 'Lightweight GPU Node — Embedded Studio reads directly from Cloud Studio D1/R2 with zero Postgres split-brain.';

    $('explainerGrid').innerHTML = (ov.explainers || []).map(e => `
      <div class="card" style="background:#151824">
        <b>${esc(e.slug)}</b>
        <div class="muted" style="margin-top:6px">Kokoro WAV: <b>${e.wav}/60</b> · FLUX: <b>${e.flux}/60</b> · MiniMax-H3: <b>${e.h3}/24</b></div>
      </div>`).join('');

    $('episodesBody').innerHTML = (ov.episodes || []).map(e => `
      <tr>
        <td><b>Part ${esc(e.episode_number)}</b></td>
        <td>${esc(e.title)}</td>
        <td><span class="pill sky">${esc(e.status || 'production')}</span></td>
        <td><b>${e.ready_shots || 0}</b> / ${e.total_shots || 0}</td>
        <td><button class="btn" onclick="$('epSelect').value='${e.episode_number}';loadStoryboard(${e.episode_number})">Inspect</button></td>
      </tr>`).join('') || '<tr><td colspan="5" class="muted">No episodes synced yet.</td></tr>';

    $('recentJobsBody').innerHTML = (ov.recentJobs || []).map(j => `
      <tr>
        <td>${esc(j.label || j.id)}</td>
        <td><span class="pill ${j.status==='completed'?'on':(j.status==='failed'?'off':'sky')}">${esc(j.status)}</span></td>
        <td>p=${esc(j.priority)}</td>
        <td class="muted">${esc(j.updated_at || j.created_at)}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="muted">Queue is empty.</td></tr>';

    if (qa.report) {
      $('qaSummary').innerHTML = `Part V Shot QA: <b>${qa.report.validShots}/${qa.report.totalShots}</b> valid · Pass: <b>${qa.report.pass ? 'YES' : 'NO'}</b>`;
    } else {
      $('qaSummary').textContent = `${(qa.filmstrips||[]).length} QA filmstrip(s) available locally.`;
    }
    $('qaStrips').innerHTML = (qa.filmstrips || []).map(f => `<div><div class="muted" style="margin-bottom:4px">${esc(f.name)}</div><img src="${esc(f.url)}" loading="lazy" /></div>`).join('');
  } catch (e) { toast('Refresh error: ' + e.message); }
}

async function loadStoryboard(ep) {
  try {
    const d = await fetch('/api/local-studio/storyboard?episode=' + ep).then(r => r.json());
    $('storyboardSummary').textContent = `Episode ${ep}: ${(d.scenes||[]).length} scenes, ${(d.shots||[]).length} shots synced on Cloud Studio.`;
  } catch (e) { $('storyboardSummary').textContent = 'Storyboard fetch failed: ' + e.message; }
}

async function setMyRole(role) {
  const r = await fetch('/fleet/role', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({role}) }).then(x=>x.json());
  toast(`Role saved: ${r.configuredRole} (effective: ${r.effectiveRole})`);
  loadAll();
}

async function peerCmd(workerId, command, params) {
  const r = await fetch('/fleet/command', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({workerId, command, params}) }).then(x=>x.json());
  toast(r.ok ? `Sent ${command} -> ${workerId}` : `Error: ${r.detail || r.error}`);
}

async function rebalance(action, target, priority) {
  const r = await fetch('/fleet/rebalance', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action, target, priority}) }).then(x=>x.json());
  toast(r.ok ? `Rebalanced (${action} / ${target}): ${JSON.stringify(r).slice(0,90)}` : `Note: ${r.detail || r.error}`);
  loadAll();
}

async function studioServer(act) {
  const r = await fetch('/api/local-studio/server/' + act, { method:'POST' }).then(x=>x.json());
  toast(r.ok ? `Local Studio ${act}: OK` : `Error: ${r.detail || r.error}`);
  setTimeout(loadAll, 1500);
}

async function dispatchJob() {
  const body = {
    jobType: $('qType').value,
    targetBackend: $('qBackend').value,
    priority: Number($('qPriority').value || 25),
    label: $('qLabel').value.trim() || 'Manual Companion Job',
    prompt: $('qPrompt').value.trim(),
    params: { autoQa: true },
  };
  if (!body.prompt) { toast('Enter a prompt first.'); return; }
  const r = await fetch('/api/local-studio/queue-job', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(x=>x.json());
  toast(r.id ? `Queued job ${r.id.slice(0,8)}!` : `Error: ${r.detail || r.error}`);
  loadAll();
}

let COMP_ROUTING = {
  preset:'parallel_saga_p5_p6',
  priorityMode:'balanced_dual_gpu',
  autoCharacterEvolution:true,
  episodeAssignments:{ '5':'nvidia_cuda', '6':'apple_mlx_mps' },
  workloads:{ explainerH3:'nvidia_cuda', explainerFlux:'nvidia_cuda', part5Video:'nvidia_cuda', part5Keyframes:'nvidia_cuda', part6Keyframes:'apple_mlx_mps', part6Video:'apple_mlx_mps', characterPortraits:'any', youtubePublish:'any', profileSync:'any', voiceTts:'apple_mlx_mps', canonSync:'apple_mlx_mps' },
  workerRoles:{ windows_desktop_rtx_3090_:'episode_runner', mcxv2j4fnpq_apple_silicon_mac_:'episode_runner' }
};
const COMP_WL_LIST = [
  ['explainerH3', 'Explainer Hero Video (MiniMax-H3)', true],
  ['explainerFlux', 'Explainer Plates (FLUX.1-dev)', true],
  ['part5Video', 'Part V Video · Beren & Lúthien (LTX CUDA)', true],
  ['part5Keyframes', 'Part V Keyframes (Z-Image-Turbo)', false],
  ['part6Keyframes', 'Part VI Keyframes · Children of Húrin (MLX)', false],
  ['part6Video', 'Part VI Video · Children of Húrin (LTX-2.3 MLX)', false],
  ['characterPortraits', 'Per-Part New & Evolved Characters', false],
  ['youtubePublish', 'YouTube 1-Click Upload (Windows + Mac)', false],
  ['profileSync', 'Social Profile & Bio Sync (Windows + Mac)', false],
  ['canonSync', 'Canon DB (Parts V+VI) & YouTube OAuth Sync', false],
];
function renderCompWizard() {
  if ($('compPrio')) $('compPrio').value = COMP_ROUTING.priorityMode || 'balanced_dual_gpu';
  if ($('compAutoCharEvo')) $('compAutoCharEvo').checked = COMP_ROUTING.autoCharacterEvolution !== false;
  const g = $('compWorkloadGrid');
  if (!g) return;
  g.innerHTML = COMP_WL_LIST.map(([k, lbl, heavy]) => {
    const v = (COMP_ROUTING.workloads || {})[k] || 'any';
    const opts = heavy
      ? `<option value="nvidia_cuda" selected>Windows RTX 3090 (CUDA 24GB)</option>`
      : `<option value="any" ${v==='any'?'selected':''}>Both Computers (Auto)</option><option value="apple_mlx_mps" ${v==='apple_mlx_mps'?'selected':''}>Apple M5 Max (MLX)</option><option value="nvidia_cuda" ${v==='nvidia_cuda'?'selected':''}>Windows RTX 3090</option>`;
    return `<div class="row" style="justify-content:space-between;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:#121520"><span style="font-size:12px;font-weight:600">${esc(lbl)}</span><select onchange="COMP_ROUTING.preset='custom';COMP_ROUTING.workloads['${k}']=this.value">${opts}</select></div>`;
  }).join('');
}
function pickCompPreset(p) {
  COMP_ROUTING.preset = p;
  if (p === 'parallel_saga_p5_p6') {
    COMP_ROUTING.priorityMode = 'balanced_dual_gpu';
    COMP_ROUTING.episodeAssignments = { '5':'nvidia_cuda', '6':'apple_mlx_mps' };
    Object.assign(COMP_ROUTING.workloads, { part5Keyframes:'nvidia_cuda', part5Video:'nvidia_cuda', part6Keyframes:'apple_mlx_mps', part6Video:'apple_mlx_mps', characterPortraits:'any', youtubePublish:'any', profileSync:'any' });
    COMP_ROUTING.workerRoles = { windows_desktop_rtx_3090_:'episode_runner', mcxv2j4fnpq_apple_silicon_mac_:'episode_runner' };
  } else if (p === 'rtx_solo') {
    COMP_ROUTING.priorityMode = 'explainers_first';
    COMP_ROUTING.episodeAssignments = { '5':'nvidia_cuda', '6':'nvidia_cuda' };
    Object.assign(COMP_ROUTING.workloads, { part5Keyframes:'nvidia_cuda', part6Keyframes:'nvidia_cuda', part6Video:'nvidia_cuda', youtubePublish:'nvidia_cuda', profileSync:'nvidia_cuda' });
    COMP_ROUTING.workerRoles = { windows_desktop_rtx_3090_:'all', mcxv2j4fnpq_apple_silicon_mac_:'sync_only' };
  } else if (p === 'explainers_sprint') {
    COMP_ROUTING.priorityMode = 'explainers_first';
    COMP_ROUTING.episodeAssignments = { '5':'nvidia_cuda', '6':'apple_mlx_mps' };
    Object.assign(COMP_ROUTING.workloads, { part5Keyframes:'nvidia_cuda', part6Keyframes:'apple_mlx_mps', part6Video:'apple_mlx_mps', youtubePublish:'any', profileSync:'any' });
    COMP_ROUTING.workerRoles = { windows_desktop_rtx_3090_:'video_specialist', mcxv2j4fnpq_apple_silicon_mac_:'episode_runner' };
  } else {
    COMP_ROUTING.priorityMode = 'balanced_dual_gpu';
    COMP_ROUTING.episodeAssignments = { '5':'any', '6':'apple_mlx_mps' };
    Object.assign(COMP_ROUTING.workloads, { part5Keyframes:'any', part6Keyframes:'apple_mlx_mps', part6Video:'apple_mlx_mps', youtubePublish:'any', profileSync:'any' });
    COMP_ROUTING.workerRoles = { windows_desktop_rtx_3090_:'video_specialist', mcxv2j4fnpq_apple_silicon_mac_:'image_specialist' };
  }
  renderCompWizard();
  toast('Preset staged — click Apply Routing Live!');
}
async function loadCompWizard() {
  try {
    const r = await fetch('/fleet/routing').then(x=>x.json());
    if (r && r.ok && r.config) COMP_ROUTING = r.config;
  } catch {}
  renderCompWizard();
}
async function applyCompWizard() {
  if ($('compPrio')) COMP_ROUTING.priorityMode = $('compPrio').value;
  if ($('compAutoCharEvo')) COMP_ROUTING.autoCharacterEvolution = $('compAutoCharEvo').checked;
  COMP_ROUTING.episodeAssignments = { '5': COMP_ROUTING.workloads.part5Video || 'nvidia_cuda', '6': COMP_ROUTING.workloads.part6Video || 'apple_mlx_mps' };
  const r = await fetch('/fleet/routing', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(COMP_ROUTING) }).then(x=>x.json());
  toast(r.ok ? 'Fleet Routing Applied Live across Cloud Studio & Companions!' : ('Error: ' + (r.detail || r.error)));
  loadAll();
}

// BEGIN FORGE DESK

function forgeDesk(host, initial) {
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>'+
    ':host{display:block;color:#edece8;font:14px/1.5 system-ui;margin:16px 0}details{background:#121619;border:1px solid #34393d;border-radius:14px;overflow:hidden}summary{cursor:pointer;padding:17px 20px;font-weight:600}small,output{color:#e6bb85;font:12px monospace;letter-spacing:1px}small{float:right}'+
    'section{padding:0 20px 20px}.desk{display:grid;grid-template-columns: minmax(0,2fr) minmax(235px,1fr);gap:20px;margin-top:14px}figure{margin:0;aspect-ratio:16/9;overflow:hidden;background:#050708;border-radius:8px}img,video{width:100%;height:100%;display:block}[hidden]{display:none!important}'+
    'nav,footer{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}button,.pick{cursor:pointer;color:inherit;background:#242a30;border:1px solid #3b4146;border-radius:7px;padding:9px 12px;font:inherit}button:hover,.pick:hover{border-color:#e6bb85}button[aria-pressed=true],.save{color:#1d1710;background:#e6bb85}nav button{flex:1;min-width:80px;padding:8px;font-size:12px}'+
    'h2{font:26px Georgia;margin:4px 0}p{color:#abb7bf;margin:7px 0 15px}label{display:block;margin:10px 0}output{float:right}input{width:100%;accent-color:#e6bb85;margin:8px 0}aside{padding:4px} @media(max-width:760px){.desk{grid-template-columns:1fr}small{float:none;display:block}}</style>'+
    '<details><summary><small>EP 91 · 20 SEC · C++</small>World Engine 0.2 &nbsp; / &nbsp; The Forge</summary><section>'+
    '<label class="pick">Open Forge review (.html)<input hidden type="file" accept=".html,video/mp4"></label><div role="status">Open the portable review to scout 65 angles, or load a rendered MP4.</div>'+
    '<div class="desk" hidden><div><figure><video playsinline controls></video><img hidden alt="Camera scout"></figure><nav></nav><p class="note"></p></div>'+
    '<aside><h2></h2><p class="cast"></p><div class="controls"></div><footer><button class="play">Watch take</button><button class="reset">Reset shot</button><button class="save">Save camera JSON</button></footer>'+
    '<p>Camera edits apply on the next local render. The current take stays unchanged.</p></aside></div></section></details>';
  const el=s=>root.querySelector(s), video=el('video'), image=el('img'), status=el('[role=status]');
  const shots={
  "world":"forge/0.2",
  "episode":91,
  "fps":24,
  "shots":[
    {"id":16,"name":"The offer","frames":108,"cast":[5,4],"orbit":[-6,4],"lens":1.06},
    {"id":17,"name":"The crucible","frames":84,"cast":[],"orbit":[4,-6],"lens":1.03},
    {"id":18,"name":"Two blows","frames":96,"cast":[6],"orbit":[-8,6],"lens":0.97},
    {"id":19,"name":"The band","frames":96,"cast":[],"orbit":[-9,9],"lens":1.09},
    {"id":20,"name":"Recognition","frames":96,"cast":[4],"orbit":[4,-4],"lens":1.04}
  ]
};
  const original=JSON.stringify(shots);
  const starts=[0,4.5,8,12,16];
  const names={4:'Celebrimbor',5:'Annatar',6:'Sauron · armored'};
  let views, index=0, url, edge=0;
  const buttons=shots.shots.map((s,i)=>{
    const b=document.createElement('button');
    b.textContent=s.id+' · '+s.name;
    b.onclick=()=>{video.pause();select(i);watch();video.currentTime=starts[i]};
    el('nav').append(b);
    return b;
  });
  const inputs=['Start orbit','End orbit','Lens scale'].map((name,k)=>{
    const label=document.createElement('label');
    label.innerHTML='<output></output>'+name+'<input type="range" aria-label="'+name+'">';
    const r=label.lastChild;
    Object.assign(r,k===2?{min:.7,max:2,step:.01}:{min:-30,max:30,step:1});
    r.oninput=()=>{
      const shot=shots.shots[index];
      if(k<2){edge=k;shot.orbit[k]=+r.value}else shot.lens=+r.value;
      select(index);
      scout();
    };
    el('.controls').append(label);
    return r;
  });
  function select(i){
    index=i;
    const s=shots.shots[i];
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    el('h2').textContent=s.name;
    el('.cast').textContent=(s.cast.map(c=>names[c]).join(' + ')||'Detail')+'  /  '+s.frames+' frames';
    inputs.forEach((r,k)=>{
      r.value=k<2?s.orbit[k]:s.lens;
      r.previousSibling.textContent=r.value+(k<2?'°':'×');
    });
  }
  function scout(){
    video.pause();
    if(!views)return;
    const s=shots.shots[index], slot=Math.round(s.orbit[edge]/5)+6;
    video.hidden=true;image.hidden=false;
    image.src='data:image/jpeg;base64,'+views[index][slot];
    image.style.transform='scale('+s.lens/.7+')';
    el('.note').textContent='Scout still · '+(slot*5-30)+'° · nearest 5° view at a fixed moment. Lens crop approximates framing.';
  }
  function watch(){
    video.hidden=false;image.hidden=true;
    el('.note').textContent='Rendered take · 24 fps · original Forge mix';
  }
  el('.play').onclick=()=>{watch();video.currentTime=starts[index];video.play()};
  el('.reset').onclick=()=>{shots.shots[index]=JSON.parse(original).shots[index];select(index);scout()};
  el('.save').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(shots,null,2)],{type:'application/json'}));
    a.download='Forge-cameras.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  video.ontimeupdate=()=>{
    if(!video.paused){const i=starts.filter(t=>t<=video.currentTime).length-1;if(i!==index)select(i)}
  };
  video.onerror=()=>status.textContent='Cannot play this file. Choose the Forge review or an H.264 MP4.';
  function load(data,file){
    if(data && (!Array.isArray(data.views)||data.views.length!==5||
      !data.views.every(row=>Array.isArray(row)&&row.length===13&&row.every(j=>typeof j==='string'&&j.startsWith('/9j/')))||
      typeof data.movie!=='string'||!data.movie.startsWith('AAAA')))throw Error();
    if(url)URL.revokeObjectURL(url);
    views=data?.views;
    video.src=file?(url=URL.createObjectURL(file)):'data:video/mp4;base64,'+data.movie;
    el('.desk').hidden=false;select(0);watch();
    status.textContent=views?'65 C++ scout views · Adjust a slider to inspect an angle.':'Playback only · Open the HTML review for camera scouting.';
  }
  el('input[type=file]').onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f)return;
      if(f.name.toLowerCase().endsWith('.mp4'))return load(null,f);
      if(f.size>150000000)throw Error();
      const raw=(await f.text()).split('<script id="forge-data" type="application/json">')[1];
      load(JSON.parse(raw.split('<'+'/script>')[0]));
    }catch{status.textContent='Choose a MovieTime Forge 0.2 review HTML file.'}
  };
  el('details').ontoggle=e=>{if(!e.target.open)video.pause()};
  if(initial){el('details').open=true;load(initial)}
  return {video,dispose(){video.pause();if(url)URL.revokeObjectURL(url);host.remove()}};
}
forgeDesk(document.getElementById('forgeWorld'));
// END FORGE DESK
loadAll();
loadCompWizard();
loadStoryboard(5);
setInterval(() => { if (!document.hidden) loadAll(); }, 10000);
</script>
</body>
</html>
"""

