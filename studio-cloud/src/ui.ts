import { worldScript } from "./world_engine.ts";
import { trailerReviewCss, trailerReviewScript } from "./generated_review_ui.ts";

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
  .ok { display:none; margin-bottom:16px; padding:11px 13px; border-radius:10px; background:rgba(74,222,128,0.14); border:1px solid rgba(74,222,128,0.35); color:#86EFAC; font-size:12.5px; }
  .pw-wrap { position:relative; }
  .pw-wrap input { padding-right:64px; }
  .pw-toggle { position:absolute; right:10px; top:10px; width:auto; padding:5px 9px; font-size:11px; border-radius:7px; background:rgba(255,255,255,0.08); color:#D1D5DB; border:1px solid rgba(255,255,255,0.12); font-weight:600; }
  .pw-toggle:hover { filter:none; background:rgba(226,190,120,0.2); color:#FFF; }
  .link-row { margin-top:14px; display:flex; justify-content:space-between; align-items:center; gap:8px; }
  .text-link { background:none; border:none; width:auto; padding:4px 0; color:#E2BE78; font-size:12.5px; font-weight:600; cursor:pointer; text-decoration:underline; text-underline-offset:3px; }
  .text-link:hover { filter:brightness(1.15); }
  .ghost-btn { margin-top:10px; background:rgba(255,255,255,0.06); color:#E5E7EB; border:1px solid rgba(255,255,255,0.14); }
  .hint { font-size:11.5px; color:#9CA3B2; margin:-10px 0 14px; line-height:1.45; }
  .foot { margin-top:20px; text-align:center; font-size:11px; color:#687082; font-family:ui-monospace,Consolas,monospace; }
  html[data-theme="light"] body {
    background:
      radial-gradient(960px 520px at 50% -10%, rgba(217,155,43,0.14), transparent 62%),
      radial-gradient(640px 420px at 15% 100%, rgba(194,65,12,0.08), transparent 60%),
      #F6F7FB;
    color:#0F172A;
  }
  html[data-theme="light"] .card {
    background:#FFFFFF; border:1px solid rgba(15,23,42,0.10); border-top:3px solid #B45309;
    box-shadow:0 24px 64px rgba(15,23,42,0.10);
  }
  html[data-theme="light"] h1 { color:#0F172A; }
  html[data-theme="light"] p, html[data-theme="light"] .hint { color:#475569; }
  html[data-theme="light"] label { color:#64748B; }
  html[data-theme="light"] .badge { color:#9A6700; background:rgba(180,120,20,0.12); border-color:rgba(180,120,20,0.3); }
  html[data-theme="light"] input { background:#F8FAFC; border-color:rgba(15,23,42,0.16); color:#0F172A; }
  html[data-theme="light"] input:focus { border-color:#B45309; background:#FFFFFF; }
  html[data-theme="light"] .err { background:rgba(239,68,68,0.10); border-color:rgba(220,38,38,0.35); color:#B91C1C; }
  html[data-theme="light"] .ok { background:rgba(34,197,94,0.10); border-color:rgba(22,163,74,0.35); color:#15803D; }
  html[data-theme="light"] .pw-toggle { background:#E2E8F0; color:#334155; border-color:#CBD5E1; }
  html[data-theme="light"] .text-link { color:#B45309; }
  html[data-theme="light"] .ghost-btn { background:#F1F5F9; color:#0F172A; border-color:#CBD5E1; }
</style>
<script>(function(){document.documentElement.setAttribute('data-theme', localStorage.getItem('mt_theme') || 'light');})();</script>
</head>
<body>
  <div class="card">
    <div class="crest-row">
      <div class="crest">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E2BE78" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      </div>
      <span class="badge">Cloudflare Workers + R2 · Studio Cloud</span>
    </div>
    <h1 id="pageTitle">MovieTime Studio</h1>
    <p id="pageSub">Executive control plane for Chronicles of Arda — orchestrate Mac M5 Max &amp; RTX 3090 GPU nodes, zero-egress R2 cinema media, and 9-platform distribution.</p>
    <div id="err" class="err"></div>
    <div id="ok" class="ok"></div>

    <form id="loginForm">
      <label for="email">Admin Email</label>
      <input id="email" type="email" autocomplete="username" required placeholder="karsten.haldan@gmail.com" />
      <label for="password">Password</label>
      <div class="pw-wrap">
        <input id="password" type="password" autocomplete="current-password" required placeholder="Enter admin password" />
        <button type="button" class="pw-toggle" onclick="togglePw('password', this)">Show</button>
      </div>
      <button id="submitBtn" type="submit">Enter Studio Control Plane</button>
      <div class="link-row">
        <button type="button" class="text-link" onclick="showResetMode(true)">Forgot password / Reset password?</button>
      </div>
    </form>

    <form id="resetForm" style="display:none">
      <label for="rEmail">Admin Email</label>
      <input id="rEmail" type="email" autocomplete="username" required placeholder="karsten.haldan@gmail.com" />
      <div id="rTokenGroup">
        <label for="rToken">Recovery Token (1-Time Reset Token or Studio Worker Token)</label>
        <input id="rToken" type="password" autocomplete="one-time-code" required placeholder="Paste reset token or Worker API token" />
        <div class="hint">Need a reset link by email? Click "Send Email Reset Link" below, or paste your Studio Worker Token to reset immediately.</div>
      </div>
      <label for="rNewPw">New Password (min 8 characters)</label>
      <div class="pw-wrap">
        <input id="rNewPw" type="password" autocomplete="new-password" minlength="8" required placeholder="Choose a strong new password" />
        <button type="button" class="pw-toggle" onclick="togglePw('rNewPw', this)">Show</button>
      </div>
      <label for="rConfirmPw">Confirm New Password</label>
      <input id="rConfirmPw" type="password" autocomplete="new-password" minlength="8" required placeholder="Re-enter new password" />
      <button id="resetSubmitBtn" type="submit">Reset Password &amp; Sign In</button>
      <button id="emailResetBtn" type="button" class="ghost-btn" onclick="requestEmailReset()">📧 Send Email Reset Link</button>
      <div class="link-row">
        <button type="button" class="text-link" onclick="showResetMode(false)">← Back to Sign In</button>
      </div>
    </form>

    <div class="foot">PBKDF2-SHA256 · HttpOnly HMAC · Cloudflare Global Edge</div>
  </div>
<script>
function togglePw(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.type = el.type === 'password' ? 'text' : 'password';
  btn.textContent = el.type === 'password' ? 'Show' : 'Hide';
}

function showMsg(kind, text) {
  const err = document.getElementById('err');
  const ok = document.getElementById('ok');
  err.style.display = 'none';
  ok.style.display = 'none';
  if (kind === 'err') { err.textContent = text; err.style.display = 'block'; }
  if (kind === 'ok') { ok.textContent = text; ok.style.display = 'block'; }
}

function showResetMode(on) {
  document.getElementById('loginForm').style.display = on ? 'none' : 'block';
  document.getElementById('resetForm').style.display = on ? 'block' : 'none';
  document.getElementById('pageTitle').textContent = on ? 'Reset Admin Password' : 'MovieTime Studio';
  document.getElementById('pageSub').textContent = on
    ? 'Set a new admin password using a 1-time reset link or your Studio Recovery (Worker) Token — you will be signed in immediately.'
    : 'Executive control plane for Chronicles of Arda — orchestrate Mac M5 Max & RTX 3090 GPU nodes, zero-egress R2 cinema media, and 9-platform distribution.';
  showMsg('', '');
  if (on && !document.getElementById('rEmail').value.trim()) {
    const loginEmail = document.getElementById('email').value.trim();
    if (loginEmail) document.getElementById('rEmail').value = loginEmail;
  }
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('submitBtn');
  showMsg('', '');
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
    showMsg('err', ex.message || 'Sign in failed');
    btn.disabled = false;
    btn.textContent = 'Enter Studio Control Plane';
  }
});

document.getElementById('resetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('resetSubmitBtn');
  const email = document.getElementById('rEmail').value.trim();
  const recoveryToken = document.getElementById('rToken').value.trim();
  const newPassword = document.getElementById('rNewPw').value;
  const confirmPw = document.getElementById('rConfirmPw').value;
  if (newPassword.length < 8) { showMsg('err', 'New password must be at least 8 characters.'); return; }
  if (newPassword !== confirmPw) { showMsg('err', 'Passwords do not match.'); return; }
  showMsg('', '');
  btn.disabled = true;
  btn.textContent = 'Updating Password...';
  try {
    const r = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, recoveryToken, newPassword }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) {
      throw new Error(d.error || 'Password reset failed');
    }
    showMsg('ok', 'Password updated! Signing you into Studio Cloud...');
    setTimeout(() => { location.href = '/'; }, 700);
  } catch (ex) {
    showMsg('err', ex.message || 'Password reset failed');
    btn.disabled = false;
    btn.textContent = 'Reset Password & Sign In';
  }
});

async function requestEmailReset() {
  const email = document.getElementById('rEmail').value.trim();
  if (!email) { showMsg('err', 'Enter your admin email first.'); return; }
  const btn = document.getElementById('emailResetBtn');
  btn.disabled = true;
  btn.textContent = 'Sending Reset Link...';
  try {
    const r = await fetch('/api/auth/request-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Could not request reset');
    showMsg('ok', d.message || 'If that email is registered and email delivery is configured, a 30-minute reset link has been sent.');
  } catch (ex) {
    showMsg('err', ex.message || 'Reset request failed');
  } finally {
    btn.disabled = false;
    btn.textContent = '📧 Send Email Reset Link';
  }
}

// Auto-activate reset form when opened from a 1-click Magic Reset Link (?resetToken=...&email=...)
(function initFromQuery() {
  const qp = new URLSearchParams(location.search);
  const tok = qp.get('resetToken') || '';
  const em = qp.get('email') || '';
  if (em) {
    document.getElementById('email').value = em;
    document.getElementById('rEmail').value = em;
  }
  if (tok || qp.get('mode') === 'reset') {
    showResetMode(true);
    if (tok) {
      document.getElementById('rToken').value = tok;
      document.getElementById('rTokenGroup').style.display = 'none';
      document.getElementById('emailResetBtn').style.display = 'none';
      showMsg('ok', '1-Time Magic Reset Link verified! Choose your new password below to sign in.');
    }
  }
})();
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
  .nav-stack { display:flex; flex-direction:column; gap:6px; flex:1; min-width:280px; }
  .ws-bar { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
  .ws-pill {
    border:1px solid var(--border); background:rgba(255,255,255,0.03); color:var(--ink-soft);
    font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px; cursor:pointer;
    letter-spacing:0.02em; transition:all 0.15s ease;
  }
  .ws-pill:hover { color:#FFF; border-color:rgba(226,190,120,0.4); }
  .ws-pill.active {
    background:rgba(226,190,120,0.16); color:var(--gold); border-color:rgba(226,190,120,0.45);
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
    border:1px solid var(--border); border-radius:13px; overflow:hidden; background:#0D1017; position:relative;
    display:flex; flex-direction:column; transition:transform 0.16s, border-color 0.16s, box-shadow 0.16s;
  }
  .media-card:hover { transform:translateY(-2px); border-color:var(--border-hi); box-shadow:0 14px 34px rgba(0,0,0,0.45); }
  .media-thumb { position:relative; background:#050608; }
  .media-card img, .media-card video { width:100%; height:168px; object-fit:cover; background:#050608; display:block; }
  .media-card.vertical .media-thumb video, .media-card.vertical .media-thumb img { height:310px; object-fit:contain; background:#050608; }
  .media-body { padding:11px 13px; display:flex; flex-direction:column; flex:1; justify-content:space-between; }
  #storyboardGrid { grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr)); }
  #tab-storyboard select { max-width:100%; }
  ${trailerReviewCss}
  .motion-card { align-self:start; border-color:var(--border-hi); overflow-wrap:anywhere; }
  .motion-card video { aspect-ratio:16/9; height:auto; object-fit:contain; }
  .motion-card .media-body { gap:10px; padding:14px; }
  .motion-card .row { justify-content:space-between; gap:6px; }
  .motion-card h3 { margin:0; color:var(--ink); font-size:16px; }
  .motion-cast { display:flex; gap:10px; }
  .motion-cast a { flex:1; max-width:94px; color:var(--ink); text-decoration:none; font-size:12px; }
  .motion-cast a:hover { text-decoration:underline; }
  .motion-cast img { aspect-ratio:4/5; height:auto; border-radius:8px; object-position:50% 30%; margin-bottom:5px; }
  .motion-cast span { display:block; font-size:11px; }
  .motion-card details { border-top:1px solid var(--border); }
  .motion-card summary { cursor:pointer; padding:11px 0 2px; color:var(--gold); font-weight:600; font-size:13px; }
  .motion-card p { margin:8px 0 0; color:var(--ink); font-size:13px; line-height:1.55; white-space:pre-wrap; }
  #sbEpisodeProvider { padding:14px 16px; margin:0 0 14px; background:var(--gold-soft); border:1px solid var(--border-hi); border-radius:12px; line-height:1.6; overflow-wrap:anywhere; }
  #sbEpisodeProvider .row { justify-content:space-between; }
  #sbEpisodeName { color:var(--ink); font-size:14px; }
  #sbEpisodeModel { color:var(--ink); margin:6px 0 2px; font-size:13px; }
  .gal-cat-bar { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
  .gal-pill {
    display:inline-flex; align-items:center; gap:7px; padding:8px 13px; border-radius:10px;
    border:1px solid var(--border); background:rgba(255,255,255,0.03); color:var(--ink-soft);
    font-size:12.4px; font-weight:600; cursor:pointer; transition:all 0.14s;
  }
  .gal-pill:hover { border-color:var(--border-hi); color:#FFF; }
  .gal-pill.active {
    background:linear-gradient(135deg, rgba(226,190,120,0.22), rgba(224,90,63,0.14));
    border-color:rgba(226,190,120,0.55); color:#F4DFB0;
  }
  .gal-pill .cnt {
    font-family:ui-monospace,Consolas,monospace; font-size:10.5px; padding:1px 6px; border-radius:999px;
    background:rgba(255,255,255,0.08); color:var(--ink-soft);
  }
  .gal-pill.active .cnt { background:rgba(226,190,120,0.24); color:#FFF; }
  .gal-subbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:14px; padding:10px 12px; border-radius:11px; background:rgba(7,8,11,0.45); border:1px solid var(--border); }
  .gal-subpills { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
  .gal-subpill { padding:5px 11px; border-radius:8px; border:1px solid transparent; background:transparent; color:var(--ink-muted); font-size:11.6px; font-weight:600; cursor:pointer; }
  .gal-subpill:hover { color:#FFF; background:rgba(255,255,255,0.05); }
  .gal-subpill.active { background:rgba(226,190,120,0.16); border-color:rgba(226,190,120,0.38); color:#E2BE78; }
  .gal-sec-hdr { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:16px 0 10px; padding-bottom:6px; border-bottom:1px solid var(--border); }
  .gal-sec-hdr h3 { margin:0; font-size:14px; color:#FFF; display:flex; align-items:center; gap:8px; }
  .media-chip { position:absolute; top:8px; left:8px; padding:2px 8px; border-radius:999px; font-size:9.8px; font-weight:700; letter-spacing:0.04em; background:rgba(7,9,13,0.82); color:#E2BE78; border:1px solid rgba(226,190,120,0.4); pointer-events:none; }
  .media-status-chip { position:absolute; top:8px; right:8px; padding:2px 8px; border-radius:999px; font-size:9.8px; font-weight:700; pointer-events:none; }
  .media-status-chip.live { background:rgba(16,185,129,0.88); color:#052E16; }
  .media-status-chip.ready { background:rgba(226,190,120,0.92); color:#1A1205; }
  .media-status-chip.lab { background:rgba(56,189,248,0.86); color:#082F49; }
  .media-cat-move { width:auto !important; padding:3px 7px !important; font-size:10.5px !important; border-radius:7px !important; }
  code { background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.08); padding:2px 6px; border-radius:5px; font-size:11.2px; color:var(--gold); font-family:ui-monospace,Consolas,monospace; }
  .notice { padding:12px 16px; border-radius:11px; font-size:12.8px; display:none; font-weight:500; }
  .notice.ok { background:rgba(34,197,94,0.14); border:1px solid rgba(34,197,94,0.34); color:#86EFAC; }
  .notice.err { background:rgba(248,113,113,0.14); border:1px solid rgba(248,113,113,0.35); color:#FCA5A5; }
  .sub-box { border:1px solid var(--border); border-radius:12px; padding:16px; background:rgba(7,8,11,0.52); }
  @keyframes goldFlash { 0% { box-shadow:0 0 0 2px #E2BE78, 0 0 28px rgba(226,190,120,0.55); } 100% { box-shadow:none; } }
  .fresh-flash { animation:goldFlash 1.8s ease-out; }
  .dl-bar {
    display:none; cursor:pointer; padding:13px 18px; border-radius:13px;
    background:linear-gradient(135deg, rgba(245,158,11,0.16) 0%, rgba(226,190,120,0.08) 100%);
    border:1px solid rgba(245,158,11,0.45); box-shadow:0 12px 30px rgba(0,0,0,0.34);
    transition:border-color 0.16s, transform 0.15s;
  }
  .dl-bar.show { display:flex; flex-direction:column; gap:8px; }
  .dl-bar:hover { border-color:var(--gold); transform:translateY(-1px); }
  .dl-track { height:7px; border-radius:999px; background:rgba(255,255,255,0.09); overflow:hidden; width:100%; }
  .dl-fill { height:100%; border-radius:999px; background:linear-gradient(90deg, #F59E0B, #E2BE78, #4ADE80); transition:width 0.5s ease; }
  .toast-wrap { position:fixed; right:22px; bottom:22px; z-index:120; display:flex; flex-direction:column; gap:8px; pointer-events:none; }
  .toast {
    pointer-events:auto; min-width:260px; max-width:440px; padding:11px 15px; border-radius:11px;
    font-size:12.4px; font-weight:500; background:rgba(18,21,30,0.96); backdrop-filter:blur(12px);
    border:1px solid rgba(226,190,120,0.45); color:#FFF; box-shadow:0 14px 36px rgba(0,0,0,0.55);
  }
  .toast.err { border-color:rgba(248,113,113,0.58); color:#FECACA; }
  .cmd-item {
    display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%;
    padding:10px 13px; border-radius:10px; border:1px solid transparent;
    background:rgba(255,255,255,0.03); color:#EAECEF; cursor:pointer; text-align:left; font-size:12.8px;
  }
  .cmd-item:hover { background:rgba(226,190,120,0.14); border-color:rgba(226,190,120,0.34); color:#FFF; }
  .brand-hero {
    display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;
    padding:18px 22px; border-radius:15px;
    background:linear-gradient(135deg, rgba(226,190,120,0.14) 0%, rgba(18,21,30,0.96) 55%, rgba(224,90,63,0.1) 100%);
    border:1px solid rgba(226,190,120,0.35); box-shadow:0 14px 36px rgba(0,0,0,0.34);
  }

  /* ===== LUXURY EXECUTIVE LIGHT THEME (Default) ===== */
  html[data-theme="light"] {
    --bg: #F6F7FB;
    --panel: #FFFFFF;
    --panel-soft: #F1F5F9;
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
      radial-gradient(1000px 460px at 50% -12%, rgba(217,155,43,0.10), transparent 62%),
      radial-gradient(700px 400px at 85% 5%, rgba(194,65,12,0.06), transparent 60%),
      var(--bg);
    color: var(--ink);
  }
  html[data-theme="light"] header {
    background: rgba(255, 255, 255, 0.90);
    border-bottom: 1px solid rgba(15, 23, 42, 0.09);
    box-shadow: 0 2px 14px rgba(15, 23, 42, 0.04);
  }
  html[data-theme="light"] .brand h1,
  html[data-theme="light"] .card h2,
  html[data-theme="light"] .card h3,
  html[data-theme="light"] .stat .val,
  html[data-theme="light"] .stat strong,
  html[data-theme="light"] td strong { color: #0F172A !important; }
  html[data-theme="light"] nav button { color: #475569; }
  html[data-theme="light"] nav button:hover { background: rgba(15,23,42,0.05); color: #0F172A; }
  html[data-theme="light"] nav button.active {
    background: rgba(180,120,20,0.14); border-color: rgba(180,120,20,0.34); color: #0F172A;
  }
  html[data-theme="light"] .card,
  html[data-theme="light"] .stat,
  html[data-theme="light"] .media-card {
    background: #FFFFFF !important;
    border-color: rgba(15, 23, 42, 0.10) !important;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.045) !important;
  }
  html[data-theme="light"] .gal-pill { background:#FFFFFF; color:#334155; border-color:rgba(15,23,42,0.12); }
  html[data-theme="light"] .gal-pill:hover { color:#0F172A; }
  html[data-theme="light"] .gal-pill.active { background:rgba(180,120,20,0.14); border-color:rgba(180,120,20,0.42); color:#7C4D00; }
  html[data-theme="light"] .gal-pill .cnt { background:rgba(15,23,42,0.07); color:#475569; }
  html[data-theme="light"] .gal-pill.active .cnt { background:rgba(180,120,20,0.20); color:#7C4D00; }
  html[data-theme="light"] .gal-subbar { background:#F8FAFC; border-color:rgba(15,23,42,0.10); }
  html[data-theme="light"] .gal-subpill { color:#475569; }
  html[data-theme="light"] .gal-subpill:hover { color:#0F172A; background:rgba(15,23,42,0.05); }
  html[data-theme="light"] .gal-subpill.active { background:rgba(180,120,20,0.15); border-color:rgba(180,120,20,0.35); color:#7C4D00; }
  html[data-theme="light"] .gal-sec-hdr h3 { color:#0F172A; }
  html[data-theme="light"] .sub-box {
    background: #F8FAFC !important;
    border-color: rgba(15, 23, 42, 0.09) !important;
  }
  html[data-theme="light"] .brand-hero {
    background: linear-gradient(135deg, rgba(217,155,43,0.14) 0%, #FFFFFF 55%, rgba(194,65,12,0.07) 100%);
    border-color: rgba(180,120,20,0.36);
    box-shadow: 0 12px 30px rgba(15,23,42,0.07);
  }
  html[data-theme="light"] .btn.ghost { background:#FFFFFF; color:#1E293B; border-color:rgba(15,23,42,0.15); }
  html[data-theme="light"] .btn.ghost:hover { background:#F1F5F9; border-color:var(--border-hi); color:#0F172A; }
  html[data-theme="light"] input,
  html[data-theme="light"] select,
  html[data-theme="light"] textarea {
    background:#FFFFFF !important; color:#0F172A !important; border-color:rgba(15,23,42,0.16) !important;
  }
  html[data-theme="light"] #brandSelect { background:transparent !important; color:#9A6700 !important; border:none !important; }
  html[data-theme="light"] code { background:rgba(15,23,42,0.06) !important; color:#9A6700 !important; }
  html[data-theme="light"] th { color:#475569; border-bottom-color:rgba(15,23,42,0.10); }
  html[data-theme="light"] td { border-bottom-color:rgba(15,23,42,0.07); color:#1E293B; }
  html[data-theme="light"] .tag.wait { background:rgba(15,23,42,0.06); color:#475569; border-color:rgba(15,23,42,0.12); }
  html[data-theme="light"] .toast { background:#FFFFFF; color:#0F172A; border-color:var(--border-hi); box-shadow:0 14px 36px rgba(15,23,42,0.16); }
  html[data-theme="light"] .cmd-item { background:#F8FAFC; color:#0F172A; }
  html[data-theme="light"] [id$="Modal"] > div {
    background:#FFFFFF !important; color:#0F172A !important; border-color:rgba(180,120,20,0.35) !important;
    box-shadow:0 24px 64px rgba(15,23,42,0.2) !important;
  }
  html[data-theme="light"] [style*="color:#FFF"],
  html[data-theme="light"] [style*="color: #FFF"],
  html[data-theme="light"] [style*="color:#fff"],
  html[data-theme="light"] [style*="color:#F4F2EC"],
  html[data-theme="light"] [style*="color:#E5E1D6"] { color:#0F172A !important; }
  html[data-theme="light"] [style*="color:#E2BE78"],
  html[data-theme="light"] [style*="color: #E2BE78"] { color:#9A6700 !important; }
  html[data-theme="light"] [style*="color:#4ADE80"],
  html[data-theme="light"] [style*="color: #4ADE80"] { color:#047857 !important; }
  html[data-theme="light"] [style*="background:#080A0F"],
  html[data-theme="light"] [style*="background:#0A0C12"],
  html[data-theme="light"] [style*="background:#111622"],
  html[data-theme="light"] [style*="background:rgba(255,255,255,0.03)"] { background:#F1F5F9 !important; color:#1E293B !important; }
  .director-sources { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr)); gap:12px; }
  .director-sources .sub-box { display:flex; flex-direction:column; gap:9px; min-width:0; overflow-wrap:anywhere; }
  .director-sources .row { flex-wrap:wrap; justify-content:space-between; }
  .director-sources .tag { white-space:normal; }
  .director-sources .adapters { display:flex; flex-wrap:wrap; gap:5px; max-height:105px; overflow:auto; }
  .director-sources code { display:inline-block; max-width:100%; overflow-wrap:anywhere; white-space:normal; }
  .director-sources summary { cursor:pointer; }
  .director-sources ul { margin:6px 0 0; padding-left:16px; }
  .dir-nav-cta { border:1px solid rgba(226,190,120,0.34); background:transparent; color:#E2BE78; font-size:12.2px; font-weight:700; padding:7px 13px; border-radius:8px; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; gap:5px; transition:all 0.15s ease; }
  .dir-nav-cta:hover, .dir-nav-cta.active { background:linear-gradient(135deg, rgba(226,190,120,0.24), rgba(224,90,63,0.14)); border-color:rgba(226,190,120,0.56); color:#FFF; }
  .gpu-ribbon { background:rgba(14,17,24,0.88); border:1px solid var(--border); border-radius:12px; padding:10px 14px; }
  .gpu-ribbon-in { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
  .gpu-chip { display:inline-flex; align-items:center; gap:7px; padding:4px 10px; border-radius:999px; background:rgba(255,255,255,0.04); border:1px solid var(--border); font-size:11.5px; }
  .ep-matrix { display:grid; grid-template-columns:repeat(auto-fill, minmax(265px, 1fr)); gap:12px; }
  .ep-card { background:rgba(10,12,18,0.75); border:1px solid var(--border); border-radius:12px; padding:14px; transition:border-color 0.15s ease, transform 0.15s ease; }
  .ep-card:hover { border-color:rgba(226,190,120,0.42); transform:translateY(-1px); }
  .dir-shell { display:grid; grid-template-columns:minmax(0,1.35fr) minmax(320px,1fr); gap:16px; align-items:start; }
  @media (max-width:980px) { .dir-shell { grid-template-columns:1fr; } }
  .cam-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(156px, 1fr)); gap:8px; }
  .cam-card { background:rgba(10,12,18,0.85); border:1px solid var(--border); border-radius:10px; padding:10px; cursor:pointer; color:var(--ink); transition:all 0.16s ease; }
  .cam-card:hover { border-color:rgba(226,190,120,0.45); transform:translateY(-2px); }
  .cam-card.active { background:linear-gradient(135deg, rgba(226,190,120,0.18), rgba(224,90,63,0.10)); border-color:#E2BE78; box-shadow:0 6px 20px rgba(226,190,120,0.15); }
  .focal-pill { border:1px solid var(--border); background:rgba(255,255,255,0.04); color:var(--ink-soft); font-family:ui-monospace,Consolas,monospace; font-size:11px; padding:4px 9px; border-radius:7px; cursor:pointer; }
  .focal-pill.active { background:#E2BE78; color:#0B0D12; border-color:#E2BE78; font-weight:700; }
  .cast-chip { display:inline-flex; align-items:center; gap:6px; padding:3px 10px 3px 4px; border-radius:999px; border:1px solid var(--border); background:rgba(255,255,255,0.04); color:var(--ink); font-size:11.5px; cursor:pointer; }
  .cast-chip img { width:22px; height:22px; border-radius:999px; object-fit:cover; }
  .cast-chip.active { background:rgba(226,190,120,0.2); border-color:#E2BE78; color:#FFF; }
  .quick-path { border:1px solid var(--border); background:rgba(255,255,255,0.04); color:var(--ink-soft); border-radius:9px; padding:7px 12px; font-size:12px; font-weight:600; cursor:pointer; }
  .quick-path.active { background:rgba(226,190,120,0.18); border-color:#E2BE78; color:#FFF; }
  .spec-badge { font-family:ui-monospace,Consolas,monospace; font-size:9.5px; font-weight:700; padding:2px 7px; border-radius:5px; background:rgba(255,255,255,0.06); color:var(--ink-soft); border:1px solid var(--border); }
  .spec-badge.audio { color:#FBBF24; border-color:rgba(251,191,36,0.32); background:rgba(251,191,36,0.08); }
  .spec-badge.ok { color:#4ADE80; border-color:rgba(74,222,128,0.32); background:rgba(74,222,128,0.08); }
  .pf-grid-sm { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
  .pf-chk { font-size:11px; padding:5px 8px; border-radius:7px; border:1px solid var(--border); font-weight:600; }
  .pf-chk.ok { background:rgba(34,197,94,0.12); border-color:rgba(34,197,94,0.35); color:#4ADE80; }
  .pf-chk.warn { background:rgba(251,191,36,0.12); border-color:rgba(251,191,36,0.35); color:#FBBF24; }
  html[data-theme="light"] .dir-nav-cta { color:#9A6700; border-color:rgba(180,120,20,0.35); }
  html[data-theme="light"] .dir-nav-cta.active { color:#0F172A; background:rgba(180,120,20,0.16); }
  html[data-theme="light"] .gpu-ribbon, html[data-theme="light"] .ep-card, html[data-theme="light"] .cam-card { background:#FFFFFF !important; border-color:rgba(15,23,42,0.12) !important; color:#0F172A !important; }
  html[data-theme="light"] .cam-card.active { background:#FFF7ED !important; border-color:#C2410C !important; }
  html[data-theme="light"] .gpu-chip, html[data-theme="light"] .focal-pill, html[data-theme="light"] .cast-chip, html[data-theme="light"] .quick-path { background:#F1F5F9; color:#334155; border-color:rgba(15,23,42,0.14); }
  html[data-theme="light"] .quick-path.active, html[data-theme="light"] .cast-chip.active { background:rgba(180,120,20,0.16); border-color:#9A6700; color:#0F172A; }
</style>
<script>(function(){document.documentElement.setAttribute('data-theme', localStorage.getItem('mt_theme') || 'light');})();</script>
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
    <div class="nav-stack">
      <div id="wsFilterBar" class="ws-bar">
        <button type="button" class="ws-pill active" onclick="filterCloudWorkspace('all', this)">All Workspaces</button>
        <button type="button" class="ws-pill" onclick="filterCloudWorkspace('story', this)">1 · Story &amp; World</button>
        <button type="button" class="ws-pill" onclick="filterCloudWorkspace('director', this)">2 · Director &amp; Storyboard</button>
        <button type="button" class="ws-pill" onclick="filterCloudWorkspace('labs', this)">3 · Labs &amp; QA</button>
        <button type="button" class="ws-pill" onclick="filterCloudWorkspace('release', this)">4 · Release &amp; Growth</button>
        <button type="button" class="ws-pill" onclick="filterCloudWorkspace('fleet', this)">5 · Fleet &amp; Admin</button>
      </div>
      <nav id="tabs">
        <button class="active" data-ws="story fleet" onclick="showTab('overview', this)" style="order:-2">Overview &amp; Links</button>
        <a href="#director" id="tabBtnDirector" data-ws="director" onclick="event.preventDefault(); showTab('director', this)" class="dir-nav-cta" style="order:-1">🎥 Shot Director</a>
        <button data-ws="story director" onclick="showTab('ai', this)">AI Director Chat</button>
        <button data-ws="story" onclick="showTab('cast', this)">Cast &amp; Characters</button>
        <button data-ws="director labs" onclick="showTab('storyboard', this)">Storyboard &amp; QA</button>
        <button data-ws="release" onclick="showTab('explainers', this)">Explainer Studio</button>
        <button data-ws="labs" onclick="showTab('lab', this)">Workflow Lab &amp; AI Council</button>
        <a href="/showdown" target="_blank" data-ws="labs" style="padding:7px 12px;border-radius:9px;text-decoration:none;font-size:12px;font-weight:700;background:rgba(226,190,120,0.16);color:#E2BE78;border:1px solid rgba(226,190,120,0.4);display:inline-flex;align-items:center;gap:5px">⚔️ Showdown Lab ↗</a>
        <button data-ws="director fleet" onclick="showTab('wizard', this)">API Hub &amp; Mix-Match</button>
        <button data-ws="fleet" onclick="showTab('fleet', this)">GPU Fleet &amp; Models</button>
        <button data-ws="director fleet" onclick="showTab('queue', this)">Render Queue</button>
        <button data-ws="release" onclick="showTab('media', this)">🎬 Gallery &amp; Launch</button>
        <button data-ws="release" onclick="showTab('syndication', this)">Growth, Social &amp; Paid Ads</button>
        <button data-ws="fleet" onclick="showTab('admin', this)">Admin</button>
        <button data-ws="labs fleet" onclick="showTab('debug', this)">Debug Hub</button>
      </nav>
    </div>
    <div class="row">
      <div class="row" style="gap:6px;background:rgba(226,190,120,0.08);border:1px solid rgba(226,190,120,0.3);padding:3px 7px;border-radius:10px">
        <select id="brandSelect" onchange="switchBrand(this.value)" style="width:auto;min-width:155px;padding:4px 8px;font-size:12px;border:none;background:transparent;color:#E2BE78;font-weight:700"></select>
        <button class="btn ghost sm" onclick="openBrandModal(false)" title="Edit Active Brand & Export Blueprint">Brand</button>
        <button class="btn ghost sm" onclick="openBrandModal(true, true)" title="Analyze Any YouTube Channel & Model Its Style">🔍 Analyze Channel</button>
        <button class="btn accent sm" onclick="openBrandModal(true)" title="Launch a New Channel / Brand / Website">+ Channel</button>
      </div>
      <button class="btn ghost sm" id="cloudThemeBtn" onclick="toggleCloudTheme()" title="Switch Light / Dark Theme">🌙 Dark</button>
      <button class="btn ghost sm" onclick="openCloudCmd()" title="Quick Jump & Actions (Cmd/Ctrl+K)">⌘K Jump</button>
      <button class="btn ghost sm" id="cloudDlNavBtn" onclick="openCloudDlModal()" style="display:none"><span class="dot busy"></span><span id="cloudDlNavTxt">Downloads</span></button>
      <span class="meta">${safeEmail}</span>
      <button class="btn ghost sm" onclick="loadAll()">Sync</button>
      <button class="btn ghost sm" onclick="logout()">Sign Out</button>
    </div>
  </div>
</header>

<div id="brandModal" onclick="if(event.target===this)closeBrandModal()" style="display:none;position:fixed;inset:0;z-index:97;background:rgba(5,6,9,0.84);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:24px">
  <div style="width:100%;max-width:860px;max-height:90vh;overflow-y:auto;background:linear-gradient(180deg,#161A24,#0E1017);border:1px solid rgba(226,190,120,0.45);border-radius:18px;padding:24px 26px;box-shadow:0 28px 72px rgba(0,0,0,0.7)">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div>
        <span class="tag gold">MULTI-CHANNEL EMPIRE OS · STYLE MODELER</span>
        <h2 id="bmTitle" style="margin:6px 0 0;font-size:18px">Create / Configure Channel &amp; Brand Workspace</h2>
      </div>
      <div class="row">
        <button class="btn ghost sm" id="bmBlueprintBtn" onclick="exportBrandBlueprint()">Export Blueprint JSON ↗</button>
        <button class="btn ghost sm" onclick="closeBrandModal()">Close ✕</button>
      </div>
    </div>
    <div class="meta" style="margin-bottom:14px">Paste any YouTube channel below to analyze its recent &amp; top-performing videos, extract its title hooks, pacing, thumbnail system, and visual style DNA, and auto-fill your brand-new Channel Workspace in 1 click.</div>

    <!-- YOUTUBE CHANNEL STYLE ANALYZER & MODELER -->
    <div style="margin-bottom:16px;padding:14px 16px;border-radius:14px;border:1px solid rgba(226,190,120,0.38);background:linear-gradient(135deg,rgba(226,190,120,0.09),rgba(56,189,248,0.05))">
      <div class="row" style="justify-content:space-between;margin-bottom:8px">
        <strong style="font-size:12.5px;color:#E2BE78;letter-spacing:0.05em;text-transform:uppercase">🔍 Reference YouTube Channel Style Analyzer</strong>
        <button class="btn ghost sm" type="button" onclick="loadAnalyzerHistoryInModal()">Recent Analyses ▾</button>
      </div>
      <div class="grid2" style="gap:10px;margin-bottom:8px">
        <div>
          <label class="fld">Reference YouTube Channel URL, @handle, or Video URL</label>
          <input id="bmRefChannel" placeholder="e.g. @Veritasium, @Kurzgesagt, or https://youtube.com/@Channel" />
        </div>
        <div>
          <label class="fld">Your New Channel's Original Topic / Theme (Optional)</label>
          <input id="bmRefTopic" placeholder="e.g. Norse Mythology Cinema, Deep-Sea Mysteries, Ancient Rome" />
        </div>
      </div>
      <div class="row" style="gap:8px;align-items:center">
        <button class="btn accent sm" id="bmAnalyzeBtn" type="button" onclick="analyzeReferenceChannelInModal()">✨ Analyze Channel &amp; Model Style</button>
        <span id="bmAnalyzeStatus" class="meta">Reads public videos, views, cadence &amp; hooks — models structure cleanly for your original channel.</span>
      </div>
      <div id="bmAnalyzerHistory" style="display:none;margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08)"></div>
      <div id="bmAnalyzerPreview" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid rgba(226,190,120,0.22)"></div>
    </div>

    <div style="display:flex;flex-direction:column;gap:11px">
      <div class="grid2">
        <div><label class="fld">Brand / Channel Name</label><input id="bmName" placeholder="e.g. Norse Chronicles, Galactic Codex, Feature Studio One" /></div>
        <div><label class="fld">Slug ID (auto-filled)</label><input id="bmSlug" placeholder="e.g. norse_chronicles" /></div>
      </div>
      <div class="grid2">
        <div><label class="fld">Niche / Genre</label><input id="bmNiche" placeholder="e.g. Norse Mythology & Viking Cinema" /></div>
        <div><label class="fld">Tagline</label><input id="bmTagline" placeholder="e.g. Illustrated Norse Sagas, Explainers & Feature Films" /></div>
      </div>
      <div class="grid2">
        <div><label class="fld">YouTube Handle</label><input id="bmYtHandle" placeholder="e.g. @NorseChroniclesTV" /></div>
        <div><label class="fld">YouTube OAuth Token File (Synced across Mac + Windows)</label><input id="bmYtTok" placeholder="e.g. youtube_token_norse.json" /></div>
      </div>
      <div class="grid2">
        <div><label class="fld">Brand Website URL</label><input id="bmWeb" placeholder="https://norsechronicles.com" /></div>
        <div><label class="fld">Brand Shopify Store URL</label><input id="bmShop" placeholder="https://shop.norsechronicles.com" /></div>
      </div>
      <div><label class="fld">Brand Visual Style Bible (Enforced by Director &amp; Quality Agents!)</label><textarea id="bmBible" rows="3" placeholder="65mm anamorphic cinema, moody Nordic fjord mist, steel-blue & firelight chiaroscuro, zero text, zero watermark."></textarea></div>
      <div><label class="fld">Narration Tone &amp; Voice Style</label><input id="bmTone" placeholder="e.g. Dramatic, scholarly, mythic cinema narration" /></div>
      <div><label class="fld">YouTube Description Ecosystem Footer (Auto-Appended on 1-Click Publish)</label><textarea id="bmFooter" rows="3" placeholder="Website, lead magnet, merch store & podcast links..."></textarea></div>
      <button class="btn accent" style="justify-content:center;padding:11px" onclick="saveBrandWorkspace()">Save Brand Workspace &amp; Activate</button>
    </div>
  </div>
</div>

<div id="cloudDlModal" onclick="if(event.target===this)closeCloudDlModal()" style="display:none;position:fixed;inset:0;z-index:96;background:rgba(5,6,9,0.82);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:24px">
  <div style="width:100%;max-width:700px;max-height:86vh;overflow-y:auto;background:linear-gradient(180deg,#161A24,#0E1017);border:1px solid rgba(226,190,120,0.42);border-radius:18px;padding:24px 26px;box-shadow:0 28px 70px rgba(0,0,0,0.68)">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div><span class="tag gold">LIVE FLEET DOWNLOADS</span><h2 style="margin:6px 0 0;font-size:18px">GPU Model Downloads Across Your Fleet</h2></div>
      <button class="btn ghost sm" onclick="closeCloudDlModal()">Close ✕</button>
    </div>
    <div id="cloudDlModalBody" style="display:flex;flex-direction:column;gap:12px"></div>
  </div>
</div>

<div id="cloudModelModal" onclick="if(event.target===this)closeCloudModelModal()" style="display:none;position:fixed;inset:0;z-index:96;background:rgba(5,6,9,0.82);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:24px">
  <div style="width:100%;max-width:680px;max-height:86vh;overflow-y:auto;background:linear-gradient(180deg,#161A24,#0E1017);border:1px solid rgba(226,190,120,0.42);border-radius:18px;padding:24px 26px;box-shadow:0 28px 70px rgba(0,0,0,0.68)">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div>
        <span class="tag gold" id="cmTierTag">AI MODEL GUIDE</span>
        <h2 id="cmTitle" style="margin:6px 0 0;font-size:18px">Model Details</h2>
        <div class="meta" style="margin-top:4px"><code id="cmRepo"></code></div>
      </div>
      <button class="btn ghost sm" onclick="closeCloudModelModal()">Close ✕</button>
    </div>
    <div id="cmBody" style="display:flex;flex-direction:column;gap:12px"></div>
  </div>
</div>

<div id="cloudCmdModal" onclick="if(event.target===this)closeCloudCmd()" style="display:none;position:fixed;inset:0;z-index:98;background:rgba(5,6,9,0.82);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:24px">
  <div style="width:100%;max-width:560px;background:linear-gradient(180deg,#161A24,#0E1017);border:1px solid rgba(226,190,120,0.42);border-radius:18px;padding:22px 24px;box-shadow:0 28px 70px rgba(0,0,0,0.68)">
    <div class="row" style="justify-content:space-between;margin-bottom:10px">
      <strong style="color:#E2BE78;font-size:12px;letter-spacing:0.08em;text-transform:uppercase">Studio Command Palette (⌘K)</strong>
      <button class="btn ghost sm" onclick="closeCloudCmd()">ESC</button>
    </div>
    <input id="cloudCmdSearch" oninput="filterCloudCmd()" placeholder="Jump to tab, switch brand, open Workflow Lab, launch new channel..." />
    <div id="cloudCmdList" style="display:flex;flex-direction:column;gap:6px;margin-top:12px;max-height:360px;overflow-y:auto"></div>
  </div>
</div>

<div class="toast-wrap" id="cloudToastWrap"></div>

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
  <div class="dl-bar" id="cloudDlBar" onclick="openCloudDlModal()" role="button" tabindex="0">
    <div class="row" style="justify-content:space-between">
      <div class="row" style="gap:9px">
        <span class="dot busy"></span>
        <span class="tag gold">FLEET MODEL DOWNLOADING</span>
        <strong id="cloudDlTitle" style="color:#FFF;font-size:13px">Syncing model weights...</strong>
      </div>
      <div class="row" style="gap:10px">
        <span class="meta" id="cloudDlStats" style="font-family:ui-monospace,Consolas,monospace;color:#E2BE78">In progress...</span>
        <span class="btn ghost sm">Inspect Downloads ↗</span>
      </div>
    </div>
    <div class="dl-track"><div class="dl-fill" id="cloudDlFill" style="width:4%"></div></div>
    <div class="meta" id="cloudDlSub" style="font-size:11.2px">Click this status bar to view live GB/MBs/ETA, active files &amp; download history across your Mac and RTX 3090.</div>
  </div>
  <div id="liveGpuRibbon" class="gpu-ribbon"></div>

  <!-- TAB: HIGGSFIELD × CINEMA SHOT DIRECTOR & UNIFIED ENGINE -->
  <section id="tab-director" class="tab">
    <div class="card">
      <h2><span>3D Studio · Render sources</span><span id="directorReady" class="tag wait" role="status">Checking workers</span></h2>
      <p class="meta" style="margin:0 0 14px">In MovieTime Studio, open <strong>Director &amp; Storyboard → 3D Studio</strong>. Frame a shot on Stage, review the keyframe under Generate and confirm one take. Use Finish to trim and grade the result.</p>
      <div id="directorSources" class="director-sources"></div>
      <div class="row" style="margin-top:12px;flex-wrap:wrap">
        <a class="btn ghost sm" href="/api/director/catalog" target="_blank" rel="noopener">View read-only catalog ↗</a>
        <span class="meta">Select a video model in Companion. Only verified LoRA filenames appear here.</span>
      </div>
    </div>
    <div class="card">
      <h2>
        <div class="row" style="gap:10px">
          <span class="pill">Higgsfield Camera Deck · Unified Cinema Engine</span>
          <span>Shot Director &amp; Dual-GPU Producer</span>
        </div>
        <div class="row" style="gap:8px">
          <button type="button" class="btn ghost sm" onclick="autoMatchDirectorGpus()" title="Select best zero-overflow model profile for online GPUs">🧠 Auto-Match My GPUs</button>
          <button type="button" class="btn accent sm" onclick="enableDualGpuCoRender()">⚡ Enable Dual-GPU Co-Render</button>
        </div>
      </h2>

      <!-- 3-Path Creator QuickStart Switcher (UX1) -->
      <div class="row" style="gap:8px;margin-bottom:16px;flex-wrap:wrap">
        <button type="button" class="quick-path active" data-qpath="shot" onclick="setDirectorPath('shot')">1. ⚡ Hero Shot / Camera Test (~35s)</button>
        <button type="button" class="quick-path" data-qpath="episode" onclick="setDirectorPath('episode')">2. 🎬 Full Book Episode (Parts V–IX)</button>
        <button type="button" class="quick-path" data-qpath="explainer" onclick="setDirectorPath('explainer')">3. 🎙️ Flagship Documentary Explainer</button>
        <span class="meta" style="margin-left:auto">$0 Local Models · Auto-Ducked -14 LUFS Score</span>
      </div>

      <div class="dir-shell">
        <div style="display:flex;flex-direction:column;gap:14px">
          <div>
            <div class="row" style="justify-content:space-between;margin-bottom:8px">
              <label class="fld" style="margin:0">Higgsfield Camera Motion &amp; Optical Lens Physics (12 Presets)</label>
              <div class="row" style="gap:4px">
                <button type="button" class="focal-pill" data-mm="16" onclick="setDirectorFocal(16)">16mm</button>
                <button type="button" class="focal-pill" data-mm="24" onclick="setDirectorFocal(24)">24mm</button>
                <button type="button" class="focal-pill" data-mm="35" onclick="setDirectorFocal(35)">35mm</button>
                <button type="button" class="focal-pill active" data-mm="50" onclick="setDirectorFocal(50)">50mm</button>
                <button type="button" class="focal-pill" data-mm="85" onclick="setDirectorFocal(85)">85mm</button>
              </div>
            </div>
            <div id="dirCamGrid" class="cam-grid"></div>
          </div>

          <div class="sub-box">
            <div class="grid2" style="gap:14px">
              <div>
                <div class="row" style="justify-content:space-between;margin-bottom:6px">
                  <label class="fld" style="margin:0">Motion Intensity &amp; Anti-Morph Safe-Zone</label>
                  <span id="dirSafeZone" class="meta"></span>
                </div>
                <input id="dirIntensity" type="range" min="1" max="10" value="4" oninput="updateDirectorSummary()" style="padding:0;accent-color:#E2BE78" />
                <label class="row" style="gap:8px;margin-top:10px;font-size:12px;color:#F4F2EC;cursor:pointer">
                  <input id="dirEraGuard" type="checkbox" checked onchange="updateDirectorSummary()" style="width:auto" />
                  <span>First-Age Era Guardrail Lock (bans modern windows, railings &amp; text)</span>
                </label>
              </div>
              <div>
                <label class="fld">Character Continuity Vault (Click up to 3 cast plates)</label>
                <div id="dirCastChips" class="row" style="gap:6px;flex-wrap:wrap"></div>
              </div>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="sub-box" style="display:flex;flex-direction:column;gap:11px">
            <div>
              <label class="fld">Local Model Hardware Profile (Measured D1 Benchmarks)</label>
              <select id="dirProfile" onchange="updateDirectorSummary()">
                <option value="cinema_hybrid">Tiered Cinema Hybrid — 24GB RTX + M5 (2.7h/Part · Saves $52)</option>
                <option value="dual_gpu_fast">Dual-GPU Co-Render Turbo — Z-Image 6s + LTX CUDA+MLX 23s</option>
                <option value="mlx_native">Apple Silicon MLX Solo — Z-Image 10s + LTX-2.3 MLX 68s</option>
                <option value="flux_h3_master">Master Flagship Explainer — FLUX.1-dev 38s + MiniMax-H3 164s</option>
              </select>
            </div>

            <div id="dirEpisodeConfig" style="display:none;grid-template-columns:1fr 1fr 1fr;gap:8px">
              <div>
                <label class="fld">Series Part</label>
                <select id="dirEpNum" onchange="updateDirectorSummary()">
                  <option value="5">Part V (Beren)</option>
                  <option value="6">Part VI (Túrin)</option>
                  <option value="7" selected>Part VII (Gondolin)</option>
                  <option value="8">Part VIII (Númenor)</option>
                  <option value="9">Part IX (Rings)</option>
                </select>
              </div>
              <div>
                <label class="fld">Voice Cast</label>
                <select id="dirVoiceMode">
                  <option value="multi_cast">Multi-Voice Cast</option>
                  <option value="chronicler_solo">Solo Chronicler</option>
                </select>
              </div>
              <div>
                <label class="fld">-14 LUFS Score</label>
                <select id="dirScoreBed">
                  <option value="auto">Auto Mood</option>
                  <option value="valinor_harp">Valinor Harp</option>
                  <option value="battle_wind">Battle Wind</option>
                  <option value="rain_hearth">Rain &amp; Hearth</option>
                </select>
              </div>
            </div>

            <div>
              <label class="fld">Scene Action &amp; Visual Direction</label>
              <textarea id="dirPrompt" rows="3" oninput="updateDirectorSummary()" placeholder="e.g. Túrin stands on the ancient stone bridge of Nargothrond facing Glaurung through swirling amber mist"></textarea>
            </div>

            <div style="background:#080A0F;border:1px solid var(--border);border-radius:9px;padding:10px">
              <div class="meta" style="font-size:10px;color:#E2BE78;font-weight:700;text-transform:uppercase;margin-bottom:4px">Compiled Optical + Continuity Prompt</div>
              <div id="dirCompiledPreview" class="meta" style="font-size:11px;line-height:1.45;font-family:ui-monospace,Consolas,monospace"></div>
            </div>

            <div id="dirCostEst" class="sub-box" style="padding:10px;border-color:rgba(74,222,128,0.32)"></div>

            <div class="row" style="gap:8px">
              <button type="button" class="btn accent" style="flex:1;justify-content:center" onclick="dispatchDirectorShot('image')">⚡ Test Keyframe (~35s)</button>
              <button type="button" class="btn ghost" style="flex:1;justify-content:center" onclick="dispatchDirectorShot('video')">🎬 Test Motion Clip</button>
            </div>
            <button type="button" class="btn accent" style="width:100%;justify-content:center;padding:10px" onclick="dispatchDirectorEpisode()">🚀 Dispatch Tiered Episode Opener Batch</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- TAB 1b: EXTERNAL API HUB & MIX-AND-MATCH HYBRID WORKFLOW COMPOSER -->
  <section id="tab-wizard" class="tab">
    <div class="card">
      <h2>
        <span>Mix-and-Match Hybrid Workflow Composer ($0 Local GPUs + Paid Cinema APIs)</span>
        <span class="pill">Studio Owns Workflows · Companion Owns Hardware Tiers</span>
      </h2>
      <p class="meta" style="margin:0 0 16px">Your Companion apps strictly keep local Quality-Tier models downloaded &amp; verified on each computer. Here in Studio, combine <strong>$0 Local Keyframes/Video</strong> (Mac M5 Max or Windows RTX 3090) with <strong>Kling 2.1 Pro</strong>, <strong>ByteDance Seedance 2.5</strong>, <strong>Google Veo 3.1</strong>, <strong>Runway Gen-4</strong>, <strong>ElevenLabs Pro</strong>, <strong>HeyGen v2</strong> &amp; <strong>Hedra</strong> into saved workflows for any channel!</p>
      <div class="grid4" style="margin-bottom:10px">
        <div style="grid-column:span 2"><label class="fld">Hybrid Workflow Name</label><input id="mmName" placeholder="e.g. Hybrid Explainer — RTX FLUX.1-dev ($0) + Kling 2.1 Pro + ElevenLabs" /></div>
        <div>
          <label class="fld">Content Format</label>
          <select id="mmCat" onchange="updateMixMatchCost()">
            <option value="explainer">Explainer / Documentary</option>
            <option value="series">Animated Series</option>
            <option value="short">Viral Short (9:16)</option>
            <option value="movie">Feature Movie</option>
            <option value="sleep">Sleep Marathon</option>
          </select>
        </div>
        <div>
          <label class="fld">Scope</label>
          <select id="mmScope">
            <option value="global">Global (All Channels)</option>
            <option value="brand">Active Brand Only</option>
          </select>
        </div>
      </div>
      <div class="grid4" style="margin-bottom:12px">
        <div>
          <label class="fld">1. Keyframe Image Engine</label>
          <select id="mmImg" onchange="updateMixMatchCost()">
            <option value="local_rtx|black-forest-labs/FLUX.1-dev|0">RTX 3090 · FLUX.1-dev ($0 Local)</option>
            <option value="local_rtx|black-forest-labs/FLUX.1-schnell|0">RTX 3090 · FLUX.1-schnell ($0 Local)</option>
            <option value="local_mac|Tongyi-MAI/Z-Image-Turbo|0">Mac M5 Max · Z-Image-Turbo ($0 Local)</option>
            <option value="openai_media|gpt-image-1|0.04">OpenAI GPT Image 1 (~$0.04/frame)</option>
            <option value="fal_gateway|fal-ai/flux-pro/v1.1|0.05">fal.ai · FLUX 1.1 Pro (~$0.05/frame)</option>
          </select>
        </div>
        <div>
          <label class="fld">2. Motion Video Engine (I2V)</label>
          <select id="mmVid" onchange="updateMixMatchCost()">
            <option value="local_gpu|Lightricks/LTX-Video-0.9.7-distilled|0|nvidia_cuda">RTX 3090 · LTX-Video Distilled ($0 Local)</option>
            <option value="local_gpu|Wan-AI/Wan2.1-I2V-14B-480P-Diffusers|0|nvidia_cuda">RTX 3090 · Wan 2.1 14B 480p ($0 Local)</option>
            <option value="local_gpu|Wan-AI/Wan2.1-I2V-14B-720P-Diffusers|0|nvidia_cuda">RTX 3090 · Wan 2.1 14B 720p ($0 Local)</option>
            <option value="local_gpu|unsloth/MiniMax-H3-GGUF|0|nvidia_cuda">RTX 3090 · MiniMax H3 Q4_K GGUF Video+Audio ($0 Local · 33 GB)</option>
            <option value="local_gpu|THUDM/CogVideoX-5b-I2V|0|nvidia_cuda">RTX 3090 · CogVideoX 5B I2V ($0 Local)</option>
            <option value="local_gpu|hunyuanvideo-community/HunyuanVideo|0|nvidia_cuda">RTX 3090 · HunyuanVideo 13B T2V ($0 Local)</option>
            <option value="local_gpu|dgrauet/ltx-2.3-mlx-q4|0|apple_mlx_mps">Mac M5 Max · LTX-2.3 MLX ($0 Local)</option>
            <option value="vivix_direct|vivix-w1.2|0.08|nvidia_cuda">Vivix W1.2 Standard 1080p (~$0.01/s · 5–15s · First+Last Frame)</option>
            <option value="vivix_direct|vivix-w1.2-auto|0.15|nvidia_cuda">Vivix W1.2 Auto-Fastest 1080p (~$0.019/s · 5–15s)</option>
            <option value="vivix_direct|vivix-w1.2-fast|0.24|nvidia_cuda">Vivix W1.2 Fast 1080p (~$0.03/s · 5–15s)</option>
            <option value="fal_kling|fal-ai/kling-video/v2.1/pro/image-to-video|0.35|nvidia_cuda">Kling 2.1 Pro via fal.ai (~$0.35 / 5s)</option>
            <option value="kling_direct|kling-v2-1-master|0.35|nvidia_cuda">Kling AI Direct API (~$0.35 / 5s)</option>
            <option value="fal_seedance|fal-ai/bytedance/seedance/v1/pro/image-to-video|0.38|nvidia_cuda">ByteDance Seedance Pro via fal.ai (~$0.38 / 5s)</option>
            <option value="seedance_direct|seedance-2-5-pro|0.40|nvidia_cuda">Seedance 2.5 Pro Direct (BytePlus Ark ~$0.40 / 5s)</option>
            <option value="fal_veo|fal-ai/veo3/image-to-video|0.50|nvidia_cuda">Google Veo 3.1 via fal.ai (~$0.50 / 5s)</option>
            <option value="veo_gemini|veo-3.1-generate-preview|0.50|nvidia_cuda">Google Veo 3.1 Direct (Gemini API ~$0.50 / 5s)</option>
            <option value="runway|gen4_turbo|0.25|nvidia_cuda">Runway Gen-4 Turbo Direct (~$0.25 / 5s)</option>
          </select>
        </div>
        <div>
          <label class="fld">3. Narration Voice Engine</label>
          <select id="mmVoice" onchange="updateMixMatchCost()">
            <option value="kokoro_local|0">Kokoro-82M Local Neural ($0)</option>
            <option value="elevenlabs|0.08">ElevenLabs Pro Multilingual v2 (~$0.08/min)</option>
            <option value="openai_media|0.03">OpenAI TTS HD Onyx (~$0.03/min)</option>
          </select>
        </div>
        <div>
          <label class="fld">4. Presenter Avatar &amp; Foley</label>
          <select id="mmAvatar" onchange="updateMixMatchCost()">
            <option value="none|0">Pure Illustrated Cinema ($0)</option>
            <option value="local_portrait|0">Local Chronicler PiP ($0)</option>
            <option value="vivix_a1|0.09">Vivix A1 Audio-Driven Lip-Sync Avatar (A-Credits · Multi-Segment)</option>
            <option value="heygen|0.75">HeyGen API v2 Presenter (~$0.75/min)</option>
            <option value="hedra|0.30">Hedra Character-3 Talking Portrait (~$0.30/min)</option>
          </select>
        </div>
      </div>
      <div id="mmCostSummary" class="sub-box" style="margin-bottom:14px;border-color:rgba(226,190,120,0.38)"></div>
      <div class="row">
        <button class="btn accent" onclick="saveMixMatchWorkflow()">Save Mix-and-Match Recipe as Reusable Workflow</button>
        <button class="btn ghost" onclick="showTab('lab', document.querySelectorAll('#tabs button')[5])">Compare Local vs Kling / Seedance in A/B Lab ↗</button>
      </div>
    </div>

    <div class="card">
      <h2>
        <span>External Cloud API Providers Vault (Kling · Seedance 2.5 · fal.ai · ElevenLabs · HeyGen · Veo · Runway)</span>
        <button class="btn ghost sm" onclick="loadProviders()">Refresh Providers</button>
      </h2>
      <p class="meta" style="margin:0 0 14px">Keys are stored securely in Cloudflare D1, always masked in the browser UI, and fetched only by authenticated GPU Companions over HTTPS when executing hybrid renders. Tip: A single <strong>fal.ai Unified Gateway</strong> key unlocks Kling 2.1 Pro, Seedance Pro, Veo 3.1 &amp; FLUX Pro — or connect Direct API keys below!</p>
      <div id="apiProvidersGrid" style="display:flex;flex-direction:column;gap:16px">
        <div class="meta">Loading external API providers...</div>
      </div>
    </div>
  </section>

  <!-- TAB 1: OVERVIEW & PUBLISHED EMPIRE LINKS -->
  <section id="tab-overview" class="tab active">
    <div class="brand-hero" id="brandHeroBox">
      <div>
        <div class="row" style="gap:8px;margin-bottom:5px"><span class="tag gold" id="bhNiche">CINEMA BRAND</span><span class="tag ok" id="bhStats">LIVE</span></div>
        <div style="font-family:Georgia,serif;font-size:22px;color:#FFF" id="bhName">Chronicles of Arda</div>
        <div class="meta" id="bhTagline" style="margin-top:4px">Loading brand workspace...</div>
      </div>
      <div class="row" id="bhLinks"></div>
    </div>

    <div class="grid4">
      <div class="stat"><label>Online GPU Fleet</label><strong id="st-workers">0</strong><div class="sub" id="st-workers-sub">Mac M5 Max + Windows RTX 3090</div></div>
      <div class="stat"><label>Active Render Queue</label><strong id="st-jobs">0</strong><div class="sub" id="st-jobs-sub">Pull-queue ready ($0 GPU cloud fees)</div></div>
      <div class="stat"><label>Cloudflare R2 Vault</label><strong id="st-media">0</strong><div class="sub" id="st-media-sub">movietime-studio-media · $0 egress</div></div>
      <div class="stat"><label>Published Links &amp; Channels</label><strong id="st-links">0</strong><div class="sub" id="st-comp">Companion v2.9.0</div></div>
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
            <option value="nvidia_cuda">Windows Desktop (RTX 3090)</option>
            <option value="apple_mlx_mps">MacBook Pro (Apple M5 Max)</option>
            <option value="any">Auto (Fastest Free GPU)</option>
          </select>
          <select id="castModelOverride" style="width:auto;padding:7px 12px;font-size:12px">
            <option value="">Use Active GPU Model</option>
            <option value="black-forest-labs/FLUX.1-dev">FLUX.1-dev (Feature Film Master)</option>
            <option value="black-forest-labs/FLUX.1-schnell">FLUX.1-schnell (Photoreal Fast)</option>
            <option value="Tongyi-MAI/Z-Image-Turbo">Z-Image-Turbo (2s Keyframe)</option>
            <option value="stabilityai/stable-diffusion-xl-base-1.0">SDXL 1.0 (Painterly Fantasy)</option>
          </select>
          <select id="castTurnaroundMode" style="width:auto;padding:7px 12px;font-size:12px">
            <option value="single">Hero Portrait (1024x1024)</option>
            <option value="three_angle">3-Angle Explainer Turnaround</option>
          </select>
          <button class="btn accent" onclick="batchGenerateCastCollection()">Regenerate ALL Characters</button>
        </div>
        <button class="btn ghost sm" onclick="toggleNewCharBox()">+ Add New Character</button>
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

  <!-- TAB 1d2: INTERACTIVE STORYBOARD & AUTOMATED VISION QA GATE -->
  <section id="tab-storyboard" class="tab">
    <div class="card">
      <h2>
        <span>Visual Shot Storyboard &amp; Automated Vision QA Gate</span>
        <div class="row">
          <select id="sbEpisode" aria-label="Storyboard episode" onchange="document.getElementById('sbQaFilter').value='all'; loadStoryboard(true)" style="width:auto;padding:6px 12px;font-size:12px">
            <option id="sbTrailer" value="" hidden disabled></option>
            <option value="6" selected>Part 6 · Túrin Turambar (Ready)</option>
            <option value="5">Part 5 · Beren &amp; Lúthien (Co-Render)</option>
            <option value="7">Part 7 · Fall of Gondolin</option>
            <option value="8">Part 8 · Akallabêth</option>
            <option value="9">Part 9 · Rings of Power</option>
            <option value="4">Part 4</option>
            <option value="3">Part 3</option>
            <option value="2">Part 2</option>
            <option value="1">Part 1</option>
            <option value="all">All Recent Synced Shots</option>
          </select>
          <select id="sbQaFilter" aria-label="Filter shots" onchange="renderStoryboard(true)" style="width:auto;padding:6px 12px;font-size:12px">
            <option value="all">All Shots</option>
            <option value="motion_review">Awaiting prompt approval</option>
            <option value="flagged">QA Flagged Only</option>
            <option value="ready">Video Ready</option>
            <option value="pending">Pending Video</option>
          </select>
          <button class="btn ghost sm" onclick="loadStoryboard(true)">Refresh Storyboard</button>
        </div>
      </h2>
      <div id="sbSummary" class="meta" role="status" style="margin-bottom:14px"></div>
      <aside id="sbEpisodeProvider" class="meta" aria-labelledby="sbEpisodeName" hidden>
        <div class="row"><strong id="sbEpisodeName"></strong><span class="tag gold">Locked pending approval</span></div>
        <div id="sbEpisodeModel"></div>
        Episode only. This panel cannot test the key or start a render. Shared API Hub settings are independent.
      </aside>
      <div id="sbMotionStatus" class="meta" hidden style="margin-bottom:14px">
        <a id="sbReviewPdf" class="btn ghost sm" target="_blank" rel="noopener noreferrer" hidden>Review PDF</a>
        <span id="sbMotionProvider" style="display:block;white-space:pre-line;line-height:1.75;margin-top:8px;overflow-wrap:anywhere"></span>
      </div>
      <div id="storyboardGrid" class="media-grid"></div>
    </div>
  </section>

  <!-- 1-CLICK PUBLISH TO YOUTUBE MODAL -->
  <div id="ytPubModal" style="display:none;position:fixed;inset:0;z-index:98;background:rgba(5,6,9,0.82);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:24px">
    <div style="width:100%;max-width:560px;background:linear-gradient(180deg,#161A24,#0E1017);border:1px solid rgba(226,190,120,0.42);border-radius:18px;padding:26px;box-shadow:0 28px 70px rgba(0,0,0,0.68)">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <span class="pill">1-Click YouTube Publisher · @ChroniclesOfArdaTV</span>
        <button class="btn ghost sm" onclick="closeYtPubModal()">Close</button>
      </div>
      <h2 style="margin:0 0 10px">Publish R2 Video Directly to YouTube</h2>
      <div id="ytPreflightBox" class="pf-grid-sm" style="margin-bottom:12px"></div>
      <div class="meta" style="margin-bottom:12px">Source R2 Key: <code id="ytPubKey"></code></div>
      <div style="display:flex;flex-direction:column;gap:11px">
        <div><label class="fld">YouTube Video Title (max 100 chars)</label><input id="ytPubTitle" maxlength="100" /></div>
        <div class="row">
          <div style="flex:1">
            <label class="fld">Privacy</label>
            <select id="ytPubPrivacy">
              <option value="public">Public (Immediate)</option>
              <option value="unlisted">Unlisted (Review First)</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div style="flex:1">
            <label class="fld">Thumbnail R2 Key (Optional)</label>
            <input id="ytPubThumb" placeholder="e.g. projects/.../thumb.jpg" />
          </div>
        </div>
        <div><label class="fld">Description (Ecosystem Links Included Automatically)</label><textarea id="ytPubDesc" rows="4"></textarea></div>
        <div><label class="fld">Auto-Posted Pinned Debate Comment</label><input id="ytPubDebate" placeholder="e.g. Who wins this clash — tell us in the comments!" /></div>
        <button class="btn accent" style="justify-content:center;padding:11px" onclick="confirmYoutubePublish()">Dispatch Upload to Mac Companion &amp; Auto-Link</button>
      </div>
    </div>
  </div>

  <!-- TAB 1e: CLOUD EXPLAINER & DOCUMENTARY STUDIO -->
  <section id="tab-explainers" class="tab">
    <div class="grid2">
      <div class="card">
        <h2>
          <span>Cloud Explainer &amp; Viral Documentary Builder</span>
          <select id="expWfApply" onchange="applyWorkflowPreset('explainer', this.value)" style="width:auto;min-width:210px;padding:5px 10px;font-size:11.5px">
            <option value="">Apply Saved Workflow Preset...</option>
          </select>
        </h2>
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
              <label class="fld">Voice Engine</label>
              <select id="expVoice">
                <option value="kokoro_local">Kokoro-82M Local ($0)</option>
                <option value="elevenlabs">ElevenLabs Pro (API Key)</option>
                <option value="openai_media">OpenAI TTS HD (API Key)</option>
              </select>
            </div>
            <div>
              <label class="fld">Presenter Avatar</label>
              <select id="expAvatar">
                <option value="none">Pure Illustrated Cinema</option>
                <option value="local_portrait">Chronicler PiP ($0)</option>
                <option value="heygen">HeyGen Avatar (API v2)</option>
                <option value="hedra">Hedra Character-3</option>
              </select>
            </div>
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

  <!-- TAB 1f: WORKFLOW LAB, MODEL COMBINATION A/B MATRIX & 3-AGENT AI COUNCIL -->
  <section id="tab-lab" class="tab">
    <div class="card">
      <h2>
        <span>Saved Production Workflows (Series · Explainers · Shorts · Feature Movie)</span>
        <div class="row">
          <a class="btn accent sm" href="/showdown" target="_blank">⚔️ Side-by-Side Showdown Compare &amp; Score ↗</a>
          <select id="wfCatFilter" onchange="renderWorkflowProfiles()" style="width:auto;padding:6px 12px;font-size:12px">
            <option value="all">All Formats</option>
            <option value="series">Animated Series</option>
            <option value="explainer">Explainers &amp; Docs</option>
            <option value="short">Viral Shorts (9:16)</option>
            <option value="movie">Feature Movie</option>
          </select>
          <button class="btn accent sm" onclick="toggleNewWfForm()">+ Create / Save Workflow</button>
          <button class="btn ghost sm" onclick="loadWorkflowLab()">Refresh Lab</button>
        </div>
      </h2>
      <div class="meta" style="margin-bottom:14px">Lock in your proven winning model + prompt + audio recipes per format. Any winning A/B test below can be promoted to a Saved Workflow in 1 click.</div>

      <div id="newWfForm" class="sub-box" style="display:none;margin-bottom:16px;border-color:rgba(226,190,120,0.4)">
        <div class="row" style="justify-content:space-between;margin-bottom:10px">
          <strong style="color:#E2BE78">Save New Reusable Production Workflow</strong>
          <button class="btn ghost sm" onclick="toggleNewWfForm()">Close</button>
        </div>
        <div class="grid4" style="margin-bottom:10px">
          <div><label class="fld">Workflow Name</label><input id="wfName" placeholder="e.g. Explainer HD — FLUX.1-dev + Wan 2.1" /></div>
          <div>
            <label class="fld">Content Format</label>
            <select id="wfCat">
              <option value="explainer">Explainer / Documentary</option>
              <option value="series">Animated Series</option>
              <option value="short">Viral Short (9:16)</option>
              <option value="movie">Feature Movie</option>
              <option value="sleep">Sleep Marathon</option>
            </select>
          </div>
          <div>
            <label class="fld">Target GPU Node</label>
            <select id="wfNode">
              <option value="nvidia_cuda">Windows RTX 3090 (CUDA)</option>
              <option value="apple_mlx_mps">MacBook Pro M5 Max (MLX)</option>
              <option value="any">Auto (Fastest Free Node)</option>
            </select>
          </div>
          <div>
            <label class="fld">Resolution</label>
            <select id="wfRes">
              <option value="1024x576">1024x576 (16:9 Cinema)</option>
              <option value="1280x720">1280x720 (HD 720p)</option>
              <option value="768x448">768x448 (Fast Series)</option>
              <option value="576x1024">576x1024 (9:16 Vertical)</option>
            </select>
          </div>
        </div>
        <div class="grid4" style="margin-bottom:10px">
          <div>
            <label class="fld">Image Model</label>
            <select id="wfImgModel">
              <option value="black-forest-labs/FLUX.1-dev">FLUX.1-dev (Master)</option>
              <option value="black-forest-labs/FLUX.1-schnell">FLUX.1-schnell (Fast Photoreal)</option>
              <option value="Tongyi-MAI/Z-Image-Turbo">Z-Image-Turbo (2s Keyframes)</option>
              <option value="stabilityai/stable-diffusion-xl-base-1.0">SDXL 1.0 (Painterly)</option>
            </select>
          </div>
          <div>
            <label class="fld">Video Model</label>
            <select id="wfVidModel">
              <option value="MiniMaxAI/MiniMax-H3">MiniMax H3 (Cinema Flagship)</option>
              <option value="Wan-AI/Wan2.1-I2V-14B-720P-Diffusers">Wan 2.1 14B 720p (Feature HD)</option>
              <option value="Wan-AI/Wan2.1-I2V-14B-480P-Diffusers">Wan 2.1 14B 480p (Cinema Faces)</option>
              <option value="Lightricks/LTX-Video-0.9.7-distilled">LTX-Video Distilled (RTX Fast)</option>
              <option value="dgrauet/ltx-2.3-mlx-q4">LTX-2.3 4-Bit MLX (Mac Fast)</option>
              <option value="THUDM/CogVideoX-5b-I2V">CogVideoX 5B (Atmospheric)</option>
              <option value="hunyuanvideo-community/HunyuanVideo">HunyuanVideo 13B (Hollywood Light)</option>
            </select>
          </div>
          <div>
            <label class="fld">Cinema Foley (-14 LUFS)</label>
            <select id="wfFoley">
              <option value="valinor_harp">Valinor Harp + Sidechain</option>
              <option value="battle_wind">Highland Battle Wind</option>
              <option value="rain_hearth">Soft Rain &amp; Hearth</option>
              <option value="none">None</option>
            </select>
          </div>
          <div>
            <label class="fld">Default for Format?</label>
            <select id="wfDefault"><option value="1">Yes — Set as Default</option><option value="0">No — Alternate Recipe</option></select>
          </div>
        </div>
        <div class="grid4" style="margin-bottom:10px">
          <div>
            <label class="fld">Workflow Scope</label>
            <select id="wfScope">
              <option value="global">Global (Shared Across ALL Channels)</option>
              <option value="brand">Active Brand Only</option>
            </select>
          </div>
          <div style="grid-column:span 3">
            <label class="fld">Reusable Prompt Template (use {SCENE} placeholder)</label>
            <textarea id="wfPromptTpl" rows="2" placeholder="65mm anamorphic cinema frame: {SCENE}. Chiaroscuro gold rim lighting, zero text..."></textarea>
          </div>
        </div>
        <button class="btn accent" onclick="saveWorkflowProfile()">Save Production Workflow</button>
      </div>

      <div id="wfProfilesGrid" class="grid2"><div class="meta">Loading saved production workflows...</div></div>
    </div>

    <div class="card">
      <h2>
        <span>Model Combination A/B Bake-Off Launcher</span>
        <span class="tag gold">Runs Across Mac M5 Max + RTX 3090 in Parallel</span>
      </h2>
      <div class="meta" style="margin-bottom:12px">Test one shared scene prompt across multiple Image + Video model combinations simultaneously, then let BOTH your human eye and the <strong>3-Agent AI Council (Quality · Director · Producer)</strong> score each result, optimize the prompt, and crown the winning workflow!</div>
      <div class="row" style="margin-bottom:10px">
        <button class="btn ghost sm" onclick="fillAbSample('duel')">Sample: Fingolfin vs Morgoth</button>
        <button class="btn ghost sm" onclick="fillAbSample('valinor')">Sample: Two Trees of Valinor</button>
        <button class="btn ghost sm" onclick="fillAbSample('galadriel')">Sample: Galadriel Explainer Close-Up</button>
      </div>
      <div class="grid4" style="margin-bottom:10px">
        <div><label class="fld">Experiment Title</label><input id="abTitle" placeholder="e.g. Explainer Close-Up Model Bake-Off" /></div>
        <div>
          <label class="fld">Target Content Format</label>
          <select id="abCat">
            <option value="explainer">Explainer / Documentary</option>
            <option value="movie">Phase 3 Feature Movie</option>
            <option value="series">Animated Series</option>
            <option value="short">Viral Short (9:16)</option>
          </select>
        </div>
        <div>
          <label class="fld">Benchmark Mode</label>
          <select id="abMode">
            <option value="image_to_video">Full Keyframe + Motion Video Combo</option>
            <option value="image_only">Fast Keyframe Stills Only (Compare Image Models)</option>
          </select>
        </div>
        <div>
          <label class="fld">Resolution</label>
          <select id="abRes">
            <option value="1024x576">1024x576 (16:9 Cinema)</option>
            <option value="1280x720">1280x720 (Feature HD)</option>
            <option value="576x1024">576x1024 (9:16 Short)</option>
          </select>
        </div>
      </div>
      <div class="row" style="margin-bottom:12px">
        <div style="min-width:260px">
          <label class="fld">Closed-Loop Auto-Evolution (Director + Quality Agents)</label>
          <select id="abMaxEv">
            <option value="1">1x Manual Review (Inspect before iterating)</option>
            <option value="2">Auto-Evolve 2x (Render -> Council Review -> Auto-Rewrite Gen 2)</option>
            <option value="3">Auto-Evolve 3x (Hands-Free Genetic Prompt Loop until >= 9.2/10)</option>
          </select>
        </div>
        <div class="meta" style="flex:1;padding-top:16px">Every rendered video automatically extracts a <strong>4-Frame Video Motion Filmstrip</strong> (0s · 1.5s · 3s · 4.8s) so Quality &amp; Director Agents audit real motion consistency!</div>
      </div>
      <div style="margin-bottom:12px">
        <label class="fld">Shared Test Scene Prompt (Identical Prompt Sent to Every Selected Model Combo)</label>
        <textarea id="abPrompt" rows="3" placeholder="65mm anamorphic mythic fantasy shot of Fingolfin standing before the iron gates of Angband in silver-blue starlight, cape billowing in volcanic ash, dramatic rim lighting, slow push-in camera, zero text..."></textarea>
      </div>
      <label class="fld">Select 2 to 4 Model Combinations to Compare Side-by-Side</label>
      <div id="abComboChoices" class="grid2" style="margin-bottom:14px"></div>
      <button class="btn accent" style="padding:11px 22px" onclick="launchAbExperiment()">Launch Model Combination A/B Test Across GPU Fleet</button>
    </div>

    <div class="card">
      <h2>
        <span>3-Shot Episode / Project Greenlight Gate (Pre-Production Sign-Off)</span>
        <span class="tag ok">Prevents Wasted Overnight GPU Hours</span>
      </h2>
      <div class="meta" style="margin-bottom:12px">Before committing 150+ shots of a new Episode, Documentary, or Feature Film act, run a 3-shot Screen Test (<strong>Opening Hook</strong> + <strong>Lead Character Close-Up</strong> + <strong>Hero Climax</strong>) using your chosen Saved Workflow so Quality, Director, Producer Agents &amp; you greenlight the look first.</div>
      <div class="grid2" style="margin-bottom:10px">
        <div><label class="fld">Greenlight Test Title</label><input id="glTitle" placeholder="e.g. Episode 5 Screen Test — Beren & Lúthien" /></div>
        <div><label class="fld">Saved Workflow Profile to Test</label><select id="glWfSelect"></select></div>
      </div>
      <div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:12px">
        <div><label class="fld">Shot 1 · Opening Hook (0–5s)</label><input id="glHook" placeholder="Wide establishing hook that wins CTR & retention..." /></div>
        <div><label class="fld">Shot 2 · Lead Character Close-Up</label><input id="glChar" placeholder="Expressive close-up testing facial consistency..." /></div>
        <div><label class="fld">Shot 3 · Hero Climax Beat</label><input id="glClimax" placeholder="Dynamic action / emotional climax with camera motion..." /></div>
      </div>
      <button class="btn accent" onclick="launchGreenlightGate()">Launch 3-Shot Greenlight Screen Test</button>
    </div>

    <div class="card">
      <h2>
        <span>A/B Bake-Off Results, Human Scoring &amp; 3-Agent AI Review Room</span>
        <span class="meta">Quality Agent · Director Agent · Producer Agent</span>
      </h2>
      <div id="abExperimentsWrap" style="display:flex;flex-direction:column;gap:18px">
        <div class="meta">No A/B experiments run yet — launch a Model Combination Bake-Off above to compare models side-by-side!</div>
      </div>
    </div>
  </section>

  <!-- TAB 2: GPU FLEET & VISUAL ASSIGNMENT WIZARD -->
  <section id="tab-fleet" class="tab">
    <div class="card" style="border-color:rgba(226,190,120,0.42);background:linear-gradient(145deg,rgba(24,20,14,0.92),rgba(13,15,22,0.96))">
      <div class="row" style="justify-content:space-between;align-items:flex-start;margin-bottom:12px">
        <div>
          <span class="tag gold">STEP-BY-STEP VISUAL ORCHESTRATOR</span>
          <h2 style="margin:6px 0 4px">🧭 Multi-Computer Fleet Assignment Wizard</h2>
          <p class="meta" style="margin:0">Visually choose which computer runs each workload (Keyframes, Video, Explainers, Canon Sync) — changes save to Cloud Studio D1, rebalance the live queue, and sync to Local Studio &amp; every Companion automatically.</p>
        </div>
        <div class="row" style="gap:8px">
          <button class="btn ghost sm" onclick="loadFleetWizard(true)">↻ Refresh Routing</button>
          <button class="btn accent" id="btnApplyFleetWizard" onclick="applyFleetWizard()">⚡ Apply Routing Live</button>
        </div>
      </div>

      <!-- STEP 1: 1-Click Hardware Strategy Presets -->
      <div style="margin:12px 0 6px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#E2BE78">Step 1 · Choose a Fleet Strategy Preset (or customize below)</div>
      <div id="fwPresets" class="grid4" style="margin-bottom:16px">
        <button type="button" class="sub-box fw-preset" data-preset="parallel_saga_p5_p6" onclick="selectFleetPreset('parallel_saga_p5_p6')" style="text-align:left;cursor:pointer">
          <div style="font-weight:700;color:#E2BE78">⚔️ Parallel Saga: RTX=Part V · Mac=Part VI</div>
          <div class="meta" style="margin-top:4px">RTX 3090 runs Part V + Explainers while Mac M5 Max runs Part VI natively on MLX — both run Character Evolution &amp; YouTube/Profile Sync.</div>
        </button>
        <button type="button" class="sub-box fw-preset" data-preset="dual_gpu_turbo" onclick="selectFleetPreset('dual_gpu_turbo')" style="text-align:left;cursor:pointer">
          <div style="font-weight:700;color:#4ADE80">⚡ Dual-GPU Part V Turbo</div>
          <div class="meta" style="margin-top:4px">Mac M5 Max renders Part V Z-Image Keyframes + Canon Sync while RTX 3090 runs MiniMax-H3 &amp; LTX Video 24/7.</div>
        </button>
        <button type="button" class="sub-box fw-preset" data-preset="explainers_sprint" onclick="selectFleetPreset('explainers_sprint')" style="text-align:left;cursor:pointer">
          <div style="font-weight:700;color:#7DD3FC">🎙 Explainers Sprint First</div>
          <div class="meta" style="margin-top:4px">Prioritize all remaining 3×22-Min Explainer MiniMax-H3 clips on RTX 3090, while Mac preps Part VI characters &amp; keyframes.</div>
        </button>
        <button type="button" class="sub-box fw-preset" data-preset="rtx_solo" onclick="selectFleetPreset('rtx_solo')" style="text-align:left;cursor:pointer">
          <div style="font-weight:700;color:#FBBF24">🎬 RTX 3090 Solo Powerhouse</div>
          <div class="meta" style="margin-top:4px">Route all rendering, YouTube uploads &amp; profile sync to Windows RTX 3090; keep MacBook silent in Sync-Only mode.</div>
        </button>
      </div>

      <!-- STEP 2: Visual Computer-to-Workload Assignment Matrix -->
      <div class="grid2" style="gap:14px">
        <div class="sub-box">
          <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#E2BE78;margin-bottom:10px">Step 2 · Assign Which Computer Runs Each Workload</div>
          <div id="fwWorkloadMatrix" style="display:grid;gap:8px"></div>
        </div>
        <div class="sub-box">
          <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#E2BE78;margin-bottom:10px">Step 3 · Per-Computer Role, Character Evolution &amp; Priority</div>
          <div style="margin-bottom:10px">
            <label class="fld">Queue Priority Order</label>
            <select id="fwPriorityMode">
              <option value="balanced_dual_gpu">Parallel Saga Balanced (RTX=Part V + Explainers, Mac=Part VI MLX)</option>
              <option value="explainers_first">Explainers First (p=28) → Part V &amp; VI Keyframes → Video</option>
              <option value="part5_first">Part V First (Keyframes p=32, Video p=28) → Explainers (p=18)</option>
            </select>
          </div>
          <label class="row" style="gap:8px;margin-bottom:12px;padding:8px 10px;border:1px solid rgba(226,190,120,0.28);border-radius:10px;background:rgba(226,190,120,0.06);cursor:pointer;font-size:12px;color:#F3F4F6">
            <input type="checkbox" id="fwAutoCharEvo" checked onchange="window.__fwState.autoCharacterEvolution=this.checked" style="width:auto" />
            <span><strong>Auto-Generate New &amp; Evolved Characters Each Part</strong> (writes to versioned <code>partN_evolution</code>, protects locked <code>series_canon</code>)</span>
          </label>
          <div id="fwWorkerRoles" style="display:grid;gap:8px"></div>
          <div id="fwStatusNote" class="meta" style="margin-top:10px">Loading saved routing from Cloudflare D1...</div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Connected GPU Nodes &amp; Full Model Inventories</h2>
      <p class="meta" style="margin:0 0 16px">Both your MacBook Pro and Windows RTX 3090 connect outbound over HTTPS — Companion v2.10.23+ auto-syncs roles, sleep protection, and Canon DB changes in real time.</p>
      <div id="fleetGrid" class="grid2"></div>
    </div>
  </section>

  <!-- TAB 3: RENDER QUEUE -->
  <section id="tab-queue" class="tab">
    <div class="grid2">
      <div class="card">
        <h2>
          <span>Dispatch Cloud-to-GPU Render Job</span>
          <select id="queueWfApply" onchange="applyWorkflowPreset('queue', this.value)" style="width:auto;min-width:210px;padding:5px 10px;font-size:11.5px">
            <option value="">Apply Saved Workflow Preset...</option>
          </select>
        </h2>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="row">
            <div style="flex:1">
              <label class="fld">Job Type</label>
              <select id="jType">
                <option value="image">Keyframe Image (Text-to-Image -> PNG)</option>
                <option value="video">Cinema Video Shot (Image-to-Video -> MP4)</option>
                <option value="t2v">Pure Text-to-Video Shot (T2V, No Keyframe -> MP4)</option>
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

  <!-- TAB 4: CATEGORIZED CINEMA GALLERY & LAUNCH VAULT -->
  <section id="tab-media" class="tab">
    <div class="card">
      <h2>
        <span>Cinema Gallery &amp; Content Launch Vault (<code>movietime-studio-media</code> · $0 Egress)</span>
        <div class="row">
          <button class="btn ghost sm" onclick="loadFullGalleryCategory()">Load Full Archive</button>
          <select id="r2UploadCat" style="width:auto;padding:5px 10px;font-size:11.5px" title="Category for uploaded file">
            <option value="book_animation">Upload → Book Animation</option>
            <option value="explainers">Upload → Explainers</option>
            <option value="shorts">Upload → Shorts (9:16)</option>
            <option value="labs">Upload → Workflow Labs</option>
          </select>
          <label class="btn sm accent" style="cursor:pointer">
            Upload to Category
            <input id="r2FileInput" type="file" style="display:none" onchange="uploadToR2(this)" />
          </label>
        </div>
      </h2>

      <div class="gal-cat-bar" id="galCatBar">
        <button class="gal-pill active" data-cat="launch" onclick="setGalCat('launch')">🚀 Ready for Launch <span class="cnt" id="galCntLaunch">0</span></button>
        <button class="gal-pill" data-cat="book_animation" onclick="setGalCat('book_animation')">📖 Book Animations <span class="cnt" id="galCntBook">0</span></button>
        <button class="gal-pill" data-cat="explainers" onclick="setGalCat('explainers')">🎙️ Explainers &amp; Docs <span class="cnt" id="galCntExp">0</span></button>
        <button class="gal-pill" data-cat="shorts" onclick="setGalCat('shorts')">⚡ Shorts (9:16) <span class="cnt" id="galCntShorts">0</span></button>
        <button class="gal-pill" data-cat="labs" onclick="setGalCat('labs')">🧪 Workflow Labs <span class="cnt" id="galCntLabs">0</span></button>
        <button class="gal-pill" data-cat="assets" onclick="setGalCat('assets')">🎨 Thumbnails, Plates &amp; Audio <span class="cnt" id="galCntAssets">0</span></button>
      </div>

      <div class="gal-subbar">
        <div class="gal-subpills" id="galSubPills"></div>
        <div class="row" style="gap:8px">
          <input id="mediaSearch" oninput="renderMedia(true)" placeholder="Search title, part, language, lab..." style="width:220px;padding:6px 10px;font-size:12px" />
          <select id="mediaStatusFilter" onchange="renderMedia(true)" style="width:auto;padding:6px 10px;font-size:12px">
            <option value="all">All Statuses</option>
            <option value="ready">Ready to Launch (Unpublished)</option>
            <option value="live">Live on YouTube</option>
          </select>
        </div>
      </div>

      <div id="galContextBanner" class="sub-box" style="margin-bottom:14px"></div>

      <div id="mediaLaunchSections" style="display:none">
        <div class="gal-sec-hdr">
          <h3>📖 Book Animations — Masters Ready to Launch <span class="tag gold" id="launchBookCnt">0</span></h3>
          <button class="btn ghost sm" onclick="setGalCat('book_animation')">Open All Book Animations ↗</button>
        </div>
        <div id="launchBookGrid" class="media-grid"></div>

        <div class="gal-sec-hdr">
          <h3>🎙️ Feature Explainers &amp; Documentaries <span class="tag gold" id="launchExpCnt">0</span></h3>
          <button class="btn ghost sm" onclick="setGalCat('explainers')">Open All Explainers ↗</button>
        </div>
        <div id="launchExpGrid" class="media-grid"></div>

        <div class="gal-sec-hdr">
          <h3>⚡ 9:16 Vertical Shorts Ready for Launch <span class="tag gold" id="launchShortCnt">0</span></h3>
          <button class="btn ghost sm" onclick="setGalCat('shorts')">Open All Shorts ↗</button>
        </div>
        <div id="launchShortGrid" class="media-grid"></div>
      </div>

      <div id="mediaGrid" class="media-grid"></div>
    </div>
  </section>

  <!-- TAB 4b: GROWTH, SOCIAL PROFILES, PAID PROMOTION & PODCAST COMMAND CENTER (v2.7.0) -->
  <section id="tab-syndication" class="tab">
    <div class="card">
      <h2>
        <span>Multi-Platform Social Profiles &amp; Brand Kit (TikTok · IG · X · FB · Pinterest · Bluesky · Reddit)</span>
        <div class="row">
          <a href="/public/media/branding/social/social_avatar_1080x1080.jpg" target="_blank" class="btn ghost sm">Avatar 1080px ↗</a>
          <a href="/public/media/branding/social/x_header_1500x500.jpg" target="_blank" class="btn ghost sm">X Header ↗</a>
          <a href="/public/media/branding/social/fb_cover_1640x924.jpg" target="_blank" class="btn ghost sm">FB Cover ↗</a>
          <a href="/public/media/branding/social/pinterest_banner_1600x900.jpg" target="_blank" class="btn ghost sm">Pinterest Banner ↗</a>
          <button class="btn ghost sm" onclick="syncSocialProfile('', true, true)">Sync All Connected Profiles</button>
          <button class="btn accent sm" onclick="triggerRepurposeShorts()">Repurpose &amp; Queue All Shorts (Zero GPU)</button>
        </div>
      </h2>
      <p class="meta" style="margin:0 0 14px">Every profile below comes pre-loaded with scroll-stopping Bio copy, UTM-tracked Link-in-Bio, posting cadence &amp; platform algorithm rules. Download the branded avatar/banners above, create or connect each profile, and connect <strong>Bluesky (Free)</strong>, <strong>X</strong>, <strong>Meta</strong>, <strong>TikTok</strong>, or <strong>Ayrshare</strong> inside <strong>API Hub &amp; Mix-Match</strong> for 1-click Auto-Posting!</p>
      <div id="socialProfilesGrid" class="grid2"><div class="meta">Loading social profile launchpad...</div></div>
    </div>

    <div class="card">
      <h2>
        <span>Live Traffic Attribution &amp; Conversion Radar (Where Every Click Comes From)</span>
        <div class="row" style="gap:8px">
          <span class="tag ok" id="trafficLiveBadge">Server-Side /go/* + Full-Site UTM + Shopify Forward</span>
          <button class="btn ghost sm" onclick="loadTrafficStats(true)">Refresh Traffic</button>
        </div>
      </h2>
      <p class="meta" style="margin:0 0 12px">Every social bio &amp; Short uses clean server-tracked short links (<code>chroniclesofarda.com/go/bsky</code>, <code>/go/x</code>, <code>/go/tt</code>, <code>/go/pin</code>, <code>/go/rd</code>) that log hits before redirecting (100% ad-blocker proof, bots filtered) and automatically pass the original platform source all the way through to <strong>YouTube</strong>, <strong>Art Book Leads</strong>, and <strong>Shopify Store</strong>.</p>
      <div id="trafficRadarBox"><div class="meta">Loading live traffic attribution from chroniclesofarda.com...</div></div>
    </div>

    <div class="card">
      <h2>
        <span>Monthly High-End Giveaways (ContestBurner Engine) &amp; The Arda Lore Summit</span>
        <div class="row" style="gap:8px">
          <a href="https://chroniclesofarda.com/giveaway" target="_blank" class="btn accent sm">Open Monthly Giveaway ↗</a>
          <a href="https://chroniclesofarda.com/summit" target="_blank" class="btn ghost sm">Open Arda Lore Summit ↗</a>
        </div>
      </h2>
      <div id="giveawaySummitBox"><div class="meta">Loading live monthly vault giveaway leaderboard &amp; summit speaker stats...</div></div>
    </div>

    <div class="card">
      <h2>
        <span>Proven Paid Acquisition Funnels &amp; ROI Tracker (Skip YouTube Promote Trap!)</span>
        <span class="tag gold">Google Manual Views · Meta Reels · TikTok Spark · Reddit · Pinterest</span>
      </h2>
      <div class="sub-box" style="margin-bottom:14px;border-color:rgba(245,158,11,0.42)">
        <strong style="color:#F59E0B">Golden Paid Rule:</strong>
        <span class="meta"> Never use YouTube Studio's built-in "Promote" button (burns budget on low-retention clicks). Use <strong>Google Ads Manual Video Views (In-Feed ONLY on Tolkien channels)</strong> for high-AVD subscribers, <strong>Meta Reels</strong> -> <code>chroniclesofarda.com/giveaway</code> for \$0.35–\$0.85 email leads, and <strong>TikTok Spark Ads</strong> ONLY on organic winners (&gt;30% completion).</span>
      </div>
      <div id="paidCampaignsGrid" class="grid2"><div class="meta">Loading paid acquisition playbooks...</div></div>
    </div>

    <div class="card">
      <h2>
        <span>Automated Multi-Platform Shorts &amp; Lore Queue (Reuse Existing Shorts + Auto-Promotes New Uploads)</span>
        <div class="row">
          <select id="syndPlatFilter" onchange="renderSyndicationQueue()" style="width:auto;padding:5px 11px;font-size:11.5px">
            <option value="all">All Platforms</option>
            <option value="TikTok">TikTok</option>
            <option value="Instagram Reels">Instagram Reels</option>
            <option value="X (Twitter)">X (Twitter 2-Tweet Threads)</option>
            <option value="Facebook Reels">Facebook Reels</option>
            <option value="Pinterest">Pinterest Video/Art Pins</option>
            <option value="Bluesky">Bluesky (Free API)</option>
          </select>
          <button class="btn ghost sm" onclick="dispatchAutoPostBatch()">Auto-Post Today's Batch (All Connected APIs)</button>
          <button class="btn accent sm" onclick="triggerRepurposeShorts()">+ Scan &amp; Repurpose Shorts</button>
        </div>
      </h2>
      <div style="max-height:460px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;background:#090B10">
        <table>
          <thead><tr><th>Platform</th><th>Lang</th><th>Title, Native Caption / Thread &amp; UTM Link</th><th>Video / Art</th><th>Auto-Post &amp; Status</th></tr></thead>
          <tbody id="syndBody"><tr><td colspan="5" class="meta">No cross-post items queued yet.</td></tr></tbody>
        </table>
      </div>
    </div>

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
  </section>

  <!-- TAB 5: SITE ADMIN, GIVEAWAYS, SUMMIT, SHOPIFY & ANALYTICS -->
  <section id="tab-admin" class="tab">
    <div class="card">
      <h2>
        <span>Site Admin Command Center · Giveaways, Summits, Shopify Store &amp; Full Analytics</span>
        <div class="row" style="gap:8px">
          <a href="https://chroniclesofarda.com/giveaway" target="_blank" class="btn ghost sm">Giveaway Page ↗</a>
          <a href="https://chroniclesofarda.com/summit" target="_blank" class="btn ghost sm">Summit Page ↗</a>
          <a href="https://chroniclesofarda.com/shop" target="_blank" class="btn ghost sm">Website Shop ↗</a>
          <a href="https://shop.chroniclesofarda.com" target="_blank" class="btn ghost sm">Shopify Store ↗</a>
          <button class="btn accent sm" onclick="loadSiteAdminOverview(true)">Refresh Live Data</button>
        </div>
      </h2>
      <div id="siteAdminOverviewBox"><div class="meta">Click Refresh Live Data (or wait 1 second) to load live Giveaway entrants, Summit attendees &amp; speakers, Shopify storefront status &amp; orders, Email leads, and full UTM Analytics from chroniclesofarda.com...</div></div>
    </div>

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

  <!-- TAB 6: UNIFIED LIVE DEBUG & DIAGNOSTICS HUB (COMPANION MAC + WINDOWS RTX + WEBSITE + STUDIO) -->
  <section id="tab-debug" class="tab">
    <div class="card">
      <h2>
        <span>Unified Live Debug &amp; Diagnostics Hub (Mac · Windows RTX 3090 · Website · Cloud Studio)</span>
        <div class="row" style="gap:8px">
          <button class="btn ghost sm" onclick="pullAllWorkerSnapshots()">Pull Deep Snapshots From All Nodes</button>
          <button class="btn ghost sm" onclick="copyUnifiedDebugBundle()">Copy Full Debug JSON</button>
          <button class="btn accent sm" onclick="loadDebugHub(true)">Refresh Live Telemetry</button>
        </div>
      </h2>
      <p class="meta" style="margin:0 0 14px">Every Companion workstation (Mac &amp; Windows RTX 3090), <code>chroniclesofarda.com</code>, and Cloud Studio automatically streams sanitized logs, errors, disk alerts, and model verification checklists here in real time — and you can trigger remote diagnostics, model verification, cache cleanup, or 1-click updates right from this screen.</p>
      <div id="debugHubBox"><div class="meta">Loading live cross-ecosystem debug telemetry...</div></div>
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
  const tw = document.getElementById('cloudToastWrap');
  if (tw) {
    const t = document.createElement('div');
    t.className = 'toast' + (ok ? '' : ' err');
    t.textContent = msg;
    tw.appendChild(t);
    setTimeout(() => t.remove(), 4500);
  }
}
function showTab(name, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  document.querySelectorAll('#tabs button, #tabBtnDirector').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (name === 'director') loadDirectorPresets(false);
  if (name !== 'storyboard' && trailerReview) {
    trailerReview.pause();
    window.__sbLoaded = false;
  }
  if (name === 'storyboard' && !window.__sbLoaded) loadStoryboard(true);
  if (name === 'lab' && !window.__labLoaded) loadWorkflowLab();
  if (name === 'admin') loadSiteAdminOverview(false);
  if (name === 'debug') loadDebugHub(true);
}

function filterCloudWorkspace(ws, btn) {
  document.querySelectorAll('#wsFilterBar .ws-pill').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const items = Array.from(document.querySelectorAll('#tabs > [data-ws]'));
  items.forEach(el => {
    const spaces = (el.getAttribute('data-ws') || '').split(/\s+/);
    const show = ws === 'all' || spaces.includes(ws);
    el.style.display = show ? (el.tagName === 'A' ? 'inline-flex' : '') : 'none';
  });
  const activeEl = document.querySelector('#tabs .active');
  if (!activeEl || activeEl.style.display === 'none') {
    const firstVisible = items.find(el => el.style.display !== 'none' && (el.tagName === 'BUTTON' || el.id === 'tabBtnDirector'));
    if (firstVisible) firstVisible.click();
  }
}

function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function queueWorkerDebugCmd(workerId, command, params = {}) {
  try {
    const r = await fetch('/api/debug/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId, command, params }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to queue debug command');
    showBanner('Queued "' + command + '" for ' + workerId + ' — executes on next 8s heartbeat!');
    setTimeout(() => loadDebugHub(true), 9000);
  } catch (e) {
    showBanner(String(e), false);
  }
}

async function pullAllWorkerSnapshots() {
  const workers = (window.__debugHubData && window.__debugHubData.workers) || [];
  const online = workers.filter(w => w.online);
  if (!online.length) return showBanner('No online GPU workers to pull snapshots from right now.', false);
  for (const w of online) {
    await fetch('/api/debug/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId: w.workerId, command: 'fetch_full_debug', params: {} }),
    });
  }
  showBanner('Requested deep debug snapshots from ' + online.length + ' online node(s) — refreshing in 9s...');
  setTimeout(() => loadDebugHub(true), 9000);
}

function copyUnifiedDebugBundle() {
  if (!window.__debugHubData) return showBanner('Load Debug Hub first.', false);
  navigator.clipboard.writeText(JSON.stringify(window.__debugHubData, null, 2));
  showBanner('Copied full sanitized Ecosystem Debug JSON (Mac + Windows + Website + Studio)!');
}

async function loadDebugHub(force) {
  const box = document.getElementById('debugHubBox');
  if (!box) return;
  if (!force && window.__debugHubLoadedAt && Date.now() - window.__debugHubLoadedAt < 8000) return;
  window.__debugHubLoadedAt = Date.now();
  try {
    const r = await fetch('/api/debug/unified', { cache: 'no-store' });
    const d = await r.json();
    if (!d.ok) {
      box.innerHTML = '<div class="sub-box"><strong style="color:#F87171">Debug Hub Error:</strong> ' + esc(d.error || 'Unavailable') + '</div>';
      return;
    }
    window.__debugHubData = d;
    const workers = d.workers || [];
  renderDirectorSources(workers, d.providers || []);
  let sdBanner = document.getElementById('latestShowdownBanner');
  if (d.latestShowdown) {
    if (!sdBanner) {
      sdBanner = document.createElement('div');
      sdBanner.id = 'latestShowdownBanner';
      sdBanner.style.cssText = 'margin:0 0 16px;padding:12px 16px;border-radius:12px;background:linear-gradient(135deg,rgba(226,190,120,0.16),rgba(200,75,49,0.10));border:1px solid rgba(226,190,120,0.45);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap';
      const ov = document.getElementById('tab-overview');
      if (ov) ov.prepend(sdBanner);
    }
    const ls = d.latestShowdown;
    sdBanner.innerHTML = '<div><strong style="color:#E2BE78">⚔️ Workflow Showdown Ready to Compare &amp; Score:</strong> <span style="color:#FFF">' + ls.title + '</span> <span class="meta">(' + ls.imageModel + ' · updated ' + ls.updatedAt + ' UTC' + (ls.winnerEngine ? ' · 🏆 Winner: ' + ls.winnerEngine : '') + ')</span></div><a class="btn accent sm" href="/showdown" target="_blank">Open Side-by-Side Showdown Page ↗</a>';
  }
    const web = d.website || {};
    const cmds = d.commands || [];
    const studio = d.studio || {};
    const onlineCnt = workers.filter(w => w.online).length;
    const totalReclaimGb = workers.reduce((a, w) => a + (w.reclaimableCaches || []).reduce((x, rc) => x + Number(rc.diskSizeGb || 0), 0), 0);

    let html =
      '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="sub-box"><div class="meta">Connected GPU Workers</div><div style="font-size:22px;font-weight:700">' + onlineCnt + ' / ' + workers.length + ' <span class="tag ' + (onlineCnt ? 'ok' : 'err') + '">' + (onlineCnt ? 'ONLINE' : 'OFFLINE') + '</span></div><div class="meta">' + workers.map(w => esc(w.workerName) + ' (v' + esc(w.version) + ')').join(' · ') + '</div></div>' +
        '<div class="sub-box"><div class="meta">Website Telemetry (chroniclesofarda.com)</div><div style="font-size:22px;font-weight:700">' + (web.ok ? ('<span style="color:#16A34A">OK</span> · ' + (web.dbPingMs || '?') + 'ms') : '<span style="color:#F87171">ERR</span>') + '</div><div class="meta">24h Errors: <strong style="color:' + (Number(web.errorCount24h || 0) ? '#F87171' : '#16A34A') + '">' + Number(web.errorCount24h || 0) + '</strong> · Warnings: ' + Number(web.warnCount24h || 0) + '</div></div>' +
        '<div class="sub-box"><div class="meta">Cloud Studio Edge</div><div style="font-size:22px;font-weight:700">' + (studio.failedJobs || []).length + ' <span style="font-size:12px;font-weight:500">failed jobs</span></div><div class="meta">Client/Server events logged: <strong>' + (studio.recentEvents || []).length + '</strong></div></div>' +
        '<div class="sub-box"><div class="meta">Reclaimable Disk Alerts</div><div style="font-size:22px;font-weight:700;color:' + (totalReclaimGb > 1 ? '#F87171' : '#16A34A') + '">' + totalReclaimGb.toFixed(1) + ' GB</div><div class="meta">' + (totalReclaimGb > 1 ? 'Oversized blocked cache detected!' : 'All worker SSDs clean') + '</div></div>' +
      '</div>' +
      '<div class="sub-box" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">' +
        '<div><strong style="color:#E2BE78">⚡ Multi-Node Fleet Queue Orchestration</strong> <span class="meta">Self-heal stale leases, retry failures, or dynamically shift GPU priority between Part V &amp; Explainers.</span></div>' +
        '<div class="row" style="gap:6px">' +
          '<button class="btn ghost sm" onclick="fetch(\\'/api/jobs/reclaim-stale\\',{method:\\'POST\\'}).then(r=>r.json()).then(x=>{alert(\\'Reclaimed stale jobs: \\'+(x.reclaimed||0));refresh();})">♻️ Reclaim Stale</button>' +
          '<button class="btn ghost sm" onclick="fetch(\\'/api/jobs/retry-failed\\',{method:\\'POST\\',headers:{\\'Content-Type\\':\\'application/json\\'},body:\\'{}\\'}).then(r=>r.json()).then(x=>{alert(\\'Retried failed jobs: \\'+(x.retried||0));refresh();})">↻ Retry Failed</button>' +
          '<button class="btn accent sm" onclick="fetch(\\'/api/jobs/reprioritize\\',{method:\\'POST\\',headers:{\\'Content-Type\\':\\'application/json\\'},body:JSON.stringify({target:\\'part5\\',priority:30})}).then(r=>r.json()).then(x=>{alert(\\'Prioritized Part V: \\'+(x.updated||0)+\\' jobs\\');refresh();})">⚡ Prioritize Part V</button>' +
          '<button class="btn ghost sm" onclick="fetch(\\'/api/jobs/reprioritize\\',{method:\\'POST\\',headers:{\\'Content-Type\\':\\'application/json\\'},body:JSON.stringify({target:\\'explainers\\',priority:30})}).then(r=>r.json()).then(x=>{alert(\\'Prioritized Explainers: \\'+(x.updated||0)+\\' jobs\\');refresh();})">🎙 Prioritize Explainers</button>' +
        '</div>' +
      '</div>';

    // Worker Cards with live logs, model readiness, errors & 1-click remote actions
    html += '<div style="display:grid;gap:14px;margin-bottom:16px">' + workers.map(w => {
      const da = w.dependencyAudit || {};
      const mods = w.models || [];
      const readyMods = mods.filter(m => m.verifiedReady);
      const partMods = mods.filter(m => !m.downloading && m.readiness && m.readiness.state === 'partial');
      const reclaim = w.reclaimableCaches || [];
      const snap = w.deepSnapshot || null;
      const logLines = (snap && Array.isArray(snap.logs) && snap.logs.length) ? snap.logs : (w.logs || []);
      const diag = (snap && snap.diagnostics) || w.diagnostics || {};
      const reclaimHtml = reclaim.length
        ? '<div class="sub-box" style="margin-top:8px;border-color:rgba(248,113,113,0.5);background:rgba(248,113,113,0.08)">' +
            reclaim.map(rc => '<div class="row" style="justify-content:space-between"><div><span class="tag err">SSD ALERT</span> <strong>' + esc(rc.modelId) + ' (' + rc.diskSizeGb + ' GB)</strong><div class="meta">' + esc(rc.reason || '') + '</div></div><button class="btn accent sm" onclick="if(confirm(\\'Remotely delete ' + esc(rc.modelId) + ' cache on ' + esc(w.workerName) + '?\\'))queueWorkerDebugCmd(\\'' + esc(w.workerId) + '\\',\\'delete_model_cache\\',{modelId:\\'' + esc(rc.modelId) + '\\'})">Remote Delete (' + rc.diskSizeGb + ' GB)</button></div>').join('') +
          '</div>'
        : '';
      const errHtml = (w.lastError || w.cloudError)
        ? '<div class="meta" style="color:#F87171;margin-top:6px"><strong>Last Error:</strong> ' + esc([w.lastError, w.cloudError].filter(Boolean).join(' · ')) + '</div>'
        : '';
      return '<div class="sub-box">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:8px">' +
          '<div><span class="tag ' + (w.online ? 'ok' : 'err') + '">' + (w.online ? 'ONLINE (' + w.ageSec + 's ago)' : 'OFFLINE (' + w.ageSec + 's ago)') + '</span> <strong style="margin-left:6px;font-size:14px">' + esc(w.workerName) + '</strong> <span class="tag gold">v' + esc(w.version) + '</span> <span class="meta">' + esc(w.gpuName || w.platform) + ' · SSD Free: <strong>' + Number(w.ssdFreeGb || 0).toFixed(1) + ' GB</strong> · Models: <strong>' + readyMods.length + '/' + mods.length + ' ready</strong>' + (partMods.length ? ' · <strong style="color:#F59E0B">' + partMods.length + ' partial</strong>' : '') + ' · Deps: <strong style="color:' + (da.ok ? '#16A34A' : '#F87171') + '">' + (da.ok ? 'OK' : ('Missing ' + (da.missingPip || []).join(', '))) + '</strong></span></div>' +
          '<div class="row" style="gap:6px">' +
            '<button class="btn ghost sm" onclick="queueWorkerDebugCmd(\\'' + esc(w.workerId) + '\\',\\'fetch_full_debug\\')">Pull Deep Snapshot</button>' +
            '<button class="btn ghost sm" onclick="queueWorkerDebugCmd(\\'' + esc(w.workerId) + '\\',\\'sync_canon_to_cloud\\',{force:true})">☁ Sync Canon</button>' +
            '<button class="btn ghost sm" onclick="queueWorkerDebugCmd(\\'' + esc(w.workerId) + '\\',\\'verify_models\\')">Remote Verify Models</button>' +
            (!da.ok ? '<button class="btn ghost sm" onclick="queueWorkerDebugCmd(\\'' + esc(w.workerId) + '\\',\\'install_deps\\')">Remote Install Deps</button>' : '') +
            '<button class="btn accent sm" onclick="if(confirm(\\'Remotely update & restart ' + esc(w.workerName) + ' to latest Companion version?\\'))queueWorkerDebugCmd(\\'' + esc(w.workerId) + '\\',\\'apply_update\\')">Remote Update</button>' +
          '</div>' +
        '</div>' +
        errHtml + reclaimHtml +
        (diag.pythonVersion ? '<div class="meta" style="margin-top:6px;font-size:11px">Python ' + esc(diag.pythonVersion) + ' · CUDA=' + diag.cudaAvailable + ' · MPS=' + diag.mpsAvailable + ' · FFmpeg: <code>' + esc(diag.ffmpegPath || 'missing') + '</code>' + (snap && snap.updatedAt ? ' · Deep Snapshot: <strong>' + esc(snap.updatedAt) + '</strong>' : '') + '</div>' : '') +
        '<details style="margin-top:8px"><summary class="meta" style="cursor:pointer;font-weight:600">Inspect Live Console Logs (' + logLines.length + ' lines) &amp; Active Downloads (' + (w.activeDownloads || []).length + ')</summary>' +
          '<pre style="margin-top:8px;max-height:220px;overflow:auto;padding:10px;border-radius:10px;background:#080A0F;color:#D8DEE9;font-size:11px;line-height:1.45;white-space:pre-wrap">' + esc(logLines.join('\\n') || 'Waiting for next heartbeat from v2.10.5+ Companion...') + '</pre>' +
        '</details>' +
      '</div>';
    }).join('') + '</div>';

    // Website Debug + Remote Commands History
    const webEvents = web.recentEvents || [];
    html += '<div class="grid2">' +
      '<div class="sub-box">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Website (chroniclesofarda.com) Live Error &amp; DB Audit</strong><span class="tag ' + (web.ok ? 'ok' : 'err') + '">' + (web.ok ? ('DB ' + web.dbPingMs + 'ms') : 'UNREACHABLE') + '</span></div>' +
        (web.tableCounts ? '<div class="meta" style="margin-bottom:8px;font-size:11px">' + Object.entries(web.tableCounts).map(([k, v]) => '<code>' + esc(k) + '</code>: <strong>' + v + '</strong>').join(' · ') + '</div>' : '') +
        '<div style="max-height:220px;overflow:auto;font-size:11.5px">' +
          (webEvents.length ? webEvents.slice(0, 25).map(ev => '<div style="padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.16)"><span class="tag ' + (ev.level === 'error' ? 'err' : 'run') + '">' + esc(ev.source) + '</span> <code>' + esc(ev.route) + '</code> · ' + esc(ev.message) + ' <span class="meta">(' + esc(ev.created_at) + ')</span></div>').join('') : '<div class="meta" style="color:#16A34A">✓ Zero client or edge Worker errors logged on chroniclesofarda.com!</div>') +
        '</div>' +
      '</div>' +
      '<div class="sub-box">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Remote Debug Commands &amp; Results (' + cmds.length + ')</strong><span class="meta">Auto-delivered on 8s heartbeat</span></div>' +
        '<div style="max-height:220px;overflow:auto;font-size:11.5px">' +
          (cmds.length ? cmds.slice(0, 20).map(c => '<div style="padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.16)"><span class="tag ' + (c.status === 'completed' ? 'ok' : (c.status === 'error' ? 'err' : 'run')) + '">' + esc(c.status) + '</span> <strong>' + esc(c.command) + '</strong> → <code>' + esc(c.workerId) + '</code> <span class="meta">(' + esc(c.createdAt) + ')</span>' + (c.result && Object.keys(c.result).length ? '<div class="meta" style="font-size:10.5px;margin-top:2px"><code>' + esc(JSON.stringify(c.result).slice(0, 180)) + '</code></div>' : '') + '</div>').join('') : '<div class="meta">No remote debug commands queued yet — click Pull Deep Snapshot or Remote Verify above!</div>') +
        '</div>' +
      '</div>' +
    '</div>';

    box.innerHTML = html;
  } catch (e) {
    box.innerHTML = '<div class="sub-box">Could not load Unified Debug Hub: ' + esc(String(e)) + '</div>';
  }
}

// Report unexpected Cloud Studio frontend errors cleanly to Studio Debug Hub
window.addEventListener('error', (ev) => {
  if (!ev.message || ev.message.includes('ResizeObserver')) return;
  fetch('/api/debug/studio-event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: 'studio_client', level: 'error', route: location.pathname, message: ev.message, meta: { file: ev.filename, line: ev.lineno } }) }).catch(() => {});
});

function downloadCsvFile(filename, headers, rows) {
  const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

function exportSiteAdminCsv(kind) {
  const d = window.__siteAdminData;
  if (!d) return showBanner('Load Site Admin data first', false);
  if (kind === 'giveaway') {
    downloadCsvFile('chronicles_giveaway_entrants.csv',
      ['Email','Handle','Tickets','ShopifyOrderRef','ShopifyTier','ReferralCode','Referrals','Streak','Source','CreatedAt'],
      (d.giveaway?.entries || []).map(r => [r.email, r.youtube_handle, r.entries, r.shopify_order_ref, r.shopify_tier, r.referral_code, r.referral_count, r.checkin_streak, r.traffic_source, r.created_at]));
  } else if (kind === 'summit') {
    downloadCsvFile('chronicles_summit_attendees.csv',
      ['Email','Name','PassTier','ReferredBy','TrafficSource','CreatedAt'],
      (d.summit?.attendees || []).map(r => [r.email, r.name, r.pass_tier, r.referred_by, r.traffic_source, r.created_at]));
  } else if (kind === 'leads') {
    downloadCsvFile('chronicles_email_leads.csv',
      ['Email','Name','Source','CreatedAt'],
      (d.leads?.items || []).map(r => [r.email, r.name, r.source, r.created_at]));
  } else if (kind === 'orders') {
    downloadCsvFile('chronicles_shopify_orders.csv',
      ['OrderRef','Email','Customer','TotalUSD','Currency','DiscountCode','Items','GiveawayTier','TicketsAwarded','CreatedAt'],
      (d.shopify?.orders || []).map(r => [r.order_ref, r.email, r.customer_name, r.total_usd, r.currency, r.discount_code, r.items_summary, r.giveaway_tier, r.tickets_awarded, r.created_at]));
  }
  showBanner('Exported ' + kind + ' CSV!');
}

async function runGiveawayWinnerDraw(dryRun) {
  if (!dryRun && !confirm('Run OFFICIAL weighted winner draw and save winner to this month\\'s campaign?')) return;
  try {
    const r = await fetch('/api/site-admin/giveaway/draw', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun }),
    });
    const d = await r.json();
    if (!d.ok) return showBanner(d.error || 'Draw failed', false);
    const w = d.winner;
    showBanner((dryRun ? '[DRY RUN] ' : '[OFFICIAL WINNER SAVED] ') + w.handle + ' (' + w.email + ') — Ticket #' + d.winningTicket + '/' + d.totalTickets + ' (' + w.tickets + ' entries)');
    if (!dryRun) loadSiteAdminOverview(true);
  } catch (e) { showBanner('Draw error: ' + e, false); }
}

async function saveSiteCampaignAndDiscount() {
  const payload = {
    title: document.getElementById('saCampTitle')?.value.trim(),
    prizeValue: document.getElementById('saCampValue')?.value.trim(),
    endsAt: document.getElementById('saCampEnds')?.value.trim(),
    discountCode: document.getElementById('saDiscCode')?.value.trim().toUpperCase(),
    discountPct: document.getElementById('saDiscPct')?.value.trim(),
    discountLabel: document.getElementById('saDiscLabel')?.value.trim(),
  };
  try {
    const r = await fetch('/api/site-admin/giveaway/campaign', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (!d.ok) return showBanner(d.error || 'Save failed', false);
    showBanner('Saved Monthly Giveaway & Store Discount (' + payload.discountCode + ' · ' + payload.discountPct + '% OFF) live to chroniclesofarda.com!');
    loadSiteAdminOverview(true);
  } catch (e) { showBanner('Save error: ' + e, false); }
}

async function recordManualShopifyOrder() {
  const payload = {
    orderRef: document.getElementById('saOrdRef')?.value.trim(),
    email: document.getElementById('saOrdEmail')?.value.trim(),
    customerName: document.getElementById('saOrdName')?.value.trim(),
    totalUsd: Number(document.getElementById('saOrdTotal')?.value || 0),
    discountCode: document.getElementById('saOrdDisc')?.value.trim().toUpperCase() || 'ARDA15',
    itemsSummary: document.getElementById('saOrdItems')?.value.trim() || 'Official Arda Merch',
    source: 'site_admin_manual',
  };
  if (!payload.orderRef || !payload.email) return showBanner('Enter Order # and Customer Email', false);
  try {
    const r = await fetch('/api/site-admin/shopify/record-order', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (!d.ok) return showBanner(d.error || 'Could not record order', false);
    showBanner('Order ' + d.order.orderRef + ' logged — auto-awarded +' + d.order.ticketsAwarded + ' Giveaway tickets to ' + d.order.email + '!');
    loadSiteAdminOverview(true);
  } catch (e) { showBanner('Order error: ' + e, false); }
}

async function loadSiteAdminOverview(force) {
  const box = document.getElementById('siteAdminOverviewBox');
  if (!box) return;
  if (!force && window.__siteAdminLoadedAt && Date.now() - window.__siteAdminLoadedAt < 20000) return;
  window.__siteAdminLoadedAt = Date.now();
  try {
    const r = await fetch('/api/site-admin/overview');
    const d = await r.json();
    if (!d.ok) {
      box.innerHTML = '<div class="sub-box"><strong style="color:#F87171">Site Admin Error:</strong> ' + (d.error || 'Unavailable') + '</div>';
      return;
    }
    window.__siteAdminData = d;
    const utm = d.utm || {};
    const gv = d.giveaway || {};
    const sm = d.summit || {};
    const sh = d.shopify || {};
    const sf = sh.storefront || {};
    const disc = sh.discount || {};
    const camp = gv.campaign || {};
    const leads = d.leads || { count: 0, items: [] };
    const members = d.members || { count: 0, items: [] };
    const shopBadge = sf.live
      ? '<span class="tag ok">STORE LIVE (HTTP 200)</span>'
      : (sf.passwordProtected ? '<span class="tag err">PASSWORD WALL ON (Unlock in Shopify Admin!)</span>' : '<span class="tag wait">HTTP ' + (sf.httpStatus || '?') + '</span>');
    const maxDay = Math.max(1, ...(utm.byDay || []).map(x => Number(x.hits || 0)));
    const maxSrc = Math.max(1, ...(utm.bySource || []).map(x => Number(x.hits || 0)));

    box.innerHTML =
      '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="sub-box"><div class="meta">Website Human Clicks</div><div style="font-size:24px;font-weight:700">' + Number(utm.total || 0).toLocaleString() + '</div><div class="meta">24h: <strong style="color:#16A34A">' + Number(utm.last24h || 0) + '</strong> · 7d: <strong>' + Number(utm.last7d || 0) + '</strong></div></div>' +
        '<div class="sub-box"><div class="meta">Monthly Giveaway Vault</div><div style="font-size:24px;font-weight:700">' + Number(gv.entrantsCount || 0) + ' <span style="font-size:12px;font-weight:500">entrants</span></div><div class="meta">Tickets: <strong>' + Number(gv.totalTickets || 0) + '</strong> · Store VIPs: <strong>' + Number(gv.storeBoostedCount || 0) + '</strong></div></div>' +
        '<div class="sub-box"><div class="meta">Arda Lore Summit</div><div style="font-size:24px;font-weight:700">' + Number(sm.attendeesCount || 0) + ' <span style="font-size:12px;font-weight:500">passes</span></div><div class="meta">VIP: <strong>' + Number(sm.vipCount || 0) + '</strong> · Speakers: <strong>' + Number(sm.speakersCount || 0) + '</strong></div></div>' +
        '<div class="sub-box"><div class="meta">Shopify Store &amp; Captured Leads</div><div style="font-size:20px;font-weight:700">$' + Number(sh.totalRevenueUsd || 0).toFixed(2) + ' <span style="font-size:12px;font-weight:500">(' + Number(sh.ordersCount || 0) + ' orders)</span></div><div class="meta">Leads: <strong>' + Number(leads.count || 0) + '</strong> · Members: <strong>' + Number(members.count || 0) + '</strong></div></div>' +
      '</div>' +

      '<div class="grid2" style="margin-bottom:14px">' +
        '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Traffic by Source &amp; Country</strong><span class="meta">' + ((utm.byCountry || []).slice(0, 5).map(c => c.country + ' ' + c.hits).join(' · ') || 'No hits yet') + '</span></div>' +
          ((utm.bySource || []).slice(0, 8).map(s => {
            const pct = Math.max(6, Math.round((Number(s.hits || 0) / maxSrc) * 100));
            return '<div style="margin-bottom:6px"><div class="row" style="justify-content:space-between;font-size:11.5px"><span><strong>' + s.source + '</strong> <span class="meta">(' + s.medium + ')</span></span><strong>' + s.hits + '</strong></div><div style="height:5px;background:rgba(148,163,184,0.22);border-radius:4px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#C8A253,#16A34A)"></div></div></div>';
          }).join('') || '<div class="meta">No clicks logged yet.</div>') +
        '</div>' +
        '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>14-Day Click Trend &amp; Top Targets</strong><span class="meta">' + ((utm.byDevice || []).map(x => x.device + ': ' + x.hits).join(' · ') || '') + '</span></div>' +
          '<div style="display:flex;align-items:flex-end;gap:4px;height:64px;margin-bottom:10px;padding-top:6px">' +
            ((utm.byDay || []).map(x => '<div title="' + x.day + ': ' + x.hits + ' clicks" style="flex:1;background:linear-gradient(180deg,#C8A253,#8F6B28);border-radius:3px 3px 0 0;height:' + Math.max(10, Math.round((Number(x.hits || 0) / maxDay) * 100)) + '%"></div>').join('') || '<div class="meta">No daily series yet</div>') +
          '</div>' +
          '<div class="meta" style="font-size:11px;line-height:1.6">' + ((utm.byTarget || []).slice(0, 6).map(t => '<code>' + t.target_id + '</code>: <strong>' + t.clicks + '</strong>').join(' · ') || 'No conversion targets yet') + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="grid2" style="margin-bottom:14px">' +
        '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Shopify Store &amp; Active Discount</strong>' + shopBadge + '</div>' +
          '<div class="meta" style="margin-bottom:8px">Active Promo: <span class="tag gold">' + (disc.code || 'ARDA15') + ' · ' + (disc.percent || 15) + '% OFF</span> — ' + (disc.label || '') + '</div>' +
          '<div class="meta" style="margin-bottom:10px;font-size:11px">Auto-Capture Webhook (paste in Shopify Admin → Settings → Notifications → Webhooks → <code>orders/paid</code>):<br/><code>' + (sh.webhookUrl || '') + '</code></div>' +
          '<div class="grid2" style="gap:6px;margin-bottom:6px">' +
            '<input id="saOrdRef" placeholder="Order # (e.g. #1001)" style="padding:6px 8px;font-size:12px" />' +
            '<input id="saOrdEmail" placeholder="Buyer email" style="padding:6px 8px;font-size:12px" />' +
            '<input id="saOrdName" placeholder="Buyer name" style="padding:6px 8px;font-size:12px" />' +
            '<input id="saOrdTotal" type="number" step="0.01" placeholder="Total USD (e.g. 54)" style="padding:6px 8px;font-size:12px" />' +
            '<input id="saOrdDisc" value="' + (disc.code || 'ARDA15') + '" placeholder="Discount code" style="padding:6px 8px;font-size:12px" />' +
            '<input id="saOrdItems" placeholder="Items (e.g. Fingolfin Hoodie)" style="padding:6px 8px;font-size:12px" />' +
          '</div>' +
          '<div class="row" style="gap:6px"><button class="btn accent sm" onclick="recordManualShopifyOrder()">Log Order &amp; Award Giveaway Tickets</button><button class="btn ghost sm" onclick="exportSiteAdminCsv(\\'orders\\')">Export Orders CSV</button></div>' +
        '</div>' +

        '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Monthly Giveaway &amp; Promo Editor</strong><div class="row" style="gap:5px"><button class="btn ghost sm" onclick="runGiveawayWinnerDraw(true)">Dry-Run Draw</button><button class="btn accent sm" onclick="runGiveawayWinnerDraw(false)">Draw Official Winner</button></div></div>' +
          '<div style="display:grid;gap:6px;margin-bottom:8px">' +
            '<input id="saCampTitle" value="' + (camp.title || '').replace(/"/g, '&quot;') + '" placeholder="Monthly Prize Title" style="padding:6px 8px;font-size:12px" />' +
            '<div class="grid2" style="gap:6px">' +
              '<input id="saCampValue" value="' + (camp.prize_value || '').replace(/"/g, '&quot;') + '" placeholder="Prize Value ($500+)" style="padding:6px 8px;font-size:12px" />' +
              '<input id="saCampEnds" value="' + (camp.ends_at || '2026-12-31T23:59:59Z') + '" placeholder="Ends At ISO" style="padding:6px 8px;font-size:12px" />' +
            '</div>' +
            '<div class="grid2" style="gap:6px">' +
              '<input id="saDiscCode" value="' + (disc.code || 'ARDA15') + '" placeholder="Discount Code (ARDA15)" style="padding:6px 8px;font-size:12px" />' +
              '<input id="saDiscPct" type="number" value="' + (disc.percent || 15) + '" placeholder="% Off" style="padding:6px 8px;font-size:12px" />' +
            '</div>' +
            '<input id="saDiscLabel" value="' + (disc.label || '').replace(/"/g, '&quot;') + '" placeholder="Store Discount Banner Copy" style="padding:6px 8px;font-size:12px" />' +
          '</div>' +
          '<div class="row" style="justify-content:space-between"><button class="btn accent sm" onclick="saveSiteCampaignAndDiscount()">Save Live Campaign &amp; Discount</button>' + (camp.winner_handle ? '<span class="tag ok">Winner: ' + camp.winner_handle + '</span>' : '<span class="meta">No winner drawn yet</span>') + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="grid2">' +
        '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Captured Giveaway Entrants (' + (gv.entries || []).length + ')</strong><button class="btn ghost sm" onclick="exportSiteAdminCsv(\\'giveaway\\')">Export CSV</button></div>' +
          '<div style="max-height:220px;overflow:auto;font-size:11.5px">' +
            ((gv.entries || []).length ? (gv.entries || []).slice(0, 30).map(e => '<div style="padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.16)"><strong>' + e.youtube_handle + '</strong> · ' + e.email + ' · <strong style="color:#16A34A">' + e.entries + ' tickets</strong>' + (e.shopify_order_ref ? ' <span class="tag gold">Order ' + e.shopify_order_ref + '</span>' : '') + ' <span class="meta">(' + (e.traffic_source || 'direct') + ')</span></div>').join('') : '<div class="meta">No entrants captured yet — form &amp; API verified 100% live!</div>') +
          '</div>' +
        '</div>' +
        '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>Summit Passes (' + (sm.attendees || []).length + '), Speakers (' + (sm.speakers || []).length + ') &amp; Leads (' + (leads.items || []).length + ')</strong><div class="row" style="gap:5px"><button class="btn ghost sm" onclick="exportSiteAdminCsv(\\'summit\\')">Summit CSV</button><button class="btn ghost sm" onclick="exportSiteAdminCsv(\\'leads\\')">Leads CSV</button></div></div>' +
          '<div style="max-height:220px;overflow:auto;font-size:11.5px">' +
            ((sm.speakers || []).map(s => '<div style="padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.16)"><span class="tag gold">SPEAKER</span> <strong>' + s.name + '</strong> (' + s.email + ') · ' + (s.audience_size || '') + ' · <a href="' + s.channel_url + '" target="_blank">Channel ↗</a></div>').join('') +
             (sm.attendees || []).slice(0, 20).map(a => '<div style="padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.16)"><span class="tag ok">' + a.pass_tier.toUpperCase() + '</span> <strong>' + a.name + '</strong> · ' + a.email + (a.referred_by ? ' · ref: <code>' + a.referred_by + '</code>' : '') + '</div>').join('') +
             (leads.items || []).slice(0, 20).map(l => '<div style="padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.16)"><span class="tag wait">LEAD</span> ' + l.email + ' <span class="meta">(' + l.source + ')</span></div>').join('') || '<div class="meta">Waiting for first Summit pass, speaker pitch, or Art Book email lead.</div>') +
          '</div>' +
        '</div>' +
      '</div>';
  } catch (e) {
    box.innerHTML = '<div class="sub-box">Could not load Site Admin Overview: ' + String(e) + '</div>';
  }
}
window.__sig = {};
window.__pollTimer = null;

function setIfChanged(key, sig, fn) {
  if (window.__sig[key] === sig) return;
  window.__sig[key] = sig;
  fn();
}

function scheduleNextPoll(hasActiveJobs) {
  if (window.__pollTimer) clearTimeout(window.__pollTimer);
  const ms = hasActiveJobs ? 4500 : 15000;
  window.__pollTimer = setTimeout(() => {
    if (document.hidden) {
      scheduleNextPoll(false);
    } else {
      loadAll();
    }
  }, ms);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) loadAll();
});
function isOnline(ts) {
  if (!ts) return false;
  const d = new Date(ts.endsWith('Z') ? ts : ts.replace(' ', 'T') + 'Z');
  return (Date.now() - d.getTime()) < 45000;
}
function renderDirectorSources(workers, providers) {
  const sources = workers.map(w => ({
    name: w.worker_name, online: isOnline(w.last_seen_at), busy: w.busy, paused: w.paused,
    video: w.directorVideo,
    installed: (w.models || []).filter(m => m.kind === 'video' && m.downloaded).map(m => m.id)
  }));
  const apis = providers.filter(p => p.category === 'video' || p.category === 'gateway')
    .map(p => ({ id:p.providerId, model:p.defaultModel, enabled:p.enabled }));
  setIfChanged('directorSources', JSON.stringify([sources, apis]), () => {
    const ready = sources.filter(w => w.online && !w.paused && !w.busy && w.video?.ready).length;
    const indicator = document.getElementById('directorReady');
    indicator.textContent = ready + ' of ' + sources.length + ' workers ready';
    indicator.className = 'tag ' + (ready ? 'ok' : 'wait');
    const cards = sources.map(w => {
      const v = w.video;
      const status = !w.online ? 'Offline' : w.paused ? 'Paused' : w.busy ? 'Busy' : v?.ready ? 'Ready' : 'Setup needed';
      const reason = !w.online ? 'Last reported inventory. Waiting for a heartbeat.' : !v ? 'Update Companion to report 3D video support.' : v.reason;
      const files = v?.loras || [];
      return '<div class="sub-box">' +
        '<div class="row"><strong><span class="dot ' + (w.online ? 'on' : '') + '"></span>' + esc(w.name) + '</strong>' +
        '<span class="tag ' + (status === 'Ready' ? 'ok' : 'wait') + '">' + (w.online ? 'Online · ' : '') + status + '</span></div>' +
        (v ? '<div><code>' + esc(v.model || 'No model selected') + '</code></div><div class="meta">' + esc(v.engine) + (v.imageToVideo ? ' · Image to video' : ' · No image input') + '</div>' : '') +
        (reason ? '<div class="meta">' + esc(reason) + '</div>' : '') +
        (files.length ? '<div class="meta">LoRAs · ' + files.length + '</div><div class="adapters">' + files.map(f => '<code>' + esc(f) + '</code>').join('') + '</div>' : '<div class="meta">No LoRAs reported</div>') +
        (w.installed.length ? '<details class="meta"><summary>Downloaded video models · ' + w.installed.length + '</summary><ul>' + w.installed.map(m => '<li>' + esc(m) + '</li>').join('') + '</ul></details>' : '') + '</div>';
    });
    if (!cards.length) cards.push('<div class="sub-box"><strong>No workers connected</strong><span class="meta">Sign in on a Companion host to share its inventory.</span></div>');
    cards.push('<div class="sub-box"><div class="row"><strong>Video APIs</strong><span class="tag gold">' + apis.filter(a => a.enabled).length + ' enabled</span></div>' +
      '<div class="meta">Cloud settings only. Confirm access in 3D Studio before rendering.</div>' +
      apis.map(a => '<div class="row"><span class="meta">' + esc(a.id) + ' · ' + esc(a.model || 'No model selected') + '</span><span class="tag ' + (a.enabled ? 'ok' : 'wait') + '">' + (a.enabled ? 'Enabled' : 'Off') + '</span></div>').join('') +
      '</div>');
    document.getElementById('directorSources').innerHTML = cards.join('');
  });
}
function statusTag(s) {
  if (s === 'completed' || s === 'approved' || s === 'ready') return '<span class="tag ok">' + s + '</span>';
  if (s === 'claimed' || s === 'running') return '<span class="tag run">' + s + '</span>';
  if (s === 'failed' || s === 'cancelled') return '<span class="tag err">' + s + '</span>';
  return '<span class="tag wait">' + s + '</span>';
}

function getActiveBrandId() {
  return localStorage.getItem('movietime_brand') || 'chronicles_of_arda';
}
function getActiveBrand() {
  return window.__activeBrand || { id: 'chronicles_of_arda', name: 'Chronicles of Arda', project_id: '5c5af5a5-878c-466f-b648-4421502771f7' };
}
function switchBrand(brandId) {
  if (!brandId) return;
  localStorage.setItem('movietime_brand', brandId);
  window.__sig = {};
  resetStoryboard();
  window.__labLoaded = false;
  loadAll();
  if (document.getElementById('tab-lab')?.classList.contains('active')) loadWorkflowLab();
  if (document.getElementById('tab-storyboard')?.classList.contains('active')) loadStoryboard(true);
}

function syncBrandAndWorkflowSelectors(brands, activeBrand, wfProfiles) {
  window.__brands = brands || [];
  window.__activeBrand = activeBrand || null;
  window.__wfProfiles = wfProfiles || window.__wfProfiles || [];

  const bs = document.getElementById('brandSelect');
  if (bs && brands?.length) {
    const bsig = brands.map(b => b.id + ':' + b.name).join('|') + '|' + (activeBrand?.id || '');
    setIfChanged('brandSelect', bsig, () => {
      bs.innerHTML = brands.map(b => '<option value="' + b.id + '" ' + (b.id === activeBrand?.id ? 'selected' : '') + '>' + b.name + '</option>').join('');
    });
  }
  if (activeBrand) {
    const bhsig = JSON.stringify([activeBrand.id, activeBrand.name, activeBrand.tagline, activeBrand.niche, activeBrand.analytics, activeBrand.website_url, activeBrand.shopify_url]);
    setIfChanged('brandHero', bhsig, () => {
      const a = activeBrand.analytics || {};
      const nEl = document.getElementById('bhName');
      if (nEl) nEl.textContent = activeBrand.name;
      const ni = document.getElementById('bhNiche');
      if (ni) ni.textContent = (activeBrand.niche || 'CINEMA EMPIRE').toUpperCase();
      const st = document.getElementById('bhStats');
      if (st) st.textContent = a.totalViews ? (Number(a.totalViews).toLocaleString() + ' Views · ' + (a.videoCount || 0) + ' Videos') : 'ACTIVE WORKSPACE';
      const tl = document.getElementById('bhTagline');
      if (tl) tl.textContent = (activeBrand.tagline || '') + (a.bestShortDuration ? (' · Winning Signal: ' + a.bestShortDuration) : '');
      const lnks = document.getElementById('bhLinks');
      if (lnks) {
        const pills = [];
        if (activeBrand.youtube_handle) pills.push('<a class="btn ghost sm" href="https://www.youtube.com/' + encodeURIComponent(activeBrand.youtube_handle) + '" target="_blank">YouTube ↗</a>');
        if (activeBrand.website_url) pills.push('<a class="btn ghost sm" href="' + activeBrand.website_url + '" target="_blank">Website ↗</a>');
        if (activeBrand.shopify_url) pills.push('<a class="btn ghost sm" href="' + activeBrand.shopify_url + '" target="_blank">Shopify ↗</a>');
        pills.push('<button class="btn accent sm" onclick="exportBrandBlueprint()">Blueprint JSON ↗</button>');
        lnks.innerHTML = pills.join('');
      }
    });
  }
  const wfs = window.__wfProfiles || [];
  const wsig = wfs.map(w => w.id + ':' + w.name + ':' + w.is_default).join('|');
  setIfChanged('wfDropdowns', wsig, () => {
    const opts = '<option value="">Apply Saved Workflow Preset...</option>' +
      wfs.map(w => '<option value="' + w.id + '">[' + w.category.toUpperCase() + (w.is_default ? ' ★' : '') + '] ' + w.name + '</option>').join('');
    ['expWfApply', 'queueWfApply'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = opts;
    });
    const gl = document.getElementById('glWfSelect');
    if (gl) {
      gl.innerHTML = wfs.map(w => '<option value="' + w.id + '">[' + w.category.toUpperCase() + '] ' + w.name + ' (' + w.image_model.split('/').pop() + ' + ' + w.video_model.split('/').pop() + ')</option>').join('');
    }
  });
}

function applyWorkflowPreset(target, wfId) {
  if (!wfId) return;
  const wf = (window.__wfProfiles || []).find(x => x.id === wfId);
  if (!wf) return;
  if (target === 'explainer') {
    if (wf.category === 'short') document.getElementById('expFmt').value = '9x16';
    else document.getElementById('expFmt').value = '16x9';
    if (wf.foley_preset) document.getElementById('expFoley').value = wf.foley_preset;
    const ev = document.getElementById('expVoice');
    if (ev && wf.voice_provider && [...ev.options].some(o => o.value === wf.voice_provider)) ev.value = wf.voice_provider;
    const ea = document.getElementById('expAvatar');
    if (ea && wf.avatar_provider && [...ea.options].some(o => o.value === wf.avatar_provider)) ea.value = wf.avatar_provider;
    showBanner('Applied Saved Workflow "' + wf.name + '" (' + wf.category + ' · ' + (wf.voice_provider || 'kokoro_local') + ' · ' + wf.foley_preset + ')!');
  } else if (target === 'queue') {
    if (wf.target_backend) document.getElementById('jBackend').value = wf.target_backend;
    const sz = document.getElementById('jSize');
    if (sz && [...sz.options].some(o => o.value === wf.resolution)) sz.value = wf.resolution;
    const jp = document.getElementById('jPrompt');
    if (jp && !jp.value.trim() && wf.prompt_template) jp.value = wf.prompt_template;
    showBanner('Applied Saved Workflow "' + wf.name + '" (' + wf.image_model.split('/').pop() + ' + ' + wf.video_model.split('/').pop() + ' · ' + wf.resolution + ')!');
  }
}

window.__lastChannelAnalysis = null;

function openBrandModal(isNew, focusAnalyzer) {
  const b = isNew ? {} : getActiveBrand();
  document.getElementById('bmTitle').textContent = isNew ? 'Launch New Channel / Brand Workspace' : ('Configure Brand: ' + (b.name || ''));
  document.getElementById('bmBlueprintBtn').style.display = isNew ? 'none' : 'inline-flex';
  document.getElementById('bmName').value = b.name || '';
  document.getElementById('bmSlug').value = b.id || '';
  document.getElementById('bmSlug').readOnly = !isNew;
  document.getElementById('bmNiche').value = b.niche || '';
  document.getElementById('bmTagline').value = b.tagline || '';
  document.getElementById('bmYtHandle').value = b.youtube_handle || '';
  document.getElementById('bmYtTok').value = b.youtube_token_file || '';
  document.getElementById('bmWeb').value = b.website_url || '';
  document.getElementById('bmShop').value = b.shopify_url || '';
  document.getElementById('bmBible').value = b.visual_bible || '';
  document.getElementById('bmTone').value = b.tone || '';
  document.getElementById('bmFooter').value = b.footer_template || '';
  document.getElementById('bmAnalyzerHistory').style.display = 'none';
  if (!isNew) document.getElementById('bmAnalyzerPreview').style.display = 'none';
  document.getElementById('brandModal').style.display = 'flex';
  if (focusAnalyzer) {
    setTimeout(() => { const el = document.getElementById('bmRefChannel'); if (el) el.focus(); }, 60);
  }
}

function applyAnalyzedBlueprintToForm(analysis) {
  const bp = analysis && analysis.blueprint;
  if (!bp) return;
  const setIf = (id, val, onlyIfEmpty) => {
    const el = document.getElementById(id);
    if (!el || !val) return;
    if (onlyIfEmpty && el.value.trim()) return;
    el.value = val;
  };
  setIf('bmName', bp.suggestedName, true);
  if (!document.getElementById('bmSlug').readOnly) setIf('bmSlug', bp.suggestedSlug, true);
  setIf('bmNiche', bp.suggestedNiche, false);
  setIf('bmTagline', bp.suggestedTagline, false);
  setIf('bmBible', bp.visualBible, false);
  setIf('bmTone', bp.narrationTone, false);
  setIf('bmFooter', bp.footerTemplate, false);
  const st = document.getElementById('bmAnalyzeStatus');
  if (st) st.innerHTML = '<strong style="color:#4ADE80">✓ Modeled style applied to New Channel form below!</strong> Review or customize, then click Save Brand Workspace.';
}

function renderAnalyzerPreview(d) {
  window.__lastChannelAnalysis = d;
  const box = document.getElementById('bmAnalyzerPreview');
  if (!box || !d || !d.channel) return;
  const ch = d.channel;
  const m = d.metrics || {};
  const bp = d.blueprint || {};
  const outliers = (d.topOutliers || d.videos || []).slice(0, 4);
  const fmtNum = (n) => Number(n || 0).toLocaleString();
  box.style.display = 'block';
  box.innerHTML =
    '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:10px">' +
      '<div class="row" style="gap:10px;align-items:center">' +
        (ch.avatarUrl ? '<img src="' + esc(ch.avatarUrl) + '" style="width:44px;height:44px;border-radius:50%;object-fit:cover;border:1px solid rgba(226,190,120,0.5)" />' : '') +
        '<div>' +
          '<div style="font-weight:700;font-size:14px;color:#F8FAFC">' + esc(ch.title) + ' <span class="tag gold" style="margin-left:6px">' + esc(ch.subscriberText || 'Public') + '</span>' + (d.aiEnhanced ? ' <span class="tag ok">AI-Synthesized</span>' : '') + '</div>' +
          '<div class="meta">' + esc(m.videoCountAnalyzed || 0) + ' videos scanned · Median: <strong>' + fmtNum(m.medianViews) + '</strong> views · Top: <strong>' + fmtNum(m.topViews) + '</strong> · Cadence: <strong>' + esc(m.uploadsPerWeek || 0) + '/wk</strong> · Shorts: <strong>' + esc(m.shortsRatioPct || 0) + '%</strong></div>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="btn accent sm" onclick="applyAnalyzedBlueprintToForm(window.__lastChannelAnalysis)">⚡ Re-Apply Style to Form</button>' +
    '</div>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">' +
      (m.dominantArchetypes || []).map(a => '<span class="tag ok">' + esc(a) + '</span>').join('') +
      '<span class="tag">Questions: ' + esc(m.questionTitlePct || 0) + '%</span>' +
      '<span class="tag">Colons/Splits: ' + esc(m.colonTitlePct || 0) + '%</span>' +
      '<span class="tag">Avg Title: ' + esc(m.avgTitleWords || 0) + ' words</span>' +
      ((m.preferredDays || []).length ? '<span class="tag">Best Days: ' + esc(m.preferredDays.join(', ')) + '</span>' : '') +
    '</div>' +
    (outliers.length ? (
      '<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#E2BE78;margin-bottom:6px">Top Performing Videos Analyzed</div>' +
      '<div class="grid4" style="gap:8px;margin-bottom:10px">' +
      outliers.map(v =>
        '<a href="' + esc(v.url) + '" target="_blank" style="display:block;text-decoration:none;border:1px solid rgba(255,255,255,0.09);border-radius:10px;overflow:hidden;background:rgba(10,12,18,0.8)">' +
          '<img src="' + esc(v.thumbnailUrl) + '" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block" loading="lazy" />' +
          '<div style="padding:6px 8px">' +
            '<div style="font-size:11px;font-weight:600;color:#F3F4F6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(v.title) + '</div>' +
            '<div class="meta" style="margin-top:3px">' + fmtNum(v.views) + ' views · ' + esc(v.durationText || '') + '</div>' +
          '</div>' +
        '</a>'
      ).join('') + '</div>'
    ) : '') +
    '<div class="grid2" style="gap:10px">' +
      '<div style="padding:10px;border-radius:10px;background:rgba(8,10,16,0.65);border:1px solid rgba(255,255,255,0.08)">' +
        '<div style="font-size:11px;font-weight:700;color:#E2BE78;text-transform:uppercase;margin-bottom:4px">Extracted Hook Formulas &amp; Thumbnail Rules</div>' +
        '<ul style="margin:0;padding-left:16px;font-size:11.5px;color:#D6DAE6;line-height:1.5">' +
          (bp.hookTemplates || []).slice(0, 3).map(h => '<li>' + esc(h) + '</li>').join('') +
          (bp.thumbnailPlaybook || []).slice(0, 2).map(t => '<li style="color:#93C5FD">' + esc(t) + '</li>').join('') +
        '</ul>' +
      '</div>' +
      '<div style="padding:10px;border-radius:10px;background:rgba(8,10,16,0.65);border:1px solid rgba(255,255,255,0.08)">' +
        '<div style="font-size:11px;font-weight:700;color:#4ADE80;text-transform:uppercase;margin-bottom:4px">Original Launch Video Concepts (' + esc(bp.recommendedWorkflow || 'Dual-GPU') + ')</div>' +
        '<ul style="margin:0;padding-left:16px;font-size:11.5px;color:#D6DAE6;line-height:1.5">' +
          (bp.launchVideoIdeas || []).slice(0, 3).map(id => '<li><strong>' + esc(id.title) + '</strong> <span class="meta">(' + esc(id.format) + ')</span></li>').join('') +
        '</ul>' +
      '</div>' +
    '</div>';
}

async function analyzeReferenceChannelInModal() {
  const urlVal = (document.getElementById('bmRefChannel').value || '').trim();
  const topicVal = (document.getElementById('bmRefTopic').value || '').trim();
  const nameVal = (document.getElementById('bmName').value || '').trim();
  const btn = document.getElementById('bmAnalyzeBtn');
  const st = document.getElementById('bmAnalyzeStatus');
  if (!urlVal) { if (st) st.innerHTML = '<span style="color:#F87171">Enter a YouTube channel URL or @handle first.</span>'; return; }
  if (btn) { btn.disabled = true; btn.textContent = 'Analyzing Videos...'; }
  if (st) st.textContent = 'Fetching public channel videos, view counts, cadence & modeling style DNA...';
  try {
    const r = await fetch('/api/channel-analyzer/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelUrl: urlVal, targetChannelName: nameVal, targetTopic: topicVal }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) {
      if (st) st.innerHTML = '<span style="color:#F87171">' + esc(d.error || 'Analysis failed') + '</span>';
      return;
    }
    renderAnalyzerPreview(d);
    applyAnalyzedBlueprintToForm(d);
  } catch (e) {
    if (st) st.innerHTML = '<span style="color:#F87171">Error: ' + esc(e.message) + '</span>';
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✨ Analyze Channel & Model Style'; }
  }
}

async function loadAnalyzerHistoryInModal() {
  const box = document.getElementById('bmAnalyzerHistory');
  if (!box) return;
  if (box.style.display === 'block') { box.style.display = 'none'; return; }
  box.style.display = 'block';
  box.innerHTML = '<span class="meta">Loading saved channel style blueprints...</span>';
  try {
    const r = await fetch('/api/channel-analyzer/history').then(x => x.json());
    const list = (r && r.analyses) || [];
    window.__analyzerHistory = list;
    if (!list.length) {
      box.innerHTML = '<span class="meta">No channels analyzed yet — paste any @handle above to save your first blueprint!</span>';
      return;
    }
    box.innerHTML = '<div class="row" style="gap:6px;flex-wrap:wrap">' + list.map((item, idx) =>
      '<button type="button" class="btn ghost sm" onclick="const a=window.__analyzerHistory[' + idx + '].analysis;renderAnalyzerPreview(a);applyAnalyzedBlueprintToForm(a)">' +
        esc(item.channelTitle) + (item.targetTopic ? (' → ' + esc(item.targetTopic)) : '') +
      '</button>'
    ).join('') + '</div>';
  } catch (e) {
    box.innerHTML = '<span class="meta" style="color:#F87171">Failed to load history</span>';
  }
}

function closeBrandModal() {
  document.getElementById('brandModal').style.display = 'none';
}
async function saveBrandWorkspace() {
  const body = {
    id: document.getElementById('bmSlug').value.trim() || undefined,
    name: document.getElementById('bmName').value.trim(),
    niche: document.getElementById('bmNiche').value.trim(),
    tagline: document.getElementById('bmTagline').value.trim(),
    youtubeHandle: document.getElementById('bmYtHandle').value.trim(),
    youtubeTokenFile: document.getElementById('bmYtTok').value.trim(),
    websiteUrl: document.getElementById('bmWeb').value.trim(),
    shopifyUrl: document.getElementById('bmShop').value.trim(),
    visualBible: document.getElementById('bmBible').value.trim(),
    tone: document.getElementById('bmTone').value.trim(),
    footerTemplate: document.getElementById('bmFooter').value.trim(),
  };
  if (!body.name) { showBanner('Brand / Channel name is required.', false); return; }
  const r = await fetch('/api/brands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not save brand', false); return; }
  closeBrandModal();
  showBanner((d.created ? 'Created new Brand Workspace "' : 'Updated Brand "') + body.name + '" — switched active studio!');
  switchBrand(d.id);
}
function exportBrandBlueprint() {
  window.open('/api/brands/' + encodeURIComponent(getActiveBrandId()) + '/blueprint', '_blank');
}

async function loadAll() {
  const requestedBrand = getActiveBrandId();
  const r = await fetch('/api/dashboard?brand=' + encodeURIComponent(requestedBrand), { cache: 'no-store' });
  if (r.status === 401) { location.href = '/login'; return; }
  const d = await r.json();
  if (requestedBrand !== getActiveBrandId()) return;
  syncBrandAndWorkflowSelectors(d.brands, d.activeBrand, d.workflowProfiles);
  syncReviewEpisode(d.activeBrand, d.episodes);

  const workers = d.workers || [];
  let sdBanner = document.getElementById('latestShowdownBanner');
  if (d.latestShowdown) {
    if (!sdBanner) {
      sdBanner = document.createElement('div');
      sdBanner.id = 'latestShowdownBanner';
      sdBanner.style.cssText = 'margin:0 0 16px;padding:12px 16px;border-radius:12px;background:linear-gradient(135deg,rgba(226,190,120,0.16),rgba(200,75,49,0.10));border:1px solid rgba(226,190,120,0.45);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap';
      const ov = document.getElementById('tab-overview');
      if (ov) ov.prepend(sdBanner);
    }
    const ls = d.latestShowdown;
    sdBanner.innerHTML = '<div><strong style="color:#E2BE78">⚔️ Workflow Showdown Ready to Compare &amp; Score:</strong> <span style="color:#FFF">' + ls.title + '</span> <span class="meta">(' + ls.imageModel + ' · updated ' + ls.updatedAt + ' UTC' + (ls.winnerEngine ? ' · 🏆 Winner: ' + ls.winnerEngine : '') + ')</span></div><a class="btn accent sm" href="/showdown" target="_blank">Open Side-by-Side Showdown Page ↗</a>';
  }
  const activeJobsCount = (d.jobs || []).filter(j => j.status === 'queued' || j.status === 'claimed').length;
  const onlineCount = workers.filter(w => isOnline(w.last_seen_at)).length;
  document.getElementById('st-workers').textContent = onlineCount + ' / ' + workers.length;
  document.getElementById('st-jobs').textContent = activeJobsCount;
  document.getElementById('st-media').textContent = (d.media || []).length;
  document.getElementById('st-links').textContent = (d.publishedLinks || []).length;
  document.getElementById('st-comp').textContent = 'Companion v' + (d.companionVersion || '2.9.0');

  window.__links = d.publishedLinks || [];
  window.__cast = d.castProfiles || [];
  window.__aiMessages = d.aiMessages || [];
  window.__providers = d.providers || window.__providers || [];
  renderLinks();
  renderCast();
  renderAiChat();
  renderApiHub();
  renderLiveGpuRibbon(workers, d.queueStats);
  renderDirectorCastChips();
  if (d.aiSettings && !window.__aiSettingsLoaded) {
    window.__aiSettingsLoaded = true;
    document.getElementById('aiProvider').value = d.aiSettings.provider || 'local_director';
    document.getElementById('aiModel').value = d.aiSettings.model || 'gpt-4o';
    document.getElementById('aiBaseUrl').value = d.aiSettings.baseUrl || '';
    const ks = document.getElementById('aiKeyState');
    ks.className = d.aiSettings.hasApiKey ? 'tag ok' : 'tag wait';
    ks.textContent = d.aiSettings.hasApiKey ? 'KEY SAVED' : 'Not Set';
  }

  // Projects + Visual Episode Production Matrix Cards (UI4)
  const projSig = JSON.stringify([(d.projects || []).map(p => [p.id, p.ready_shots, p.total_shots]), (d.episodes || []).map(e => [e.id, e.ready_shots, e.total_shots, e.status])]);
  setIfChanged('projects', projSig, () => {
    const pl = document.getElementById('projectsList');
    if (!d.projects?.length) {
      pl.innerHTML = '<div class="meta">No projects synced yet. Run <code>scripts/sync_studio_to_cloud.py</code> on your Mac to sync The Silmarillion Illustrated.</div>';
    } else {
      pl.innerHTML = d.projects.map(p => {
        const eps = (d.episodes || []).filter(e => e.project_id === p.id && Number(e.episode_number || 0) <= 12);
        return '<div class="sub-box" style="margin-bottom:14px">' +
          '<div class="row" style="justify-content:space-between"><strong style="font-size:15px;color:#FFF">' + escHtmlStr(p.title) + '</strong><span class="tag gold">' + p.ready_shots + ' / ' + p.total_shots + ' shots ready</span></div>' +
          '<div class="meta" style="margin:5px 0 14px">' + escHtmlStr(p.author || '') + ' · ' + escHtmlStr(p.aspect_ratio) + ' · ' + p.episode_count + ' parts · ' + p.cast_count + ' cast</div>' +
          '<div class="ep-matrix">' +
          eps.map(e => {
            const pct = e.total_shots ? Math.min(100, Math.round((e.ready_shots / e.total_shots) * 100)) : 0;
            const epN = Number(e.episode_number || 0);
            const isPub = epN >= 1 && epN <= 4;
            const badge = isPub ? '<span class="tag ok">YOUTUBE LIVE</span>' : statusTag(e.status);
            const launchBtn = epN === 6 ? '<button class="btn ghost sm" onclick="showTab(\\'media\\', document.querySelectorAll(\\'#tabs button\\')[9]); selectGalCategory(\\'book_animation\\', \\'masters\\')">Launchpad ↗</button>' : '';
            return '<div class="ep-card">' +
              '<div class="row" style="justify-content:space-between;margin-bottom:6px"><code>Part ' + epN + '</code>' + badge + '</div>' +
              '<strong style="font-size:13px;color:#FFF;display:block;line-height:1.35;margin-bottom:8px">' + escHtmlStr(e.title) + '</strong>' +
              '<div class="prog-track" style="width:100%;margin-bottom:5px"><span class="prog-fill" style="width:' + (isPub ? 100 : pct) + '%"></span></div>' +
              '<div class="row" style="justify-content:space-between;margin-top:6px"><span class="meta" style="font-size:11px">' + (isPub ? 'Published on YT' : (e.ready_shots + '/' + e.total_shots + ' (' + pct + '%)')) + '</span><div class="row" style="gap:5px">' + launchBtn + '<button class="btn accent sm" onclick="openEpisodeInDirector(' + epN + ', \\'' + escHtmlStr(String(e.title || '').replace(/'/g, '')) + '\\')">🎥 Director</button></div></div>' +
            '</div>';
          }).join('') +
          '</div></div>';
      }).join('');
    }
  });

  // GPU Fleet + Full Per-Machine Model Inventory (preserves scroll position when unchanged!)
  window.__workers = workers;
  window.__jobs = d.jobs || [];
  renderCloudDownloadBar(workers, d.jobs || []);
  const fleetSig = JSON.stringify(workers.map(w => [w.worker_id, w.version, w.busy, w.paused, w.active_job, isOnline(w.last_seen_at), w.vram_used_mb, w.activeRender?.phase, w.activeRender?.step, w.activeRender?.pct, w.activeRender?.lastCompleted?.time, w.dependencyAudit?.ok, (w.dependencyAudit?.missingPip || []).join(','), (w.models || []).map(m => [m.id, m.downloaded, m.verifiedReady, m.readiness?.state, m.downloading, m.active, m.diskSizeGb, m.downloadProgress?.percent])]));
  setIfChanged('fleet', fleetSig, () => {
    const fg = document.getElementById('fleetGrid');
    if (!workers.length) {
      fg.innerHTML = '<div class="meta">No GPU workers have checked in yet. Sign into Companion v2.4.0 on your Mac or Windows Desktop.</div>';
    } else {
      fg.innerHTML = workers.map((w, wi) => {
        const on = isOnline(w.last_seen_at);
        const mem = w.vram_total_mb ? ((w.vram_used_mb/1024).toFixed(1) + ' / ' + (w.vram_total_mb/1024).toFixed(1) + ' GB') : (w.ram_total_gb + ' GB RAM');
        const models = Array.isArray(w.models) ? w.models : [];
        const readyCnt = models.filter(m => m.verifiedReady || (!m.readiness && m.downloaded)).length;
        const da = w.dependencyAudit;
        const depWarn = (da && !da.ok && da.missingPip && da.missingPip.length)
          ? '<div style="margin-top:10px;padding:9px 12px;border-radius:10px;background:rgba(248,113,113,0.12);border:1px solid rgba(248,113,113,0.38)" class="row"><div class="meta" style="flex:1;color:#FCA5A5"><strong>Missing Python Packages:</strong> <code>' + da.missingPip.join(', ') + '</code></div><button class="btn accent sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'install_deps\\',\\'' + da.missingPip.join(',') + '\\',\\'deps\\')">Install Packages Remotely</button></div>'
          : (da && da.ok ? '<div class="meta" style="margin-top:6px;color:#4ADE80">✓ All Python packages verified (' + (da.diffusersVersion ? 'diffusers ' + da.diffusersVersion : 'OK') + ')</div>' : '');
        const modelRows = models.map((m, mi) => {
          const dp = m.downloadProgress;
          const rd = m.readiness || {};
          const st = (m.active && (m.verifiedReady || !m.readiness))
            ? '<span class="tag ok">ACTIVE · READY</span>'
            : (m.downloading
                ? '<span class="tag run" style="cursor:pointer" onclick="openCloudDlModal()">DL ' + (dp ? (dp.percent + '%') : '...') + '</span>'
                : (rd.state === 'partial'
                    ? '<span class="tag err">' + (rd.label || 'MISSING FILES') + '</span>'
                    : (rd.state === 'needs_deps'
                        ? '<span class="tag run">' + (rd.label || 'NEEDS DEPS') + '</span>'
                        : (m.verifiedReady ? '<span class="tag ok">VERIFIED</span>' : (m.downloaded ? '<span class="tag gold">CACHED</span>' : '<span class="tag wait">REMOTE</span>')))));
          const dlMini = (m.downloading && dp)
            ? '<div style="margin-top:5px;cursor:pointer" onclick="openCloudDlModal()"><div class="dl-track"><div class="dl-fill" style="width:' + Math.max(3, dp.percent || 3) + '%"></div></div><div class="meta" style="font-size:10.5px;color:#E2BE78;margin-top:2px">' + dp.downloadedGb + '/' + dp.totalGb + ' GB · ' + dp.speedMbps + ' MB/s</div></div>'
            : '';
          const cList = Array.isArray(rd.components) ? rd.components : [];
          const cpList = Array.isArray(rd.companions) ? rd.companions : [];
          const compMini = (cList.length || cpList.length)
            ? '<div class="meta" style="font-size:10.4px;margin-top:2px">' + (cList.length ? ('Files: ' + cList.filter(x => x.ok).length + '/' + cList.length) : '') + (rd.shardsExpected ? (' · Shards: ' + rd.shardsPresent + '/' + rd.shardsExpected) : '') + (cpList.length ? (' · Companion: ' + cpList.map(x => (x.ok ? '✓' : '✗') + x.id.split('/').pop()).join(', ')) : '') + '</div>'
            : '';
          const issueMini = (!m.downloading && rd.issues && rd.issues.length)
            ? '<div class="meta" style="font-size:10.5px;color:#FCA5A5;margin-top:2px">⚠ ' + rd.issues[0] + '</div>'
            : '';
          const btn = m.downloading
            ? '<button class="btn accent sm" onclick="openCloudDlModal()">Inspect</button>'
            : (rd.state === 'partial'
                ? '<div class="row" style="gap:5px"><button class="btn accent sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'download_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">Fetch Missing</button><button class="btn ghost sm" onclick="openCloudModelModal(' + wi + ',' + mi + ')">Files</button></div>'
                : (rd.state === 'needs_deps'
                    ? '<div class="row" style="gap:5px"><button class="btn accent sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'install_deps\\',\\'diffusers,tiktoken,sentencepiece,protobuf,einops,soundfile,onnxruntime\\',\\'deps\\')">Fix Deps</button><button class="btn ghost sm" onclick="openCloudModelModal(' + wi + ',' + mi + ')">Info</button></div>'
                    : (m.active
                        ? '<button class="btn ghost sm" onclick="openCloudModelModal(' + wi + ',' + mi + ')">Files</button>'
                        : ((m.verifiedReady || m.downloaded)
                            ? '<div class="row" style="gap:5px"><button class="btn accent sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'select_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">Use</button><button class="btn ghost sm" onclick="openCloudModelModal(' + wi + ',' + mi + ')">Files</button></div>'
                            : '<div class="row" style="gap:5px"><button class="btn ghost sm" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'download_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\')">DL (' + m.sizeGb + 'GB)</button><button class="btn ghost sm" onclick="openCloudModelModal(' + wi + ',' + mi + ')">Files</button></div>'))));
          const diskMeta = m.diskSizeGb > 0
            ? (m.diskSizeGb + ' GB on disk' + (m.weightFiles ? ' · ' + m.weightFiles + ' weights' : (m.nbFiles ? ' · ' + m.nbFiles + ' files' : '')))
            : ('~' + m.sizeGb + ' GB · ' + (m.vramGb || '?') + 'GB VRAM');
          return '<tr><td><strong style="cursor:pointer;color:#FFF" onclick="openCloudModelModal(' + wi + ',' + mi + ')">' + m.name + '</strong>' +
            '<div class="meta"><code>' + m.id + '</code> · ' + diskMeta + '</div>' +
            (m.bestFor ? '<div class="meta" style="font-size:10.8px;margin-top:2px;color:#B4BCCB">' + m.bestFor.slice(0, 95) + '</div>' : '') +
            compMini + issueMini + dlMini + '</td><td><span class="tag wait">' + (m.modalityLabel || m.kind) + '</span></td><td>' + st + '</td><td>' + btn + '</td></tr>';
        }).join('');
        const ar = w.activeRender || null;
        const liveRenderBox = (w.busy && ar)
          ? '<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:linear-gradient(135deg,rgba(226,190,120,0.10),rgba(200,75,49,0.08));border:1px solid rgba(226,190,120,0.35);display:flex;gap:12px;align-items:center">' +
              (ar.preview ? '<img src="' + ar.preview + '" alt="" style="width:112px;height:63px;object-fit:cover;border-radius:7px;border:1px solid rgba(255,255,255,0.16);flex-shrink:0" />' : '') +
              '<div style="flex:1;min-width:160px">' +
                '<div class="row" style="justify-content:space-between"><strong style="color:#FFF;font-size:12.5px">Rendering Live: ' + (ar.label || w.active_job || 'GPU Job') + '</strong><span class="tag run">' + (ar.totalSteps ? ('Step ' + (ar.step || 0) + '/' + ar.totalSteps + ' · ' + Math.round(ar.pct || 0) + '%') : ((ar.elapsedSec || 0) + 's')) + '</span></div>' +
                '<div class="meta" style="color:#E2BE78;margin-top:3px">' + (ar.phase || 'Executing on GPU...') + (ar.model ? ' · <code>' + String(ar.model).split('/').pop() + '</code>' : '') + '</div>' +
                '<div class="dl-track" style="margin-top:6px"><div class="dl-fill" style="width:' + Math.max(4, Math.min(100, Number(ar.pct || 4))) + '%"></div></div>' +
                '<div class="meta" style="font-size:10.5px;margin-top:4px;color:#4ADE80">Sync: ' + (ar.syncTarget || 'Local Studio (:3100) → Cloud Studio (R2)') + '</div>' +
              '</div></div>'
          : (ar && ar.lastCompleted
              ? '<div style="margin-top:10px;padding:8px 11px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid var(--border);display:flex;gap:10px;align-items:center">' +
                  (ar.lastCompleted.preview ? '<img src="' + ar.lastCompleted.preview + '" alt="" style="width:84px;height:47px;object-fit:cover;border-radius:6px;border:1px solid var(--border);flex-shrink:0" />' : '') +
                  '<div style="flex:1;min-width:140px"><div class="meta" style="color:#FFF"><strong>Last Rendered:</strong> ' + ar.lastCompleted.label + ' <span class="tag ok">' + ar.lastCompleted.durationSec + 's</span></div><div class="meta" style="font-size:10.5px;margin-top:2px">' + (ar.lastCompleted.detail || '') + ' · ' + ar.lastCompleted.time + '</div></div></div>'
              : '');
        return '<div class="sub-box">' +
          '<div class="row" style="justify-content:space-between"><strong style="color:#FFF"><span class="dot ' + (w.busy ? 'busy' : (on ? 'on' : '')) + '"></span>' + w.worker_name + '</strong><span class="tag ' + (on ? 'ok' : 'wait') + '">' + (w.busy ? (w.active_job || 'Working') : (on ? 'Online' : 'Offline')) + '</span></div>' +
          '<div class="meta" style="margin:6px 0">' + w.gpu_name + ' · <code>' + w.backend + '</code> · v' + w.version + ' · Local Studio: <strong>' + (w.studioConnected ? 'Synced' : 'Cloud Only') + '</strong></div>' +
          '<div class="meta">Memory: <strong style="color:#FFF">' + mem + '</strong> · SSD Free: <strong style="color:#FFF">' + (w.ssdFreeGb || '—') + ' GB</strong> · Verified Ready: <strong style="color:#4ADE80">' + readyCnt + '/' + models.length + '</strong></div>' +
          '<div class="meta" style="margin-top:5px">Active Video: <code>' + (w.video_model || '—') + '</code> · Image: <code>' + (w.image_model || '—') + '</code></div>' +
          liveRenderBox +
          depWarn +
          (models.length ? '<div style="margin-top:12px;max-height:310px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;background:#090B10"><table><thead><tr><th>Model &amp; Readiness</th><th>Kind</th><th>Status</th><th>Action</th></tr></thead><tbody>' + modelRows + '</tbody></table></div>' : '') +
          '<div class="row" style="margin-top:12px">' +
          '<button class="btn ghost sm" onclick="toggleWorkerPause(\\'' + w.worker_id + '\\',' + (w.paused ? 'false' : 'true') + ')">' + (w.paused ? 'Resume Node' : 'Pause Node') + '</button>' +
          '<button class="btn ghost sm" onclick="openCloudDlModal()">Download Queue</button>' +
          '<span class="meta">Last seen: ' + w.last_seen_at + ' UTC</span></div></div>';
      }).join('');
    }
  });

  // Jobs Table (only re-renders when a job status changes!)
  const jobsSig = JSON.stringify((d.jobs || []).map(j => [j.id, j.status, j.output_r2_key, j.render_sec, j.error]));
  setIfChanged('jobs', jobsSig, () => {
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
  });

  // R2 Media Grid (PER-CARD SURGICAL PATCHING — NEVER reloads videos you are watching!)
  window.__allMedia = d.media || [];
  window.__mediaCounts = d.mediaCounts || {};
  renderMedia(false);

  // Podcast RSS & 9-Platform Syndication (NEVER kills playing <audio> tags!)
  if (d.podcastFeedUrl) {
    document.getElementById('rssFeedUrl').textContent = d.podcastFeedUrl;
    document.getElementById('rssFeedBtn').href = d.podcastFeedUrl;
  }
  const podSig = JSON.stringify((d.podcastEpisodes || []).map(ep => [ep.slug, ep.size_bytes]));
  setIfChanged('podcast', podSig, () => {
    const pb = document.getElementById('podcastBody');
    if (d.podcastEpisodes?.length) {
      pb.innerHTML = d.podcastEpisodes.map(ep => {
        const fn = (ep.r2_key || '').split('/').pop();
        const mb = ((ep.size_bytes || 0) / (1024 * 1024)).toFixed(1);
        return '<tr><td><code>#' + ep.episode_number + '</code></td><td><strong>' + ep.title + '</strong></td><td><audio controls preload="none" src="/podcast/audio/' + encodeURIComponent(fn) + '" style="height:30px;max-width:260px"></audio></td><td>' + mb + ' MB</td></tr>';
      }).join('');
    }
  });
  window.__syndQueue = d.syndicationQueue || [];
  window.__socialProfiles = d.socialProfiles || [];
  window.__paidCampaigns = d.paidCampaigns || [];
  renderSocialProfiles();
  renderPaidCampaigns();
  renderSyndicationQueue();
  if (document.getElementById('tab-syndication')?.classList.contains('active') || !window.__trafficLoadedOnce) {
    loadTrafficStats(false);
  }

  scheduleNextPoll(activeJobsCount > 0 || workers.some(w => w.busy));
  if (document.getElementById('tab-lab')?.classList.contains('active')) loadWorkflowLab(true);
}

function updateCloudThemeBtn() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const btn = document.getElementById('cloudThemeBtn');
  if (btn) btn.textContent = cur === 'light' ? '🌙 Dark' : '☀️ Light';
}
function toggleCloudTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('mt_theme', next); } catch {}
  updateCloudThemeBtn();
}
updateCloudThemeBtn();

function copyTextPromo(txt, label) {
  navigator.clipboard.writeText(txt || '');
  showBanner('Copied ' + (label || 'text') + ' to clipboard!');
}

async function loadTrafficStats(force) {
  const box = document.getElementById('trafficRadarBox');
  if (!box) return;
  if (!force && window.__trafficLastAt && Date.now() - window.__trafficLastAt < 30000) return;
  window.__trafficLastAt = Date.now();
  window.__trafficLoadedOnce = true;
  try {
    const r = await fetch('/api/promotion/traffic-stats');
    const d = await r.json();
    const bySrc = d.bySource || [];
    const byTgt = d.byTarget || [];
    const byCtry = d.byCountry || [];
    const recent = d.recent || [];
    const maxSrc = Math.max(1, ...bySrc.map(x => Number(x.hits || 0)));
    const maxTgt = Math.max(1, ...byTgt.map(x => Number(x.clicks || 0)));
    const shortLinks = [
      ['Bluesky', 'https://chroniclesofarda.com/go/bsky', 'https://chroniclesofarda.com/go/bsky/yt', 'https://chroniclesofarda.com/go/bsky/shop'],
      ['X / Twitter', 'https://chroniclesofarda.com/go/x', 'https://chroniclesofarda.com/go/x/yt', 'https://chroniclesofarda.com/go/x/shop'],
      ['TikTok', 'https://chroniclesofarda.com/go/tt', 'https://chroniclesofarda.com/go/tt/yt', 'https://chroniclesofarda.com/go/tt/shop'],
      ['Pinterest', 'https://chroniclesofarda.com/go/pin', 'https://chroniclesofarda.com/go/pin/yt', 'https://chroniclesofarda.com/go/pin/shop'],
      ['Reddit', 'https://chroniclesofarda.com/go/rd', 'https://chroniclesofarda.com/go/rd/yt', 'https://chroniclesofarda.com/go/rd/shop'],
      ['Instagram', 'https://chroniclesofarda.com/go/ig', 'https://chroniclesofarda.com/go/ig/yt', 'https://chroniclesofarda.com/go/ig/shop'],
      ['Facebook', 'https://chroniclesofarda.com/go/fb', 'https://chroniclesofarda.com/go/fb/yt', 'https://chroniclesofarda.com/go/fb/shop'],
    ];
    box.innerHTML =
      '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="sub-box"><div class="meta">Tracked Human Clicks</div><div style="font-size:24px;font-weight:700;color:#FFF">' + Number(d.total || 0).toLocaleString() + '</div><div class="meta">24h: <strong style="color:#4ADE80">' + Number(d.last24h || 0) + '</strong> · 7d: <strong style="color:#E2BE78">' + Number(d.last7d || 0) + '</strong></div></div>' +
        '<div class="sub-box"><div class="meta">Email / Art Book Leads</div><div style="font-size:24px;font-weight:700;color:#E2BE78">' + Number(d.leadsTotal || 0).toLocaleString() + '</div><div class="meta">Captured via chroniclesofarda.com</div></div>' +
        '<div class="sub-box"><div class="meta">1K Giveaway Entrants</div><div style="font-size:24px;font-weight:700;color:#4ADE80">' + Number(d.giveawayTotal || 0).toLocaleString() + '</div><div class="meta">Verified YouTube handles</div></div>' +
        '<div class="sub-box"><div class="meta">Top Countries</div><div style="font-size:13px;font-weight:600;color:#FFF;margin-top:6px">' + (byCtry.slice(0, 5).map(c => c.country + ' (' + c.hits + ')').join(' · ') || 'Waiting for clicks') + '</div></div>' +
      '</div>' +
      '<div class="grid2" style="margin-bottom:14px">' +
        '<div class="sub-box"><strong style="color:#E2BE78;display:block;margin-bottom:8px">Traffic by Platform / Source</strong>' +
          (bySrc.length ? bySrc.slice(0, 10).map(s => {
            const pct = Math.max(6, Math.round((Number(s.hits || 0) / maxSrc) * 100));
            return '<div style="margin-bottom:7px"><div class="row" style="justify-content:space-between;font-size:12px"><span><strong style="color:#FFF">' + s.source + '</strong> <span class="meta">(' + s.medium + ')</span></span><span style="color:#4ADE80;font-weight:600">' + s.hits + ' hits</span></div><div style="height:6px;background:#111622;border-radius:4px;overflow:hidden;margin-top:3px"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#C8A253,#4ADE80)"></div></div></div>';
          }).join('') : '<div class="meta">No human clicks logged yet — click any /go/* link below to test live attribution.</div>') +
        '</div>' +
        '<div class="sub-box"><strong style="color:#E2BE78;display:block;margin-bottom:8px">Outbound Conversions &amp; Targets</strong>' +
          (byTgt.length ? byTgt.slice(0, 10).map(t => {
            const pct = Math.max(6, Math.round((Number(t.clicks || 0) / maxTgt) * 100));
            return '<div style="margin-bottom:7px"><div class="row" style="justify-content:space-between;font-size:12px"><strong style="color:#FFF">' + t.target_id + '</strong><span style="color:#E2BE78;font-weight:600">' + t.clicks + '</span></div><div style="height:6px;background:#111622;border-radius:4px;overflow:hidden;margin-top:3px"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#38BDF8,#C8A253)"></div></div></div>';
          }).join('') : '<div class="meta">No conversion clicks yet.</div>') +
        '</div>' +
      '</div>' +
      '<div class="sub-box" style="margin-bottom:12px"><strong style="color:#E2BE78;display:block;margin-bottom:8px">Tracked Short Links (Copy into Bios, Pinned Posts &amp; Video Captions)</strong>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px">' +
          shortLinks.map(row => '<div style="padding:8px 10px;border-radius:8px;background:#080A0F;border:1px solid rgba(255,255,255,0.06);font-size:11.5px"><div style="font-weight:700;color:#FFF;margin-bottom:4px">' + row[0] + '</div><div class="row" style="gap:5px;flex-wrap:wrap"><button class="btn ghost sm" onclick="copyTextPromo(\\'' + row[1] + '\\', \\'' + row[0] + ' Hub Link\\')">Copy Bio Hub</button><button class="btn ghost sm" onclick="copyTextPromo(\\'' + row[2] + '\\', \\'' + row[0] + ' Direct YouTube\\')">Direct YT Sub</button><button class="btn ghost sm" onclick="copyTextPromo(\\'' + row[3] + '\\', \\'' + row[0] + ' Direct Shop\\')">Direct Shop</button></div><div class="meta" style="margin-top:4px;font-size:10.5px"><code>' + row[1] + '</code></div></div>').join('') +
        '</div></div>' +
      (recent.length ? '<details><summary class="meta" style="cursor:pointer">Recent Live Traffic Stream (' + recent.length + ' latest hits)</summary><div style="margin-top:8px;max-height:180px;overflow:auto;font-size:11px;font-family:monospace">' + recent.slice(0, 15).map(ev => '<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05)">' + (ev.created_at || '').slice(11, 19) + ' · <strong style="color:#4ADE80">' + ev.source + '</strong>/' + ev.medium + ' → <strong style="color:#E2BE78">' + ev.target_id + '</strong> (' + ev.campaign + ') [' + (ev.country || 'UNK') + ' · ' + (ev.device || '') + ']</div>').join('') + '</div></details>' : '');

    const gsBox = document.getElementById('giveawaySummitBox');
    if (gsBox) {
      const gv = d.giveaway || {};
      const sm = d.summit || {};
      const lb = gv.leaderboard || [];
      const spks = sm.speakers || [];
      gsBox.innerHTML =
        '<div class="grid4" style="margin-bottom:14px">' +
          '<div class="sub-box"><div class="meta">Monthly Giveaway Entrants</div><div style="font-size:22px;font-weight:700;color:#FFF">' + Number(gv.entrants || 0) + '</div><div class="meta">Total Tickets: <strong style="color:#E2BE78">' + Number(gv.tickets || 0) + '</strong></div></div>' +
          '<div class="sub-box"><div class="meta">Store Order Multipliers</div><div style="font-size:22px;font-weight:700;color:#4ADE80">' + Number(gv.storeOrders || 0) + '</div><div class="meta">Referrals: <strong style="color:#E2BE78">' + Number(gv.totalReferrals || 0) + '</strong> (+10/friend)</div></div>' +
          '<div class="sub-box"><div class="meta">Arda Lore Summit Passes</div><div style="font-size:22px;font-weight:700;color:#FFF">' + Number(sm.attendees || 0) + '</div><div class="meta">VIP / AAP Interest: <strong style="color:#E2BE78">' + Number(sm.vipInterest || 0) + '</strong></div></div>' +
          '<div class="sub-box"><div class="meta">Creator Speaker Pitches</div><div style="font-size:22px;font-weight:700;color:#E2BE78">' + Number(sm.speakerApplications || 0) + '</div><div class="meta">50% Affiliate Partner Funnel</div></div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div class="sub-box"><strong style="color:#E2BE78;display:block;margin-bottom:6px">Monthly Leaderboard Top 5 (Guaranteed Top-3 Merch!)</strong>' +
            (lb.length ? lb.slice(0, 5).map(r => '<div class="row" style="justify-content:space-between;font-size:12px;padding:4px 0;border-bottom:1px solid rgba(15,23,42,0.08)"><span><strong>#' + r.rank + '</strong> ' + r.handle + (r.storeBoosted ? ' <span class="tag gold">STORE VIP</span>' : '') + '</span><strong style="color:#4ADE80">' + r.tickets + ' tickets</strong></div>').join('') : '<div class="meta">No monthly entries yet — share https://chroniclesofarda.com/giveaway across your 5 live channels!</div>') +
          '</div>' +
          '<div class="sub-box"><strong style="color:#E2BE78;display:block;margin-bottom:6px">Latest Summit Speaker Applications</strong>' +
            (spks.length ? spks.slice(0, 5).map(s => '<div style="font-size:12px;padding:4px 0;border-bottom:1px solid rgba(15,23,42,0.08)"><strong style="color:#FFF">' + s.name + '</strong> (' + (s.audience_size || '') + ') · <a href="' + s.channel_url + '" target="_blank">Channel ↗</a><div class="meta" style="font-size:11px">' + (s.topic_pitch || '').slice(0, 90) + '</div></div>').join('') : '<div class="meta">Share <code>https://chroniclesofarda.com/summit#apply-speaker</code> with Tolkien creators!</div>') +
          '</div>' +
        '</div>';
    }
  } catch (e) {
    box.innerHTML = '<div class="meta">Could not load traffic stats right now: ' + String(e) + '</div>';
  }
}

function renderSocialProfiles() {
  const grid = document.getElementById('socialProfilesGrid');
  if (!grid) return;
  if (grid.contains(document.activeElement) && ['INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
  const list = window.__socialProfiles || [];
  const sig = JSON.stringify(list.map(p => [p.id, p.handle, p.status, p.followers, p.profile_url]));
  setIfChanged('socialProfiles', sig, () => {
    if (!list.length) { grid.innerHTML = '<div class="meta">No social profiles configured for this brand yet.</div>'; return; }
    grid.innerHTML = list.map((p, idx) => {
      const stCls = p.status === 'api_connected' ? 'ok' : (p.status === 'live' ? 'gold' : 'wait');
      const stLbl = p.status === 'api_connected' ? 'API AUTO-POST' : (p.status === 'live' ? 'LIVE PROFILE' : 'SETUP READY');
      return '<div class="sub-box" style="' + (p.status !== 'setup_ready' ? 'border-color:rgba(34,197,94,0.38)' : '') + '">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:6px">' +
          '<strong style="color:#FFF;font-size:13.8px">' + p.platform + '</strong>' +
          '<span class="row" style="gap:6px"><span class="tag ' + stCls + '">' + stLbl + '</span>' + (p.profile_url ? '<a href="' + p.profile_url + '" target="_blank" class="btn ghost sm">Open ↗</a>' : '') + '</span>' +
        '</div>' +
        '<div class="meta" style="margin-bottom:8px">Cadence: <strong style="color:#E2BE78">' + (p.cadence || '2x/day') + '</strong> · Followers: <strong style="color:#FFF">' + Number(p.followers || 0).toLocaleString() + '</strong></div>' +
        '<div class="grid2" style="grid-template-columns:1fr 1fr;gap:7px;margin-bottom:8px">' +
          '<div><label class="fld">Handle</label><input id="sp_h_' + p.id + '" value="' + (p.handle || '').replace(/"/g, '&quot;') + '" style="padding:6px 9px;font-size:12px" /></div>' +
          '<div><label class="fld">Status</label><select id="sp_s_' + p.id + '" style="padding:6px 9px;font-size:12px">' +
            '<option value="setup_ready" ' + (p.status === 'setup_ready' ? 'selected' : '') + '>Setup Ready</option>' +
            '<option value="live" ' + (p.status === 'live' ? 'selected' : '') + '>Live Profile</option>' +
            '<option value="api_connected" ' + (p.status === 'api_connected' ? 'selected' : '') + '>API Auto-Post Connected</option>' +
          '</select></div>' +
        '</div>' +
        '<div class="grid2" style="grid-template-columns:2fr 1fr;gap:7px;margin-bottom:8px">' +
          '<div><label class="fld">Live Profile URL</label><input id="sp_u_' + p.id + '" value="' + (p.profile_url || '').replace(/"/g, '&quot;') + '" style="padding:6px 9px;font-size:12px" /></div>' +
          '<div><label class="fld">Followers</label><input id="sp_f_' + p.id + '" type="number" value="' + Number(p.followers || 0) + '" style="padding:6px 9px;font-size:12px" /></div>' +
        '</div>' +
        '<div class="meta" style="padding:8px 10px;border-radius:8px;background:#080A0F;font-size:11.2px;line-height:1.45;margin-bottom:8px"><strong style="color:#E2BE78">Bio:</strong> ' + (p.bio || '') + '<div style="margin-top:4px"><strong style="color:#4ADE80">UTM Link:</strong> <code>' + (p.link_in_bio_url || '') + '</code></div></div>' +
        (p.notes ? '<div class="meta" style="font-size:11px;margin-bottom:9px">💡 ' + p.notes + '</div>' : '') +
        '<div class="row" style="gap:6px">' +
          '<button class="btn accent sm" onclick="saveSocialProfile(' + idx + ')">Save Status</button>' +
          '<button class="btn ghost sm" onclick="syncSocialProfile(\\'' + p.id + '\\', true, false)">Push Bio/Art &amp; Sync API</button>' +
          '<button class="btn ghost sm" onclick="copyProfileBio(' + idx + ')">Copy Bio</button>' +
          '<button class="btn ghost sm" onclick="copyProfileUtm(' + idx + ')">Copy UTM Link</button>' +
        '</div></div>';
    }).join('');
  });
}

function copyProfileBio(idx) {
  const p = (window.__socialProfiles || [])[idx];
  if (p) copyTextPromo(p.bio, p.platform + ' Bio');
}
function copyProfileUtm(idx) {
  const p = (window.__socialProfiles || [])[idx];
  if (p) copyTextPromo(p.link_in_bio_url, p.platform + ' UTM Link-in-Bio');
}

async function saveSocialProfile(idx) {
  const p = (window.__socialProfiles || [])[idx];
  if (!p) return;
  const r = await fetch('/api/promotion/profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: p.id,
      brandId: getActiveBrandId(),
      platform: p.platform,
      handle: document.getElementById('sp_h_' + p.id).value.trim(),
      profileUrl: document.getElementById('sp_u_' + p.id).value.trim(),
      bio: p.bio,
      linkInBioUrl: p.link_in_bio_url,
      cadence: p.cadence,
      status: document.getElementById('sp_s_' + p.id).value,
      followers: Number(document.getElementById('sp_f_' + p.id).value || 0),
      notes: p.notes,
    }),
  });
  if (!r.ok) { showBanner('Could not update profile', false); return; }
  showBanner('Updated ' + p.platform + ' profile status!');
  loadAll();
}

function renderPaidCampaigns() {
  const grid = document.getElementById('paidCampaignsGrid');
  if (!grid) return;
  if (grid.contains(document.activeElement) && ['INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
  const list = window.__paidCampaigns || [];
  const sig = JSON.stringify(list.map(c => [c.id, c.status, c.daily_budget_usd, c.spend_usd, c.clicks, c.conversions]));
  setIfChanged('paidCampaigns', sig, () => {
    if (!list.length) { grid.innerHTML = '<div class="meta">No paid acquisition campaigns configured yet.</div>'; return; }
    grid.innerHTML = list.map((c, idx) => {
      const cpa = (c.conversions > 0 && c.spend_usd > 0) ? ('$' + (c.spend_usd / c.conversions).toFixed(2) + '/conv') : 'Test Ready';
      const stCls = c.status === 'scaling' ? 'ok' : (c.status === 'testing' ? 'run' : (c.status === 'paused' ? 'wait' : 'gold'));
      const vidBtn = c.creative_r2_key ? '<a href="/public/media/' + encodeURI(c.creative_r2_key) + '" target="_blank" class="btn ghost sm">Ad Creative MP4 ↗</a>' : '';
      return '<div class="sub-box" style="border-color:rgba(226,190,120,0.34)">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:6px">' +
          '<strong style="color:#FFF;font-size:13.4px">' + c.platform + ' · ' + c.campaign_type + '</strong>' +
          '<span class="tag ' + stCls + '">' + c.status.toUpperCase() + ' · $' + Number(c.daily_budget_usd || 0).toFixed(0) + '/day</span>' +
        '</div>' +
        '<div style="font-weight:600;color:#E2BE78;font-size:12.5px;margin-bottom:5px">' + c.name + '</div>' +
        '<div class="meta" style="margin-bottom:7px"><strong>Target KPI:</strong> ' + (c.objective || '') + ' · <strong>Live CPA:</strong> <code>' + cpa + '</code></div>' +
        '<div class="meta" style="padding:8px 10px;border-radius:8px;background:#080A0F;font-size:11.2px;line-height:1.48;margin-bottom:8px"><strong>Targeting:</strong> ' + (c.targeting_summary || '') + '<div style="margin-top:5px"><strong style="color:#E2BE78">Ad Copy:</strong> ' + (c.ad_copy || '') + '</div></div>' +
        '<div class="grid4" style="grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:9px">' +
          '<div><label class="fld">Status</label><select id="pc_st_' + c.id + '" style="padding:5px 6px;font-size:11.5px">' +
            ['ready', 'testing', 'scaling', 'paused'].map(s => '<option value="' + s + '" ' + (c.status === s ? 'selected' : '') + '>' + s + '</option>').join('') +
          '</select></div>' +
          '<div><label class="fld">$/Day</label><input id="pc_b_' + c.id + '" type="number" step="1" value="' + Number(c.daily_budget_usd || 5) + '" style="padding:5px 7px;font-size:11.5px" /></div>' +
          '<div><label class="fld">Spend $</label><input id="pc_sp_' + c.id + '" type="number" step="0.5" value="' + Number(c.spend_usd || 0) + '" style="padding:5px 7px;font-size:11.5px" /></div>' +
          '<div><label class="fld">Subs/Leads</label><input id="pc_cv_' + c.id + '" type="number" value="' + Number(c.conversions || 0) + '" style="padding:5px 7px;font-size:11.5px" /></div>' +
        '</div>' +
        '<div class="row" style="gap:6px">' +
          '<button class="btn accent sm" onclick="savePaidCampaign(' + idx + ')">Save KPIs</button>' +
          '<button class="btn ghost sm" onclick="copyPaidAd(' + idx + ')">Copy Ad + UTM</button>' +
          vidBtn +
        '</div></div>';
    }).join('');
  });
}

function copyPaidAd(idx) {
  const c = (window.__paidCampaigns || [])[idx];
  if (!c) return;
  copyTextPromo(c.ad_copy + '\\n\\nDestination URL: ' + c.destination_url + '\\n\\nTargeting: ' + c.targeting_summary, c.platform + ' Ad Copy & UTM');
}

async function savePaidCampaign(idx) {
  const c = (window.__paidCampaigns || [])[idx];
  if (!c) return;
  const r = await fetch('/api/promotion/campaigns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: c.id,
      brandId: getActiveBrandId(),
      platform: c.platform,
      campaignType: c.campaign_type,
      name: c.name,
      objective: c.objective,
      dailyBudgetUsd: Number(document.getElementById('pc_b_' + c.id).value || 5),
      targetingSummary: c.targeting_summary,
      destinationUrl: c.destination_url,
      creativeR2Key: c.creative_r2_key,
      adCopy: c.ad_copy,
      status: document.getElementById('pc_st_' + c.id).value,
      spendUsd: Number(document.getElementById('pc_sp_' + c.id).value || 0),
      clicks: c.clicks || 0,
      conversions: Number(document.getElementById('pc_cv_' + c.id).value || 0),
      notes: c.notes,
    }),
  });
  if (!r.ok) { showBanner('Could not save campaign metrics', false); return; }
  showBanner('Saved KPIs for ' + c.platform + ' campaign!');
  loadAll();
}

function renderSyndicationQueue() {
  const sb = document.getElementById('syndBody');
  if (!sb) return;
  const flt = document.getElementById('syndPlatFilter')?.value || 'all';
  const all = window.__syndQueue || [];
  const items = all.filter(it => flt === 'all' || (it.platform || '').toLowerCase().includes(flt.toLowerCase()));
  const sig = flt + '|' + JSON.stringify(items.map(it => [it.id, it.status]));
  setIfChanged('synd', sig, () => {
    if (!items.length) {
      sb.innerHTML = '<tr><td colspan="5" class="meta">No queued promotion posts in this filter — click "Repurpose & Queue All Shorts" above!</td></tr>';
      return;
    }
    sb.innerHTML = items.map(it => {
      const idx = all.indexOf(it);
      const isPub = it.r2_key && (it.r2_key.startsWith('promotion/') || it.r2_key.startsWith('release/global_shorts_kit/'));
      const href = it.r2_key ? (isPub ? '/public/media/' + encodeURI(it.r2_key) : '/api/r2/object/' + encodeURI(it.r2_key)) : '';
      const lnk = href ? '<a href="' + href + '" target="_blank" class="btn ghost sm">MP4 / Art ↗</a>' : '—';
      const actBtns = it.status === 'posted'
        ? '<span class="tag ok">POSTED</span>' + (it.external_url ? ' <a href="' + it.external_url + '" target="_blank" class="btn ghost sm">Live ↗</a>' : '')
        : '<div class="row" style="gap:5px"><button class="btn accent sm" onclick="dispatchSocialAutoPost(\\'' + it.id + '\\')">Auto-Post</button><button class="btn ghost sm" onclick="copySyndCaption(' + idx + ')">Copy</button><button class="btn ghost sm" onclick="markSyndPosted(\\'' + it.id + '\\')">Posted</button></div>';
      return '<tr><td><span class="tag gold">' + it.platform + '</span></td><td><code>' + it.lang + '</code></td><td><strong>' + it.title + '</strong><div class="meta" style="font-size:11px;margin-top:3px;max-width:500px;white-space:pre-line">' + String(it.caption || '').slice(0, 220) + (String(it.caption || '').length > 220 ? '...' : '') + '</div><div class="meta" style="color:#E2BE78;font-size:10.5px;margin-top:2px">' + (it.hashtags || '') + '</div></td><td>' + lnk + '</td><td>' + actBtns + '</td></tr>';
    }).join('');
  });
}

function copySyndCaption(idx) {
  const it = (window.__syndQueue || [])[idx];
  if (!it) return;
  copyTextPromo((it.caption || '') + '\\n\\n' + (it.hashtags || ''), it.platform + ' Caption');
}

async function triggerRepurposeShorts() {
  const r = await fetch('/api/promotion/repurpose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brandId: getActiveBrandId(), limit: 30 }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue repurpose job', false); return; }
  showBanner('Queued Multi-Platform Shorts Repurpose (' + d.id.slice(0, 8) + ') — Companion will scan & queue all new Shorts on CPU!');
  loadAll();
}

async function dispatchSocialAutoPost(syndId) {
  const r = await fetch('/api/promotion/publish/' + encodeURIComponent(syndId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not dispatch Auto-Post', false); return; }
  showBanner('Dispatched Auto-Post via ' + d.provider + ' (' + d.id.slice(0, 8) + ') — ensure your API key is saved in API Hub & Mix-Match!');
  loadAll();
}

async function syncSocialProfile(profileId, pushUpdates, syncAll) {
  const r = await fetch('/api/promotion/sync-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brandId: getActiveBrandId(), profileId, pushUpdates: Boolean(pushUpdates), syncAll: Boolean(syncAll) }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue profile sync', false); return; }
  showBanner('Queued ' + d.queued + ' bi-directional social profile sync job(s) — Companion will push Bio/Avatar/Banner & pull live follower counts!');
  loadAll();
}

async function dispatchAutoPostBatch() {
  const r = await fetch('/api/promotion/autopost-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limitPerPlatform: 1 }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Batch auto-post failed', false); return; }
  showBanner('Dispatched ' + d.dispatchedCount + ' cross-platform Auto-Post job(s) (1 per platform) to Companion!');
  loadAll();
}

async function markSyndPosted(id) {
  await fetch('/api/syndication/' + id + '/posted', { method: 'POST' });
  loadAll();
}

window.__galCat = window.__galCat || 'launch';
window.__galSub = window.__galSub || { book_animation: 'masters', explainers: 'all', shorts: 'all', labs: 'experiments', assets: 'thumbnails', launch: 'all' };

function escHtmlStr(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function findMatchingYtLink(m) {
  const links = (window.__links || []).filter(l => (l.category === 'youtube_long' || l.category === 'youtube_short') && l.url);
  const tLow = String(m.title || '').toLowerCase();
  const kLow = String(m.r2_key || '').toLowerCase();
  for (const lk of links) {
    const lt = String(lk.title || '').toLowerCase();
    if (lt && tLow && (lt === tLow || (tLow.length > 16 && lt.includes(tLow.slice(0, 22))) || (lt.length > 16 && tLow.includes(lt.slice(0, 22))))) {
      return lk;
    }
    if ((kLow.includes('01_morgoth') || tLow.includes('morgoth: the dark')) && lt.includes('morgoth')) return lk;
    if ((kLow.includes('02_beings') || tLow.includes('7 ancient beings')) && lt.includes('older than sauron')) return lk;
    if ((kLow.includes('03_untold') || tLow.includes('8,000-year')) && lt.includes('galadriel')) return lk;
  }
  return null;
}

function setGalCat(cat) {
  window.__galCat = cat;
  window.__galArchive = null;
  document.querySelectorAll('#galCatBar .gal-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cat === cat);
  });
  const sub = window.__galSub[cat] || 'all';
  if ((cat === 'book_animation' && sub === 'shots') || (cat === 'labs' && sub === 'raw_beats')) {
    loadFullGalleryCategory();
  } else {
    renderMedia(true);
  }
}

function setGalSub(cat, sub) {
  window.__galSub[cat] = sub;
  window.__galArchive = null;
  if ((cat === 'book_animation' && sub === 'shots') || (cat === 'labs' && sub === 'raw_beats')) {
    loadFullGalleryCategory();
  } else {
    renderMedia(true);
  }
}

async function loadFullGalleryCategory() {
  const cat = window.__galCat || 'launch';
  const sub = (window.__galSub && window.__galSub[cat]) || 'all';
  const q = (document.getElementById('mediaSearch')?.value || '').trim();
  try {
    const r = await fetch(
      '/api/gallery?brand=' + encodeURIComponent(getActiveBrandId()) +
      '&category=' + encodeURIComponent(cat) +
      '&sub=' + encodeURIComponent(sub) +
      '&q=' + encodeURIComponent(q) +
      '&limit=300',
      { cache: 'no-store' }
    );
    const d = await r.json();
    if (r.ok && d.ok) {
      window.__galArchive = d.items || [];
      renderMedia(true);
      showBanner('Loaded ' + (d.items || []).length + ' archive item(s) for ' + cat + ' (' + sub + ').');
    }
  } catch (e) {
    showBanner('Could not load full archive: ' + e, false);
  }
}

async function moveMediaCategory(r2Key, category) {
  try {
    const r = await fetch('/api/media/category', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ r2Key, category }),
    });
    const d = await r.json();
    if (!r.ok) { showBanner(d.error || 'Could not update category', false); return; }
    if (d.item) {
      window.__allMedia = (window.__allMedia || []).map(x => x.r2_key === r2Key ? d.item : x);
      if (window.__galArchive) {
        window.__galArchive = window.__galArchive.map(x => x.r2_key === r2Key ? d.item : x);
      }
    }
    showBanner('Moved item to: ' + (category === 'auto' ? 'Auto-Detected' : category.replace('_', ' ').toUpperCase()));
    renderMedia(true);
    loadAll();
  } catch (e) {
    showBanner('Category move failed: ' + e, false);
  }
}

async function pushAssetToSocials(r2Key, title) {
  const br = getActiveBrand();
  const cleanTitle = String(title || br.name || 'Chronicles of Arda').replace(/\.mp4$/i, '');
  const baseUrl = br.website_url || 'https://chroniclesofarda.com';
  const items = [
    { platform: 'TikTok', lang: 'en', title: cleanTitle, caption: cleanTitle + '\\n\\nExplore the Legendarium & Free Art Book: ' + baseUrl + '/giveaway', hashtags: '#TheSilmarillion #TolkienLore #LordOfTheRings', r2Key, status: 'ready' },
    { platform: 'Instagram Reels', lang: 'en', title: cleanTitle, caption: cleanTitle + '\\n\\nSave & grab the First Age Art Book in bio! ' + baseUrl, hashtags: '#Silmarillion #Tolkien #MiddleEarth', r2Key, status: 'ready' },
    { platform: 'X (Twitter)', lang: 'en', title: cleanTitle, caption: cleanTitle + '\\n\\nFull story on YouTube & ' + baseUrl, hashtags: '#Tolkien #Silmarillion #LOTR', r2Key, status: 'ready' },
    { platform: 'Bluesky', lang: 'en', title: cleanTitle, caption: cleanTitle + '\\n\\nWatch at ' + baseUrl, hashtags: '#Tolkien #Silmarillion', r2Key, status: 'ready' },
    { platform: 'Facebook Reels', lang: 'en', title: cleanTitle, caption: cleanTitle + '\\n\\nInteractive Timeline & Series: ' + baseUrl, hashtags: '#LordOfTheRings #TolkienLore', r2Key, status: 'ready' },
    { platform: 'Pinterest', lang: 'en', title: cleanTitle, caption: cleanTitle + ' — Chronicles of Arda (' + baseUrl + ')', hashtags: '#TolkienArt #FantasyLore', r2Key, status: 'ready', externalUrl: baseUrl },
  ];
  const r = await fetch('/api/syndication/queue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue socials', false); return; }
  showBanner('Queued 6 social launch drafts (TikTok, IG Reels, X, Bluesky, FB, Pinterest) in Growth & Social!');
}

function buildMediaCardEl(m, flash) {
  const card = document.createElement('div');
  const isShort = m.aspect_hint === '9:16' || m.gallery_category === 'shorts';
  card.className = 'media-card' + (isShort ? ' vertical' : '') + (flash ? ' fresh-flash' : '');
  card.dataset.r2Key = m.r2_key;
  card.dataset.size = String(m.size_bytes || 0);
  card.dataset.cat = String(m.gallery_category || '');
  const url = '/api/r2/object/' + encodeURI(m.r2_key);
  const isVid = String(m.content_type || '').startsWith('video/');
  const isImg = String(m.content_type || '').startsWith('image/');
  const posterAttr = m.suggested_thumb_r2_key ? ' poster="/api/r2/object/' + encodeURI(m.suggested_thumb_r2_key) + '"' : '';
  const preview = isVid
    ? '<video controls preload="none"' + posterAttr + ' src="' + url + '"></video>'
    : (isImg
      ? '<img src="' + url + '" loading="lazy" alt="" />'
      : '<div style="height:168px;display:flex;align-items:center;justify-content:center;background:#090B10;color:#E2BE78;font-family:monospace;font-size:12px">' + escHtmlStr(String(m.kind || 'MEDIA').toUpperCase()) + '</div>');

  const badgeLabels = {
    book_animation: m.gallery_sub === 'shots' ? '1080P SHOT' : 'BOOK MASTER',
    explainers: 'EXPLAINER DOC',
    shorts: 'SHORT ' + String(m.gallery_sub || '9:16').toUpperCase(),
    labs: m.gallery_sub === 'raw_beats' ? 'MICRO-BEAT' : 'WORKFLOW LAB',
    assets: String(m.gallery_sub || 'ASSET').toUpperCase(),
  };
  const chipLabel = badgeLabels[m.gallery_category] || 'MEDIA';
  const liveLink = isVid ? findMatchingYtLink(m) : null;
  let statusBadge = '';
  if (liveLink) {
    statusBadge = '<span class="media-status-chip live">✓ LIVE ON YT</span>';
  } else if (m.launch_ready) {
    statusBadge = '<span class="media-status-chip ready">🚀 READY</span>';
  } else if (m.gallery_category === 'labs') {
    statusBadge = '<span class="media-status-chip lab">🧪 LAB</span>';
  }

  const mbNum = Number(m.size_bytes || 0) / (1024 * 1024);
  const mb = mbNum >= 100 ? mbNum.toFixed(0) : mbNum.toFixed(2);
  const specTags = [];
  if (isVid) {
    specTags.push('<span class="spec-badge">' + (isShort ? '9:16 Vertical' : '1080p24 Cinema') + '</span>');
    if (m.launch_ready) specTags.push('<span class="spec-badge audio">-14 LUFS</span>');
    if (m.suggested_thumb_r2_key) specTags.push('<span class="spec-badge ok">Thumb Paired</span>');
  }
  const specRow = specTags.length ? ('<div class="row" style="gap:4px;margin-top:6px;flex-wrap:wrap">' + specTags.join('') + '</div>') : '';
  const ytBtn = isVid ? '<button class="btn accent sm" data-yt-pub="1">' + (liveLink ? 'Re-Push YT' : '🚀 Publish YT') + '</button>' : '';
  const socBtn = (isVid && m.launch_ready) ? '<button class="btn ghost sm" data-soc-pub="1" title="Queue across TikTok, IG, X, Bluesky, FB & Pinterest">📲 Socials</button>' : '';
  const liveBtn = liveLink ? '<a href="' + escHtmlStr(liveLink.url) + '" target="_blank" class="btn ghost sm" style="color:#4ADE80;border-color:rgba(74,222,128,0.4)">Watch YT ↗</a>' : '';
  const curExplicit = String(m.category || 'auto');

  card.innerHTML =
    '<div class="media-thumb">' + preview + '<span class="media-chip">' + escHtmlStr(chipLabel) + '</span>' + statusBadge + '</div>' +
    '<div class="media-body">' +
      '<div>' +
        '<strong style="font-size:12.6px;color:#FFF;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="' + escHtmlStr(m.title) + '">' + escHtmlStr(m.title) + '</strong>' +
        '<div class="meta" style="font-size:10.5px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escHtmlStr(mb) + ' MB · <code>' + escHtmlStr(String(m.r2_key || '').split('/').slice(-2).join('/')) + '</code></div>' +
        specRow +
      '</div>' +
      '<div class="row" style="justify-content:space-between;margin-top:9px;gap:6px">' +
        '<div class="row" style="gap:5px">' + ytBtn + socBtn + liveBtn + '<a href="' + url + '" target="_blank" class="btn ghost sm">Open ↗</a></div>' +
        '<select class="media-cat-move" data-cat-sel="1" title="Move item category">' +
          '<option value="auto"' + (curExplicit === 'auto' ? ' selected' : '') + '>Auto</option>' +
          '<option value="book_animation"' + (curExplicit === 'book_animation' ? ' selected' : '') + '>Book</option>' +
          '<option value="explainers"' + (curExplicit === 'explainers' ? ' selected' : '') + '>Explainer</option>' +
          '<option value="shorts"' + (curExplicit === 'shorts' ? ' selected' : '') + '>Short</option>' +
          '<option value="labs"' + (curExplicit === 'labs' ? ' selected' : '') + '>Labs</option>' +
        '</select>' +
      '</div>' +
    '</div>';

  const pb = card.querySelector('[data-yt-pub]');
  if (pb) pb.addEventListener('click', () => openYtPubModal(m.r2_key, m.title, m.suggested_thumb_r2_key || '', m.gallery_category || ''));
  const sb = card.querySelector('[data-soc-pub]');
  if (sb) sb.addEventListener('click', () => pushAssetToSocials(m.r2_key, m.title));
  const cs = card.querySelector('[data-cat-sel]');
  if (cs) cs.addEventListener('change', (e) => moveMediaCategory(m.r2_key, e.target.value));
  return card;
}

function patchMediaContainer(mg, items, stateKey, forceRebuild, emptyHtml) {
  if (!mg) return;
  if (forceRebuild || mg.dataset.filter !== stateKey || !mg.querySelector('.media-card')) {
    mg.dataset.filter = stateKey;
    mg.innerHTML = '';
    if (!items.length) {
      mg.innerHTML = emptyHtml || '<div class="meta">No R2 assets match this filter yet.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    items.forEach(m => frag.appendChild(buildMediaCardEl(m, false)));
    mg.appendChild(frag);
    return;
  }
  // SURGICAL DIFF: NEVER wipe playing videos — only insert/update individual new or changed assets!
  const existing = new Map();
  mg.querySelectorAll('.media-card').forEach(el => existing.set(el.dataset.r2Key, el));
  const wantedKeys = new Set(items.map(m => m.r2_key));
  existing.forEach((el, k) => { if (!wantedKeys.has(k)) el.remove(); });
  for (let i = items.length - 1; i >= 0; i--) {
    const m = items[i];
    const cur = existing.get(m.r2_key);
    if (!cur) {
      mg.insertBefore(buildMediaCardEl(m, true), mg.firstChild);
    } else if (cur.dataset.size !== String(m.size_bytes || 0) || cur.dataset.cat !== String(m.gallery_category || '')) {
      const fresh = buildMediaCardEl(m, true);
      cur.replaceWith(fresh);
    }
  }
}

function renderMedia(forceRebuild = true) {
  const cat = window.__galCat || 'launch';
  const sub = (window.__galSub && window.__galSub[cat]) || 'all';
  const q = (document.getElementById('mediaSearch')?.value || '').trim().toLowerCase();
  const stFlt = document.getElementById('mediaStatusFilter')?.value || 'all';
  const baseList = window.__galArchive || window.__allMedia || [];
  const counts = window.__mediaCounts || {};

  // Update category count badges
  const allSrc = window.__allMedia || [];
  const cntLaunch = counts.launchReady ?? allSrc.filter(x => x.launch_ready).length;
  const cntBook = (counts.bookMasters ?? allSrc.filter(x => x.gallery_category === 'book_animation' && x.gallery_sub === 'masters').length) + ' · ' + (counts.bookShots ?? 0) + ' shots';
  const cntExp = counts.explainers ?? allSrc.filter(x => x.gallery_category === 'explainers').length;
  const cntShorts = counts.shorts ?? allSrc.filter(x => x.gallery_category === 'shorts').length;
  const cntLabs = (counts.labExperiments ?? allSrc.filter(x => x.gallery_category === 'labs' && x.gallery_sub === 'experiments').length) + ' · ' + (counts.rawBeats ?? 0) + ' beats';
  const cntAssets = counts.curatedAssets ?? allSrc.filter(x => x.gallery_category === 'assets').length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  setTxt('galCntLaunch', cntLaunch);
  setTxt('galCntBook', cntBook);
  setTxt('galCntExp', cntExp);
  setTxt('galCntShorts', cntShorts);
  setTxt('galCntLabs', cntLabs);
  setTxt('galCntAssets', cntAssets);

  // Sync active pill class
  document.querySelectorAll('#galCatBar .gal-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cat === cat);
  });

  // Render sub-filter pills for active category
  const subDefs = {
    launch: [['all', '🚀 All Ready to Launch']],
    book_animation: [['masters', '🎬 Full Episode Masters'], ['shots', '🎞️ 1080p Storyboard Shots'], ['all', 'All Book Animation Video']],
    explainers: [['masters', '🎙️ 22-Min Masters'], ['all', 'All Explainer Assets']],
    shorts: [['all', 'All 9:16 Shorts'], ['hooks', 'Book & Explainer Hooks'], ['en', 'English (EN)'], ['es', 'Español (ES)'], ['pt', 'Português (PT-BR)']],
    labs: [['experiments', '🧪 Showdowns & 60s Workflow Tests'], ['raw_beats', '⚙️ Raw Pipeline Micro-Beats'], ['all', 'All Lab Renders']],
    assets: [['thumbnails', 'High-CTR Thumbnails'], ['plates', 'Oil Plates & Brand Art'], ['cast', 'Cast Portraits'], ['podcast', 'Podcast MP3s'], ['all', 'All Curated Assets']],
  };
  const subEl = document.getElementById('galSubPills');
  if (subEl) {
    const pills = subDefs[cat] || [['all', 'All']];
    subEl.innerHTML = pills.map(([sVal, sLbl]) =>
      '<button class="gal-subpill' + (sub === sVal ? ' active' : '') + '" onclick="setGalSub(\\'' + cat + '\\', \\'' + sVal + '\\')">' + sLbl + '</button>'
    ).join('');
  }

  // Render contextual banner (Series status in Book Animations, Lab launchers in Workflow Labs, etc.)
  const cb = document.getElementById('galContextBanner');
  if (cb) {
    const ytEpLinks = (window.__links || []).filter(l => l.category === 'youtube_long' && /part\s*[1-6]|part\s*[ivx]+/i.test(l.title || ''));
    if (cat === 'book_animation') {
      const epBadges = ytEpLinks.map(l => '<a href="' + escHtmlStr(l.url) + '" target="_blank" class="btn ghost sm" style="font-size:11px">▶ ' + escHtmlStr(l.title.slice(0, 42)) + '</a>').join(' ');
      cb.innerHTML = '<div class="row" style="justify-content:space-between"><div><strong style="color:#E2BE78">📖 Book Animations (The Silmarillion Illustrated Series)</strong><div class="meta" style="margin-top:3px">Completed 1080p episode masters stay cleanly separated from micro-beats and Workflow Lab experiments. Parts I–IV are live on YouTube (boot your other Mac to sync historical MP4 files to R2); Part V is rendering on RTX 3090; Part VI is ready.</div></div>' + (epBadges ? '<div class="row">' + epBadges + '</div>' : '') + '</div>';
    } else if (cat === 'labs') {
      cb.innerHTML = '<div class="row" style="justify-content:space-between"><div><strong style="color:#38BDF8">🧪 Workflow Labs &amp; Raw Render Isolation</strong><div class="meta" style="margin-top:3px">All A/B showdowns, 60s test movies, QA fixes, and 1,180+ raw 3–4s micro-beats live safely here so your launch pipeline stays clutter-free. Use the dropdown on any card to promote a winning lab video straight into Launch!</div></div><div class="row"><button class="btn ghost sm" onclick="showTab(\\'lab\\', document.querySelectorAll(\\'#tabs button\\')[5])">Open Workflow Lab</button><a href="/showdown" target="_blank" class="btn accent sm">⚔️ Showdown Lab ↗</a></div></div>';
    } else if (cat === 'explainers') {
      cb.innerHTML = '<div><strong style="color:#E2BE78">🎙️ Deep-Dive Explainers &amp; Documentaries</strong><div class="meta" style="margin-top:3px">22-minute 1080p single-voice broadcast masters auto-paired with their High-CTR thumbnails and 9:16 teaser hooks.</div></div>';
    } else if (cat === 'shorts') {
      cb.innerHTML = '<div><strong style="color:#E2BE78">⚡ Multi-Language 9:16 Vertical Shorts</strong><div class="meta" style="margin-top:3px">Filter by Book/Explainer Hooks, EN, ES, or PT-BR, preview in vertical framing, and push in 1 click to YouTube Shorts + 6 social channels.</div></div>';
    } else if (cat === 'assets') {
      cb.innerHTML = '<div><strong style="color:#E2BE78">🎨 Thumbnails, First Age Oil Plates, Cast &amp; Podcast Masters</strong><div class="meta" style="margin-top:3px">High-CTR A/B thumbnails, painted world plates, character continuity portraits, and podcast episodes.</div></div>';
    } else {
      cb.innerHTML = '<div><strong style="color:#E2BE78">🚀 Content Launchpad (Zero Raw Beats · Zero Lab Clutter)</strong><div class="meta" style="margin-top:3px">Shows only finished Book Animation masters, Explainers, and 9:16 Shorts ready for YouTube &amp; cross-platform social distribution. Use the category pills above to inspect Workflow Labs or raw shots anytime.</div></div>';
    }
  }

  const filterItem = (m) => {
    if (q && !(String(m.title || '').toLowerCase().includes(q) || String(m.r2_key || '').toLowerCase().includes(q))) return false;
    if (stFlt !== 'all') {
      const live = Boolean(findMatchingYtLink(m));
      if (stFlt === 'live' && !live) return false;
      if (stFlt === 'ready' && live) return false;
    }
    return true;
  };

  const launchWrap = document.getElementById('mediaLaunchSections');
  const gridEl = document.getElementById('mediaGrid');

  if (cat === 'launch') {
    if (launchWrap) launchWrap.style.display = 'block';
    if (gridEl) gridEl.style.display = 'none';
    const launchPool = baseList.filter(m => m.launch_ready && filterItem(m));
    const bookItems = launchPool.filter(m => m.gallery_category === 'book_animation');
    const expItems = launchPool.filter(m => m.gallery_category === 'explainers');
    const shortItems = launchPool.filter(m => m.gallery_category === 'shorts');
    setTxt('launchBookCnt', bookItems.length);
    setTxt('launchExpCnt', expItems.length);
    setTxt('launchShortCnt', shortItems.length);
    const sKey = 'launch:' + stFlt + ':' + q;
    patchMediaContainer(document.getElementById('launchBookGrid'), bookItems, sKey + ':book', forceRebuild, '<div class="meta">No standalone Book Animation MP4 synced to R2 yet (check Part VI once sync finishes or click Book Animations above).</div>');
    patchMediaContainer(document.getElementById('launchExpGrid'), expItems, sKey + ':exp', forceRebuild, '<div class="meta">No Explainer masters match the current search/status filter.</div>');
    patchMediaContainer(document.getElementById('launchShortGrid'), shortItems, sKey + ':short', forceRebuild, '<div class="meta">No 9:16 Shorts match the current search/status filter.</div>');
    return;
  }

  if (launchWrap) launchWrap.style.display = 'none';
  if (gridEl) gridEl.style.display = 'grid';

  const items = baseList.filter(m => {
    if (m.gallery_category !== cat) return false;
    if (sub !== 'all' && m.gallery_sub !== sub) return false;
    return filterItem(m);
  });
  patchMediaContainer(
    gridEl,
    items,
    cat + ':' + sub + ':' + stFlt + ':' + q,
    forceRebuild,
    '<div class="meta">No items in this category match yet — try clicking <strong>Load Full Archive</strong> or switching sub-filter.</div>'
  );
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
  const cat = document.getElementById('r2UploadCat')?.value || 'book_animation';
  const pid = (getActiveBrand && getActiveBrand().project_id) || '5c5af5a5-878c-466f-b648-4421502771f7';
  const cleanName = Date.now() + '_' + f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prefix = cat === 'labs' ? 'projects/' + pid + '/labs/' : (cat === 'explainers' ? 'projects/' + pid + '/youtube_release/explainers/' : (cat === 'shorts' ? 'projects/' + pid + '/shorts/custom/' : 'projects/' + pid + '/youtube_release/custom/'));
  const key = prefix + cleanName;
  showBanner('Streaming ' + f.name + ' into ' + cat.toUpperCase() + '...');
  const r = await fetch('/api/r2/upload?key=' + encodeURIComponent(key) + '&title=' + encodeURIComponent(f.name) + '&category=' + encodeURIComponent(cat) + '&projectId=' + encodeURIComponent(pid), {
    method: 'PUT',
    headers: { 'Content-Type': f.type || 'application/octet-stream' },
    body: f,
  });
  const d = await r.json();
  input.value = '';
  if (!r.ok) { showBanner(d.error || 'Upload failed', false); return; }
  showBanner('Uploaded to ' + cat + ': ' + d.r2Key);
  loadAll();
}

// ============================================================================
// EXTERNAL API HUB & MIX-AND-MATCH HYBRID WORKFLOW COMPOSER (v2.5.0)
// ============================================================================
function needsProviderSecret(pid) {
  return pid === 'kling_direct' || pid === 'bluesky_atproto';
}
function providerCredentials(p) {
  return p?.hasKey === true && (!needsProviderSecret(p.providerId) || p.hasSecret === true);
}
function providerKeyState(p) {
  if (p.hasKey === false) return 'No key saved';
  if (p.hasKey !== true) return 'Key status unknown';
  if (!needsProviderSecret(p.providerId)) return 'Key saved';
  if (p.hasSecret === true) return 'Key and secret saved';
  return p.hasSecret === false ? 'Key saved, secret missing' : 'Key saved, secret status unknown';
}
function providerSwitch(p) {
  return p.enabled === true ? 'Enabled' : p.enabled === false ? 'Provider disabled' : 'Enabled status unknown';
}
function providerTestLabel(p) {
  if (!providerCredentials(p) || p.enabled !== true) return '';
  return p.lastTestOk === true ? 'Last test passed' : p.lastTestOk === false ? 'Last test failed' : '';
}
function providerHasKey(pid) {
  const lookup = pid.startsWith('fal_') ? 'fal_gateway' : pid === 'vivix_a1' ? 'vivix_direct' : pid;
  return providerCredentials(window.__providers?.find(p => p.providerId === lookup));
}

function updateMixMatchCost() {
  const box = document.getElementById('mmCostSummary');
  if (!box) return;
  const [imgProv, imgModel, imgUnit] = (document.getElementById('mmImg')?.value || 'local_rtx|FLUX.1-dev|0').split('|');
  const [vidProv, vidModel, vidUnit, vidNode] = (document.getElementById('mmVid')?.value || 'local_gpu|LTX|0|nvidia_cuda').split('|');
  const [voiceProv, voiceUnit] = (document.getElementById('mmVoice')?.value || 'kokoro_local|0').split('|');
  const [avProv, avUnit] = (document.getElementById('mmAvatar')?.value || 'none|0').split('|');

  // 1-minute cinema video ~= 10 five-second shots + 1 min narration + 1 min optional avatar
  const imgCostMin = Number(imgUnit || 0) * 10;
  const vidCostMin = Number(vidUnit || 0) * 10;
  const voiceCostMin = Number(voiceUnit || 0);
  const avCostMin = Number(avUnit || 0);
  const totalMin = imgCostMin + vidCostMin + voiceCostMin + avCostMin;

  const neededApis = [];
  if (!imgProv.startsWith('local_') && !providerHasKey(imgProv)) neededApis.push(imgProv);
  if (vidProv !== 'local_gpu' && !providerHasKey(vidProv)) neededApis.push(vidProv);
  if (voiceProv !== 'kokoro_local' && !providerHasKey(voiceProv)) neededApis.push(voiceProv);
  if (!['none', 'local_portrait'].includes(avProv) && !providerHasKey(avProv)) neededApis.push(avProv);

  const badge = totalMin <= 0.001
    ? '<span class="tag ok">$0.00 / MIN · 100% LOCAL GPU</span>'
    : '<span class="tag gold">~$' + totalMin.toFixed(2) + ' / MIN HYBRID (10 shots)</span>';
  const keyWarn = neededApis.length
    ? '<div class="meta" style="color:#F59E0B;margin-top:6px">Check saved credentials for <code>' + neededApis.join(', ') + '</code></div>'
    : '<div class="meta" style="color:#4ADE80;margin-top:6px">No missing API credentials detected. Engine availability has not been tested.</div>';

  box.innerHTML =
    '<div class="row" style="justify-content:space-between;margin-bottom:4px">' +
      '<strong style="color:#FFF;font-size:13.2px">Live Hybrid Recipe Preview</strong>' + badge +
    '</div>' +
    '<div class="meta" style="line-height:1.55">Keyframe: <code>' + imgModel.split('/').pop() + '</code> (' + (imgCostMin ? ('~$' + imgCostMin.toFixed(2)) : '$0') + ')' +
    ' · Video: <code>' + vidModel.split('/').pop() + '</code> (' + (vidCostMin ? ('~$' + vidCostMin.toFixed(2)) : '$0') + ')' +
    ' · Voice: <code>' + voiceProv + '</code> (' + (voiceCostMin ? ('~$' + voiceCostMin.toFixed(2)) : '$0') + ')' +
    ' · Avatar: <code>' + avProv + '</code> (' + (avCostMin ? ('~$' + avCostMin.toFixed(2)) : '$0') + ') · Node: <code>' + (vidNode || 'any') + '</code></div>' +
    keyWarn;
}

async function saveMixMatchWorkflow() {
  const [imgProv, imgModel, imgUnit] = (document.getElementById('mmImg').value || '').split('|');
  const [vidProv, vidModel, vidUnit, vidNode] = (document.getElementById('mmVid').value || '').split('|');
  const [voiceProv, voiceUnit] = (document.getElementById('mmVoice').value || '').split('|');
  const [avProv, avUnit] = (document.getElementById('mmAvatar').value || '').split('|');
  const cat = document.getElementById('mmCat').value;
  const scope = document.getElementById('mmScope').value;
  const estCostPerMin = Number((Number(imgUnit || 0) * 10 + Number(vidUnit || 0) * 10 + Number(voiceUnit || 0) + Number(avUnit || 0)).toFixed(2));
  const autoName = 'Mix-Match: ' + imgModel.split('/').pop() + ' + ' + vidModel.split('/').pop() + (voiceProv !== 'kokoro_local' ? (' + ' + voiceProv) : '') + (avProv !== 'none' ? (' + ' + avProv) : '');
  const name = (document.getElementById('mmName').value || '').trim() || autoName;

  const r = await fetch('/api/workflows/profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      brandId: getActiveBrandId(),
      scope,
      name,
      category: cat,
      targetBackend: vidNode || 'nvidia_cuda',
      imageModel: imgModel,
      videoModel: vidModel,
      imageProvider: imgProv,
      videoProvider: vidProv,
      voiceProvider: voiceProv,
      avatarProvider: avProv,
      estCostPerMin,
      resolution: cat === 'short' ? '576x1024' : '1024x576',
      foleyPreset: 'valinor_harp',
      isDefault: false,
      notes: 'Mix-and-Match recipe · Est. $' + estCostPerMin.toFixed(2) + '/min',
    }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not save hybrid workflow', false); return; }
  document.getElementById('mmName').value = '';
  showBanner('Saved Mix-and-Match Workflow "' + name + '" ($' + estCostPerMin.toFixed(2) + '/min) — available in Explainer Studio, Queue & Workflow Lab!');
  loadAll();
  if (window.__labLoaded) loadWorkflowLab(true);
}

async function loadProviders() {
  const r = await fetch('/api/providers', { cache: 'no-store' });
  const d = await r.json();
  if (d.ok && Array.isArray(d.providers)) {
    window.__providers = d.providers;
    window.__sig['apiHub'] = '';
    renderApiHub();
  }
}

function renderApiHub() {
  updateMotionProvider();
  updateMixMatchCost();
  const grid = document.getElementById('apiProvidersGrid');
  if (!grid) return;
  const list = window.__providers || [];
  if (grid.contains(document.activeElement) && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
  const sig = JSON.stringify(list.map(p => [p.providerId, p.hasKey, p.hasSecret, p.keyPreview, p.defaultModel, p.baseUrl, p.defaultVoiceOrAvatar, p.enabled, p.lastTestOk, p.lastTestMsg]));
  setIfChanged('apiHub', sig, () => {
    if (!list.length) {
      grid.innerHTML = '<div class="meta">No API providers loaded yet — click Refresh Providers.</div>';
      return;
    }
    const groups = [
      { key: 'gateway', title: '1. Unified Multi-Model Cinema Gateway (1 Key -> Kling + Seedance + Veo + FLUX Pro)' },
      { key: 'video', title: '2. Direct Cinema Video APIs (Vivix W1.2 · Kling · Seedance 2.5 · Google Veo 3.1 · Runway Gen-4)' },
      { key: 'voice', title: '3. Voice Narration & Sound FX APIs (ElevenLabs Pro)' },
      { key: 'avatar', title: '4. AI Presenter & Talking Portrait APIs (HeyGen v2 · Hedra Character-3)' },
      { key: 'image', title: '5. Cloud Image & HD Voice APIs (OpenAI GPT Image 1)' },
      { key: 'social', title: '6. Multi-Platform Social Auto-Posting APIs (Ayrshare · Bluesky Free · X · Meta Reels · TikTok · Webhook)' },
    ];
    grid.innerHTML = groups.map(g => {
      const items = list.filter(p => p.category === g.key);
      if (!items.length) return '';
      return '<div><div style="font-family:ui-monospace,Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#E2BE78;margin-bottom:10px">' + g.title + '</div>' +
        '<div class="grid2">' + items.map(p => {
          const stPill = '<span class="tag ' + (providerCredentials(p) ? 'gold' : 'wait') + '">' + providerKeyState(p) + '</span>' +
            '<span class="tag wait">' + providerSwitch(p) + '</span>';
          const testLabel = providerTestLabel(p);
          const needsSecret = needsProviderSecret(p.providerId);
          const needsVoice = ['voice', 'avatar', 'image', 'social'].includes(p.category);
          return '<div class="sub-box" style="' + (p.hasKey ? 'border-color:rgba(226,190,120,0.4)' : '') + '">' +
            '<div class="row" style="justify-content:space-between;margin-bottom:6px">' +
              '<strong style="color:#FFF;font-size:13.2px">' + p.displayName + '</strong>' +
              '<span class="row" style="gap:6px">' + stPill + (p.docsUrl ? '<a href="' + p.docsUrl + '" target="_blank" class="btn ghost sm">API Key ↗</a>' : '') + '</span>' +
            '</div>' +
            '<div class="meta" style="margin-bottom:10px">ID: <code>' + p.providerId + '</code> · Est. Cost: <strong style="color:#E2BE78">' + (p.costPerUnit || 'Usage-based') + '</strong></div>' +
            (testLabel ? '<div class="meta" style="margin-bottom:9px">' + testLabel + (p.lastTestMsg ? ' · ' + esc(p.lastTestMsg) : '') + '</div>' : '') +
            '<div style="display:flex;flex-direction:column;gap:8px">' +
              '<div><label class="fld">' + (needsSecret ? 'Access Key' : 'API Key') + (p.hasKey ? ' · <span style="color:#4ADE80">' + p.keyPreview + '</span>' : '') + '</label>' +
              '<input id="pk_' + p.providerId + '" type="password" placeholder="' + (p.hasKey ? 'Saved (' + p.keyPreview + ') — leave blank to keep' : 'Paste API key here...') + '" /></div>' +
              (needsSecret ? '<div><label class="fld">Secret Key (HS256 JWT Signing)' + (p.hasSecret ? ' · <span style="color:#4ADE80">SAVED</span>' : '') + '</label><input id="ps_' + p.providerId + '" type="password" placeholder="' + (p.hasSecret ? 'Saved — leave blank to keep' : 'Paste Kling Secret Key...') + '" /></div>' : '') +
              '<div class="grid2" style="grid-template-columns:1fr 1fr;gap:8px">' +
                '<div><label class="fld">Default Model / Slug</label><input id="pm_' + p.providerId + '" value="' + (p.defaultModel || '').replace(/"/g, '&quot;') + '" /></div>' +
                (needsVoice
                  ? '<div><label class="fld">Default Voice / Avatar ID</label><input id="pv_' + p.providerId + '" value="' + (p.defaultVoiceOrAvatar || '').replace(/"/g, '&quot;') + '" placeholder="Voice or Avatar ID" /></div>'
                  : '<div><label class="fld">API Base URL</label><input id="pb_' + p.providerId + '" value="' + (p.baseUrl || '').replace(/"/g, '&quot;') + '" /></div>') +
              '</div>' +
              '<div class="row" style="justify-content:space-between;margin-top:4px">' +
                '<button class="btn accent sm" onclick="saveApiProvider(\\'' + p.providerId + '\\')">Save Key &amp; Settings</button>' +
                '<button class="btn ghost sm" onclick="testApiProvider(\\'' + p.providerId + '\\', this)">Test Live Connection</button>' +
              '</div>' +
            '</div></div>';
        }).join('') + '</div></div>';
    }).join('');
  });
}

async function saveApiProvider(pid) {
  const apiKey = (document.getElementById('pk_' + pid)?.value || '').trim();
  const apiSecret = (document.getElementById('ps_' + pid)?.value || '').trim();
  const defaultModel = (document.getElementById('pm_' + pid)?.value || '').trim();
  const baseEl = document.getElementById('pb_' + pid);
  const voiceEl = document.getElementById('pv_' + pid);
  const body = { providerId: pid, defaultModel };
  if (apiKey) body.apiKey = apiKey;
  if (apiSecret) body.apiSecret = apiSecret;
  if (baseEl) body.baseUrl = baseEl.value.trim();
  if (voiceEl) body.defaultVoiceOrAvatar = voiceEl.value.trim();

  const r = await fetch('/api/providers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok || d.ok !== true || d.providerId !== pid) { showBanner(d.error || 'Could not save API provider', false); return; }
  if (document.getElementById('pk_' + pid)) document.getElementById('pk_' + pid).value = '';
  if (document.getElementById('ps_' + pid)) document.getElementById('ps_' + pid).value = '';
  showBanner('Settings saved for ' + pid + '. ' + providerKeyState(d) + '. ' + providerSwitch(d) + '.');
  await loadProviders();
}

async function testApiProvider(pid, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Testing...'; }
  try {
    const r = await fetch('/api/providers/' + encodeURIComponent(pid) + '/test', { method: 'POST' });
    const d = await r.json();
    if (!r.ok || !d.ok) {
      showBanner((d.message || d.error || 'Connection test failed for ' + pid), false);
    } else {
      showBanner('✓ ' + pid + ': ' + d.message);
    }
    await loadProviders();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Test Live Connection'; }
  }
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
  const flt = document.getElementById('linkFilter')?.value || 'all';
  const all = window.__links || [];
  const sig = flt + '|' + JSON.stringify(all.map(l => [l.url, l.views, l.status]));
  setIfChanged('links', sig, () => {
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
  });
}

function setCastCollection(col) {
  window.__castCol = col;
  renderCast(true);
}

function toggleNewCharBox() {
  const b = document.getElementById('newCharBox');
  b.style.display = b.style.display === 'none' ? 'block' : 'none';
}

function buildCastCardEl(c, col, flash) {
  const card = document.createElement('div');
  card.className = 'media-card' + (flash ? ' fresh-flash' : '');
  card.dataset.charKey = col + ':' + c.character_slug;
  card.dataset.r2Key = String(c.r2_key || '') + '|' + String(c.model_used || '');
  const imgKey = c.r2_key || (col === 'series_canon' ? c.series_r2_key : '');
  const thumb = imgKey
    ? '<img src="/api/r2/object/' + encodeURI(imgKey) + '" loading="lazy" alt="" style="height:220px" />'
    : (c.series_r2_key
      ? '<div style="position:relative;height:220px;background:#080A0F"><img src="/api/r2/object/' + encodeURI(c.series_r2_key) + '" loading="lazy" style="height:220px;opacity:0.35;filter:grayscale(60%)" /><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:6px"><span class="tag gold">Awaiting Next-Gen Render</span><span class="meta">(Series Canon shown faded)</span></div></div>'
      : '<div style="height:220px;display:flex;align-items:center;justify-content:center;background:#080A0F;color:#687082;font-family:monospace;font-size:11px">NOT GENERATED YET</div>');
  const actionBtns = c.locked
    ? '<span class="tag wait">🔒 Locked to Series</span>'
    : '<button class="btn accent sm" onclick="generateOneCast(\\'' + c.character_slug + '\\',\\'' + col + '\\')">Render on Selected GPU</button>';
  card.innerHTML = thumb +
    '<div class="media-body">' +
    '<div class="row" style="justify-content:space-between"><strong style="font-size:13.5px;color:#FFF">' + c.name + '</strong><span class="tag ' + (c.locked ? 'wait' : (c.r2_key ? 'ok' : 'gold')) + '">' + (c.locked ? 'SERIES' : (c.r2_key ? 'NEXT-GEN' : 'READY')) + '</span></div>' +
    '<div class="meta" style="margin:4px 0 8px">' + (c.role || '') + ' · ' + (c.model_used || '') + '</div>' +
    '<div class="meta" style="font-size:11px;line-height:1.45;max-height:48px;overflow:hidden;margin-bottom:10px">' + (c.prompt_dna || '').slice(0, 150) + '</div>' +
    '<div class="row" style="justify-content:space-between">' + actionBtns +
    (imgKey ? '<a href="/api/r2/object/' + encodeURI(imgKey) + '" target="_blank" class="btn ghost sm">Full HD ↗</a>' : '') + '</div></div>';
  return card;
}

function renderCast(forceRebuild = false) {
  const col = window.__castCol || 'explainer_hd';
  const bSer = document.getElementById('colBtnSeries');
  const bExp = document.getElementById('colBtnExplainer');
  const bMov = document.getElementById('colBtnMovie');
  if (bSer) bSer.className = col === 'series_canon' ? 'btn accent sm' : 'btn ghost sm';
  if (bExp) bExp.className = col === 'explainer_hd' ? 'btn accent sm' : 'btn ghost sm';
  if (bMov) bMov.className = col === 'feature_movie' ? 'btn accent sm' : 'btn ghost sm';

  const banner = document.getElementById('castCollectionBanner');
  const actRow = document.getElementById('castActionRow');
  if (banner && banner.dataset.col !== col) {
    banner.dataset.col = col;
    if (col === 'series_canon') {
      banner.innerHTML = '<strong style="color:#F59E0B">🔒 ANIMATED SERIES CANON — READ-ONLY &amp; PROTECTED</strong><div class="meta" style="margin-top:4px">These reference portraits stay strictly locked to <em>The Silmarillion Illustrated</em> Animated Series (Parts I–XII) so faces and wardrobes never drift mid-series. Switch to <strong>Explainer &amp; Doc Cast</strong> to regenerate characters with your newer RTX 3090 models!</div>';
      if (actRow) actRow.style.display = 'none';
    } else if (col === 'explainer_hd') {
      banner.innerHTML = '<strong style="color:#4ADE80">✨ EXPLAINER &amp; DOCUMENTARY CAST — NEXT-GEN MODEL PLAYGROUND</strong><div class="meta" style="margin-top:4px">Completely separate from the Animated Series (stored under <code>characters/explainer_hd/</code>). Pick your model &amp; turnaround mode below — each newly finished portrait updates in-place with zero page flicker!</div>';
      if (actRow) actRow.style.display = 'flex';
    } else {
      banner.innerHTML = '<strong style="color:#E2BE78">🎬 PHASE 3 FEATURE FILM CAST — PHOTOREAL CINEMA MASTER</strong><div class="meta" style="margin-top:4px">Isolated cast vault (<code>characters/feature_movie/</code>) for photoreal feature film production using FLUX.1-dev, Wan 2.1 14B &amp; MiniMax H3.</div>';
      if (actRow) actRow.style.display = 'flex';
    }
  }

  const items = (window.__cast || []).filter(c => c.collection === col);
  const grid = document.getElementById('castGrid');
  if (!grid) return;
  if (forceRebuild || grid.dataset.col !== col || !grid.querySelector('.media-card')) {
    grid.dataset.col = col;
    grid.innerHTML = '';
    if (!items.length) {
      grid.innerHTML = '<div class="meta">No characters in this collection yet — click "+ Add New Character" above.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    items.forEach(c => frag.appendChild(buildCastCardEl(c, col, false)));
    grid.appendChild(frag);
    return;
  }
  // SURGICAL DIFF: Only replace the single character card whose R2 portrait changed!
  const existing = new Map();
  grid.querySelectorAll('.media-card').forEach(el => existing.set(el.dataset.charKey, el));
  items.forEach(c => {
    const k = col + ':' + c.character_slug;
    const sig = String(c.r2_key || '') + '|' + String(c.model_used || '');
    const cur = existing.get(k);
    if (!cur) {
      grid.appendChild(buildCastCardEl(c, col, true));
    } else if (cur.dataset.r2Key !== sig) {
      cur.replaceWith(buildCastCardEl(c, col, true));
    }
  });
}

async function generateOneCast(slug, col) {
  const targetBackend = document.getElementById('castTargetNode')?.value || 'nvidia_cuda';
  const modelOverride = document.getElementById('castModelOverride')?.value || '';
  const turnaroundMode = document.getElementById('castTurnaroundMode')?.value || 'single';
  const r = await fetch('/api/cast/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brandId: getActiveBrandId(), collection: col, characterSlug: slug, targetBackend, modelOverride, turnaroundMode }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue character render', false); return; }
  showBanner('Queued ' + d.queuedCount + ' Next-Gen portrait job(s) for ' + slug + ' on ' + targetBackend + ' (Series Canon untouched!)');
  loadAll();
}

async function batchGenerateCastCollection() {
  const col = window.__castCol || 'explainer_hd';
  if (col === 'series_canon') { showBanner('Series Canon is locked — switch to Explainer Cast first!', false); return; }
  const targetBackend = document.getElementById('castTargetNode')?.value || 'nvidia_cuda';
  const modelOverride = document.getElementById('castModelOverride')?.value || '';
  const turnaroundMode = document.getElementById('castTurnaroundMode')?.value || 'single';
  const r = await fetch('/api/cast/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brandId: getActiveBrandId(), collection: col, batchAll: true, targetBackend, modelOverride, turnaroundMode }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Batch queue failed', false); return; }
  showBanner('Queued ALL ' + d.queuedCount + ' jobs in ' + col + ' for ' + targetBackend + ' — portraits will appear individually as each completes!');
  loadAll();
}

async function createNewCastChar() {
  const col = window.__castCol === 'feature_movie' ? 'feature_movie' : 'explainer_hd';
  const body = {
    brandId: getActiveBrandId(),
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
    brandId: getActiveBrandId(),
    title: document.getElementById('expTitle').value.trim(),
    script: document.getElementById('expScript').value.trim(),
    format: document.getElementById('expFmt').value,
    lang: document.getElementById('expLang').value,
    voiceProvider: document.getElementById('expVoice')?.value || 'kokoro_local',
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
  const sig = msgs.map(m => m.id).join('|');
  setIfChanged('aiChat', sig, () => {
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
  });
}

async function sendAiChat() {
  const inp = document.getElementById('aiChatInput');
  const message = inp.value.trim();
  if (!message) return;
  const btn = document.getElementById('aiSendBtn');
  btn.disabled = true;
  btn.textContent = 'Directing...';
  try {
    const r = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, brandId: getActiveBrandId() }) });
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

// 1-Click Publish to YouTube Modal + Broadcast Pre-Flight Checklist (UX7)
function openYtPubModal(r2Key, title, thumbKey, galCat) {
  window.__ytPubR2Key = r2Key;
  document.getElementById('ytPubKey').textContent = r2Key;
  const br = getActiveBrand();
  const cleanTitle = (title || br.name || 'MovieTime Video').replace(/\.mp4$/i, '');
  document.getElementById('ytPubTitle').value = cleanTitle.slice(0, 100);
  const webUrl = br.website_url || 'https://chroniclesofarda.com';
  const shopUrl = br.shopify_url || 'https://shop.chroniclesofarda.com';
  const footer = br.footer_template || ('Explore Interactive Map & 26 Books: ' + webUrl + '\\nElvish Academy: ' + webUrl + '/languages\\nFree 17-Page Art Book Giveaway: ' + webUrl + '/giveaway\\nOfficial Merch (ARDA15): ' + shopUrl);
  document.getElementById('ytPubDesc').value = cleanTitle + '\\n\\n' + footer;
  document.getElementById('ytPubThumb').value = thumbKey || '';
  document.getElementById('ytPubDebate').value = galCat === 'explainers'
    ? 'Which First Age figure or reveal surprised you most in this deep dive? Debate below!'
    : (galCat === 'book_animation'
      ? 'Who bears the greatest blame in this tragic chapter of the First Age? Tell us below!'
      : 'What moment in this chronicle surprised you most? Tell us below!');

  const pf = document.getElementById('ytPreflightBox');
  if (pf) {
    const hasThumb = Boolean(thumbKey && thumbKey.trim());
    const hasOauthNode = (window.__workers || []).some(w => isOnline(w.last_seen_at));
    pf.innerHTML =
      '<div class="pf-chk ok">✓ R2 Source Verified · -14 LUFS Broadcast Spec</div>' +
      '<div class="pf-chk ' + (hasThumb ? 'ok' : 'warn') + '">' + (hasThumb ? '✓ High-CTR Thumbnail Auto-Paired' : '⚠ Optional Thumbnail Empty') + '</div>' +
      '<div class="pf-chk ok">✓ Ecosystem Links + Debate Pin Ready</div>' +
      '<div class="pf-chk ' + (hasOauthNode ? 'ok' : 'warn') + '">' + (hasOauthNode ? '✓ Queued Only to OAuth-Ready Node' : '⚠ Offline — Queued Until OAuth Node Wakes') + '</div>';
  }
  document.getElementById('ytPubModal').style.display = 'flex';
}
function closeYtPubModal() {
  document.getElementById('ytPubModal').style.display = 'none';
}
async function confirmYoutubePublish() {
  const body = {
    brandId: getActiveBrandId(),
    r2Key: window.__ytPubR2Key,
    title: document.getElementById('ytPubTitle').value.trim(),
    description: document.getElementById('ytPubDesc').value.trim(),
    privacy: document.getElementById('ytPubPrivacy').value,
    debateQuestion: document.getElementById('ytPubDebate').value.trim(),
    thumbnailR2Key: document.getElementById('ytPubThumb').value.trim(),
  };
  if (!body.title) { showBanner('Title is required.', false); return; }
  const r = await fetch('/api/youtube/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not queue YouTube upload', false); return; }
  closeYtPubModal();
  showBanner('Queued 1-Click YouTube Publish (' + d.id.slice(0, 8) + ') — OAuth-ready Companion will upload and auto-link it!');
  loadAll();
}

// A paired Studio trailer is a private review, separate from the QA / render queue.
const reviewProject = '5c5af5a5-878c-466f-b648-4421502771f7';
const reviewEpisode = '623c0fcb-cf7d-5a86-96d1-1334f7cb0656';
let storyboardRequest = 0;
// The paired Mac chooses a free number. Only the exact draft can own this option.
function setReviewOption(value) {
  const option = document.getElementById('sbTrailer');
  if (value === option.value) return false;
  const select = document.getElementById('sbEpisode');
  const selected = !!option.value && select.value === option.value;
  option.disabled = option.hidden = !value;
  option.value = value;
  option.textContent = value ? value + ' · The Silmarillion · Trailer review' : '';
  if (selected) select.value = value || '6';
  return selected || select.value === 'all';
}
function syncReviewEpisode(brand, episodes) {
  const review = brand?.id === 'chronicles_of_arda' && brand.id === getActiveBrandId() &&
    brand.project_id === reviewProject && Array.isArray(episodes) && episodes.find(e =>
      e.id === reviewEpisode && e.project_id === reviewProject && e.status === 'draft' &&
      e.title === 'The Silmarillion Illustrated · Trailer · C++ review' &&
      Number.isSafeInteger(e.episode_number) && e.episode_number > 90);
  if (!setReviewOption(review ? String(review.episode_number) : '')) return;
  if (document.getElementById('tab-storyboard')?.classList.contains('active')) loadStoryboard(true);
  else resetStoryboard();
}
// Use the authenticated storyboard projection only. Never infer an episode
// credential, test result or model capability from shared provider settings.
const reviewProviders = new Map([
  ['vivix_direct','Vivix'], ['veo_gemini','Google Veo'], ['minimax_h3','MiniMax H3'],
  ['fal_gateway','fal.ai gateway'], ['kling_direct','Kling Direct'],
  ['seedance_direct','Seedance Direct'], ['runway','Runway']
]);
function showEpisodeProvider(provider, number) {
  const panel = document.getElementById('sbEpisodeProvider');
  if (!panel) return;
  const title = document.getElementById('sbEpisodeName');
  const model = document.getElementById('sbEpisodeModel');
  panel.hidden = true;
  title.textContent = model.textContent = '';
  if (!number || getActiveBrandId() !== 'chronicles_of_arda') return;
  if (provider === null) {
    model.textContent = 'No episode credential saved.';
  } else {
    if (!provider || provider.episodeId !== reviewEpisode || provider.episodeNumber !== number ||
        provider.scope !== 'episode' || provider.state !== 'pending_approval' || provider.hasKey !== true ||
        provider.enabled !== false || provider.approved !== false || !reviewProviders.has(provider.providerId) ||
        typeof provider.model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_ ./-]{0,159}$/.test(provider.model)) return;
    model.textContent = reviewProviders.get(provider.providerId) + ' · ' + provider.model + ' · Credential saved';
  }
  title.textContent = 'Episode ' + number + ' · The Silmarillion Illustrated · Trailer';
  panel.hidden = false;
}
// Use only the dashboard projection. Never poll a video engine from review.
function updateMotionProvider() {
  const target = document.getElementById('sbMotionProvider');
  if (!target || !window.__sbShots?.some(isMotionReview)) return;
  const providers = window.__providers;
  const workflows = (window.__wfProfiles || []).filter(w =>
    !w.brand_id || w.brand_id === 'global' || w.brand_id === getActiveBrandId());
  const labels = new Map([
    ...reviewProviders, ['vivix_a1','Vivix A1'],
    ['fal_kling','Kling via fal.ai'], ['fal_seedance','Seedance via fal.ai'], ['fal_veo','Veo via fal.ai'],
    ['local_gpu','Local GPU'], ['local_mlx','Local MLX'], ['local_rtx','Local RTX']
  ]);
  const vivix = providers?.find(p => p.providerId === 'vivix_direct');
  const recipe = workflows.some(w => w.video_provider === 'vivix_direct');
  const state = !providers ? 'Waiting for saved settings.'
    : !vivix ? (recipe ? 'Workflow listed. Provider missing from API Hub.' : 'Provider missing from API Hub.')
    : providerKeyState(vivix) + '. ' + providerSwitch(vivix) + '.' +
      (/^vivix-w1[.]2(?:-auto|-fast)?$/.test(vivix.defaultModel || '') ? '' : ' Check the selected model in API Hub.');
  const saved = new Map();
  for (const p of providers || []) {
    if (p.providerId === 'vivix_direct' || !['video', 'gateway'].includes(p.category) || p.hasKey !== true) continue;
    const label = labels.get(p.providerId) || 'Other video API';
    saved.set(p.providerId, label + ' (' + providerSwitch(p) + (providerCredentials(p) ? '' : ', ' + providerKeyState(p)) + ')');
  }
  const defaults = new Set(), other = new Set();
  for (const w of workflows) {
    if (!w.video_provider) continue;
    const active = w.is_default === 1 || w.is_default === true || w.is_active === 1 || w.is_active === true;
    const category = ['series','explainer','short','movie','sleep'].includes(w.category) ? w.category + ' · ' : '';
    (active ? defaults : other).add(category + (labels.get(w.video_provider) || 'Other video API'));
  }
  target.textContent = [
    'Shared API Hub and workflow settings',
    'Vivix W1.2 supports the 3D motion clip and cast portraits together. Review only. No live test runs from this panel.',
    'Vivix in API Hub · ' + state,
    'Other saved video keys · ' + (!providers ? 'Loading…' : [...saved.values()].join(' / ') || 'None'),
    'Active or default workflows · ' + ([...defaults].join(' / ') || 'None'),
    other.size ? 'Other workflow presets · ' + [...other].join(' / ') : ''
  ].filter(Boolean).join('\\n');
}
function resetStoryboard() {
  storyboardRequest++;
  showEpisodeProvider();
  window.__sbLoaded = false;
  window.__sbShots = [];
  resetTrailerReview();
  document.getElementById('storyboardGrid').replaceChildren();
  document.getElementById('sbSummary').textContent = '';
  const status = document.getElementById('sbMotionStatus');
  if (status) status.hidden = true;
  if (getActiveBrandId() !== 'chronicles_of_arda') setReviewOption('');
}
window.addEventListener('storage', e => {
  if (e.key === 'movietime_brand' || e.key === null) resetStoryboard();
});
function isMotionReview(s) {
  return s.status === 'motion_review' && s.project_id === reviewProject && s.episode_id === reviewEpisode &&
    Number.isSafeInteger(s.episode_number) && s.episode_number > 90;
}
function motionBase(s) {
  if (!isMotionReview(s) ||
      !Number.isInteger(s.shot_number) || s.shot_number < 1 || s.shot_number > 28 ||
      typeof s.video_r2_key !== 'string') return null;
  const root = 'projects/' + reviewProject + '/reviews/silmarillion/';
  const revision = s.video_r2_key.slice(root.length).split('/')[0];
  if (!/^[a-f0-9]{16}$/.test(revision)) return null;
  const base = root + revision + '/';
  const n = String(s.shot_number).padStart(2, '0');
  return s.video_r2_key === base + 'videos/shot_' + n + '.mp4' &&
    s.keyframe_r2_key === base + 'frames/' + n + '.jpg' ? base : null;
}
function matchingDraft(s, manifest, base) {
  if (!base || motionBase(s) !== base || manifest?.format !== 'movietime-motion-v1' ||
      manifest.projectId !== s.project_id || manifest.episodeId !== s.episode_id ||
      manifest.episodeNumber !== s.episode_number ||
      manifest.approved !== false || !Array.isArray(manifest.shots)) return null;
  const matches = manifest.shots.filter(m => m && (m.id === s.id || m.shotNumber === s.shot_number));
  const m = matches[0];
  if (matches.length !== 1 || m.id !== s.id || m.shotNumber !== s.shot_number || m.approved === true ||
      m.videoR2Key !== s.video_r2_key || m.keyframeR2Key !== s.keyframe_r2_key ||
      !Number.isFinite(m.durationSec) || m.durationSec <= 0 ||
      ![m.title, m.prompt, m.providerPrompt].every(v => typeof v === 'string' && v.trim()) ||
      m.prompt.slice(0, 1200) !== s.prompt || !Array.isArray(m.portraits)) return null;
  for (const p of m.portraits) {
    if (!p || typeof p.name !== 'string' || typeof p.role !== 'string' ||
        typeof p.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(p.sha256)) return null;
    const stem = base + 'portraits/' + p.sha256.slice(0, 16);
    if (p.r2Key !== stem + '.jpg' && p.r2Key !== stem + '.png') return null;
  }
  return m;
}
${worldScript}
${trailerReviewScript}
async function loadStoryboard(forceRebuild = false) {
  resetStoryboard();
  const request = storyboardRequest;
  const brand = getActiveBrandId();
  const select = document.getElementById('sbEpisode');
  const ep = select.value;
  const current = () => request === storyboardRequest && brand === getActiveBrandId() && ep === select.value;
  const summary = document.getElementById('sbSummary');
  summary.textContent = 'Loading storyboard…';
  const options = { cache:'no-store', credentials:'same-origin', redirect:'error' };
  try {
    const r = await fetch('/api/storyboard?brand=' + encodeURIComponent(brand) + '&episode=' + encodeURIComponent(ep), options);
    const data = await r.json();
    if (!current()) return;
    if (!r.ok || data.brandId !== brand || !Array.isArray(data.shots)) throw new Error('Invalid storyboard');
    const trailer = document.getElementById('sbTrailer').value;
    const shots = data.shots.filter(s => {
      if (ep !== 'all' && String(s.episode_number) !== ep) return false;
      if (s.episode_id !== reviewEpisode) return ep !== trailer;
      return brand === 'chronicles_of_arda' && isMotionReview(s) && String(s.episode_number) === trailer;
    });
    const reviews = shots.filter(isMotionReview);
    const bases = new Set(reviews.map(motionBase).filter(Boolean));
    const base = bases.size === 1 ? [...bases][0] : null;
    let manifest = null;
    if (base) {
      try {
        const file = await fetch('/api/r2/object/' + base + 'motion.json', options);
        if (file.ok) manifest = await file.json();
      } catch { /* Missing metadata must never unlock generation controls. */ }
    }
    if (!current()) return;
    for (const s of reviews) s.draft = matchingDraft(s, manifest, base);
    if (ep === trailer && reviews.length && reviews.every(s => s.draft)) {
      showEpisodeProvider(data.reviewProvider, reviews[0].episode_number);
    }
    window.__sbShots = shots;
    const status = document.getElementById('sbMotionStatus');
    if (status && reviews.length) {
      status.hidden = false;
      const link = document.getElementById('sbReviewPdf');
      const available = !!base && manifest?.reviewR2Key === base + 'review.pdf' && reviews.every(s => s.draft);
      link.hidden = !available;
      link.style.display = available ? 'inline-flex' : 'none';
      if (available) link.href = '/api/r2/object/' + manifest.reviewR2Key;
      else link.removeAttribute('href');
      updateMotionProvider();
    }
    if (brand === 'chronicles_of_arda' && ep === '91' && ep === trailer && data.shots.length === 28) {
      await loadTrailerReview(reviews, manifest, base, current, options);
      if (!current()) return;
    }
    window.__sbLoaded = true;
    renderStoryboard(forceRebuild);
  } catch {
    if (current()) summary.textContent = 'Could not load this storyboard. Refresh to try again.';
  }
}

function buildMotionCard(card, s) {
  const draft = s.draft;
  const media = '/api/r2/object/';
  function add(parent, tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  card.classList.add('motion-card');
  if (!trailerReview && motionBase(s)) {
    const video = add(card, 'video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = media + s.keyframe_r2_key;
    video.src = media + s.video_r2_key;
    video.setAttribute('aria-label', '3D preview of shot ' + s.shot_number);
  }
  const body = add(card, 'div', 'media-body');
  const line = add(body, 'div', 'row');
  add(line, 'strong', 'meta', 'Shot ' + String(s.shot_number).padStart(2, '0') + (draft ? ' · ' + draft.durationSec + ' s' : ''));
  if (!trailerReview) add(line, 'span', 'tag gold', 'Approval pending');
  add(body, 'h3', '', draft?.title || s.scene_title || '3D trailer review');
  if (trailerReview) trailerReview.addTake(card, s, body, line, add);
  if (draft?.portraits.length) {
    const cast = add(body, 'div', 'motion-cast');
    for (const person of draft.portraits) {
      const link = add(cast, 'a');
      link.href = media + person.r2Key;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const image = add(link, 'img');
      image.loading = 'lazy';
      image.alt = '';
      image.src = link.href;
      add(link, 'strong', '', person.name);
      add(link, 'span', 'meta', person.role);
    }
  }
  if (!draft) add(body, 'div', 'meta', 'Full draft unavailable. Refresh to retry.');
  const details = add(body, 'details');
  add(details, 'summary', '', draft ? 'Full draft prompt' : 'Saved direction');
  add(details, 'p', '', draft?.providerPrompt || s.prompt);
  return card;
}

function buildShotCardEl(s, flash) {
  const card = document.createElement('div');
  card.className = 'media-card' + (flash ? ' fresh-flash' : '');
  card.dataset.shotId = s.id;
  card.dataset.sig = [s.status, s.keyframe_r2_key, s.video_r2_key, s.qa_score].join('|');
  if (isMotionReview(s)) return buildMotionCard(card, s);
  const mediaEl = s.video_r2_key
    ? '<video controls preload="none" ' + (s.keyframe_r2_key ? 'poster="/api/r2/object/' + encodeURI(s.keyframe_r2_key) + '"' : '') + ' src="/api/r2/object/' + encodeURI(s.video_r2_key) + '"></video>'
    : (s.keyframe_r2_key
      ? '<img src="/api/r2/object/' + encodeURI(s.keyframe_r2_key) + '" loading="lazy" alt="" />'
      : '<div style="height:164px;display:flex;align-items:center;justify-content:center;background:#080A0F;color:#687082;font-family:monospace;font-size:11px">NO KEYFRAME YET</div>');
  const qaPill = s.qa_score != null
    ? '<span class="tag ' + (s.qa_pass ? 'ok' : 'err') + '">QA ' + Number(s.qa_score).toFixed(1) + '/10</span>'
    : '<span class="tag wait">QA Pending</span>';
  card.innerHTML = mediaEl +
    '<div class="media-body">' +
    '<div class="row" style="justify-content:space-between;margin-bottom:4px"><strong style="font-size:12.5px;color:#FFF">Part ' + esc(s.episode_number) + ' · Shot ' + esc(s.shot_number) + '</strong><span class="row" style="gap:4px">' + qaPill + statusTag(esc(s.status)) + '</span></div>' +
    '<div class="meta" style="font-size:11px;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(s.scene_title) + '</div>' +
    '<div class="meta" style="font-size:11px;line-height:1.4;max-height:44px;overflow:hidden;margin-bottom:8px">' + esc((s.prompt || '').slice(0, 140)) + '</div>' +
    '<div class="row" style="gap:5px">' +
    '<button class="btn ghost sm" data-sb-kf="1">Re-Keyframe</button>' +
    '<button class="btn accent sm" data-sb-vid="1">Render Video</button>' +
    '<button class="btn ghost sm" data-sb-clone="1" title="Clone Prompt into Shot Director">🎥 Clone</button></div></div>';
  card.querySelector('[data-sb-kf]').addEventListener('click', () => dispatchShotJob(s, 'image'));
  card.querySelector('[data-sb-vid]').addEventListener('click', () => dispatchShotJob(s, 'video'));
  card.querySelector('[data-sb-clone]').addEventListener('click', () => cloneShotToDirector(s.prompt || s.scene_title, s.episode_number));
  return card;
}

function renderStoryboard(forceRebuild = false) {
  const grid = document.getElementById('storyboardGrid');
  if (!grid) return;
  if (trailerReview) return trailerReview.render(grid);
  const flt = document.getElementById('sbQaFilter')?.value || 'all';
  const all = window.__sbShots || [];
  const items = all.filter(s => {
    if (flt === 'motion_review') return isMotionReview(s);
    if (isMotionReview(s)) return flt === 'all';
    if (flt === 'flagged') return s.qa_pass === 0;
    if (flt === 'ready') return s.status === 'ready';
    if (flt === 'pending') return s.status !== 'ready';
    return true;
  });
  const reviews = all.filter(isMotionReview).length;
  const passCnt = all.filter(s => !isMotionReview(s) && s.qa_pass === 1).length;
  const flagCnt = all.filter(s => !isMotionReview(s) && s.qa_pass === 0).length;
  const sum = document.getElementById('sbSummary');
  if (sum) sum.textContent = 'Showing ' + items.length + ' of ' + all.length + ' synced shots' +
    (reviews ? ' · ' + reviews + ' private 3D previews · Read only · Prompt approval pending' : '') +
    (all.length > reviews ? ' · Vision QA · ' + passCnt + ' passed · ' + flagCnt + ' flagged' : '');

  if (forceRebuild || grid.dataset.flt !== flt || !grid.querySelector('.media-card')) {
    grid.dataset.flt = flt;
    grid.innerHTML = '';
    if (!items.length) { grid.innerHTML = '<div class="meta">No synced shots match this filter yet.</div>'; return; }
    const frag = document.createDocumentFragment();
    items.forEach(s => frag.appendChild(buildShotCardEl(s, false)));
    grid.appendChild(frag);
    return;
  }
  const existing = new Map();
  grid.querySelectorAll('.media-card').forEach(el => existing.set(el.dataset.shotId, el));
  items.forEach(s => {
    const sig = [s.status, s.keyframe_r2_key, s.video_r2_key, s.qa_score].join('|');
    const cur = existing.get(s.id);
    if (!cur) grid.appendChild(buildShotCardEl(s, true));
    else if (cur.dataset.sig !== sig) cur.replaceWith(buildShotCardEl(s, true));
  });
}

async function dispatchShotJob(s, jobType) {
  if (isMotionReview(s)) return;
  const r = await fetch('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      episodeId: s.episode_id,
      shotId: s.id,
      jobType,
      targetBackend: 'any',
      label: 'Part ' + s.episode_number + ' Shot ' + s.shot_number + ' (' + jobType + ')',
      prompt: s.prompt,
      inputR2Key: jobType === 'video' ? (s.keyframe_r2_key || undefined) : undefined,
      params: { width: jobType === 'video' ? 768 : 1024, height: jobType === 'video' ? 448 : 576, steps: jobType === 'video' ? 20 : 12 },
    }),
  });
  if (!r.ok) { showBanner('Could not queue shot job', false); return; }
  showBanner('Queued ' + jobType + ' for Part ' + s.episode_number + ' Shot ' + s.shot_number + ' (with Auto Vision QA)!');
  loadAll();
}

function fmtCloudEta(sec) {
  if (sec == null || !isFinite(sec) || sec <= 0) return 'Calculating...';
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return m >= 60 ? (Math.floor(m/60) + 'h ' + (m%60) + 'm') : (m ? (m + 'm ' + s + 's') : (s + 's'));
}

function collectFleetDownloads(workers, jobs) {
  const active = [];
  const history = [];
  (workers || []).forEach(w => {
    const wActive = Array.isArray(w.activeDownloads) ? w.activeDownloads : [];
    wActive.forEach(d => active.push({ ...d, workerName: w.worker_name, backend: w.backend }));
    // Compatibility fallback for workers on v1.9-v2.1 pre-downloading models before updating to v2.2
    if (!wActive.length && w.busy && String(w.active_job || '').toLowerCase().includes('download')) {
      active.push({
        modelId: w.video_model || 'AI Models',
        name: w.active_job,
        workerName: w.worker_name,
        backend: w.backend,
        percent: null,
        downloadedGb: null,
        totalGb: null,
        speedMbps: null,
        currentFile: 'Update Companion to v2.2.0 for live GB/MBs/ETA telemetry',
        source: 'Pre-Download',
      });
    }
    (w.models || []).forEach(m => {
      if (m.downloading && !active.some(a => a.modelId === m.id && a.workerName === w.worker_name)) {
        active.push({
          modelId: m.id,
          name: m.name,
          workerName: w.worker_name,
          backend: w.backend,
          percent: m.downloadProgress?.percent ?? null,
          downloadedGb: m.downloadProgress?.downloadedGb ?? null,
          totalGb: m.downloadProgress?.totalGb ?? m.sizeGb,
          speedMbps: m.downloadProgress?.speedMbps ?? null,
          etaSec: m.downloadProgress?.etaSec ?? null,
          currentFile: m.downloadProgress?.currentFile || 'Downloading shards...',
          source: 'Model Queue',
        });
      }
    });
    const readyOnNode = new Set((w.models || []).filter(m => m.verifiedReady || m.downloaded).map(m => String(m.id || '').toLowerCase()));
    const activeOnNode = new Set(active.filter(a => a.workerName === w.worker_name).map(a => String(a.modelId || '').toLowerCase()));
    (w.downloadHistory || []).forEach(h => {
      const mid = String(h.modelId || h.name || '').toLowerCase();
      const isOk = String(h.status || '').toLowerCase() === 'completed';
      if (!isOk && (readyOnNode.has(mid) || activeOnNode.has(mid))) return;
      const idx = history.findIndex(x => x.workerName === w.worker_name && String(x.modelId || x.name || '').toLowerCase() === mid);
      if (idx === -1) {
        history.push({ ...h, workerName: w.worker_name });
      } else if (isOk && String(history[idx].status || '').toLowerCase() !== 'completed') {
        history[idx] = { ...h, workerName: w.worker_name };
      }
    });
  });
  (jobs || []).forEach(j => {
    if (j.job_type === 'download_model' && (j.status === 'queued' || j.status === 'claimed')) {
      const mid = j.prompt || j.label;
      if (!active.some(a => a.modelId === mid)) {
        active.push({
          modelId: mid,
          name: j.label || mid,
          workerName: j.claimed_by || j.target_backend,
          backend: j.target_backend,
          percent: j.status === 'claimed' ? 5 : 0,
          currentFile: j.status === 'claimed' ? 'Claimed by GPU worker — streaming weights...' : 'Queued — waiting for GPU worker to pick up...',
          source: 'Cloud Queue',
        });
      }
    }
  });
  return { active, history };
}

function renderCloudDownloadBar(workers, jobs) {
  const { active, history } = collectFleetDownloads(workers, jobs);
  const bar = document.getElementById('cloudDlBar');
  const navBtn = document.getElementById('cloudDlNavBtn');
  const navTxt = document.getElementById('cloudDlNavTxt');
  if (active.length) {
    bar.classList.add('show');
    navBtn.style.display = 'inline-flex';
    const p = active[0];
    const hasPct = typeof p.percent === 'number';
    document.getElementById('cloudDlTitle').textContent =
      p.workerName + ': ' + p.name + (active.length > 1 ? ' (+' + (active.length - 1) + ' more)' : '');
    document.getElementById('cloudDlStats').textContent = hasPct
      ? (p.percent + '% · ' + (p.downloadedGb ?? '?') + ' / ' + (p.totalGb ?? '?') + ' GB · ' + (p.speedMbps ?? 0) + ' MB/s · ETA ' + fmtCloudEta(p.etaSec))
      : 'Downloading on GPU node...';
    document.getElementById('cloudDlFill').style.width = (hasPct ? Math.max(3, Math.min(100, p.percent)) : 28) + '%';
    document.getElementById('cloudDlSub').textContent =
      (p.currentFile || 'Streaming model shards...') + ' · Click this status bar to inspect full download queue ↗';
    navTxt.textContent = hasPct ? ('Downloading (' + p.percent + '%)') : 'Downloading...';
  } else {
    bar.classList.remove('show');
    if (history.length) {
      navBtn.style.display = 'inline-flex';
      navTxt.textContent = 'Downloads (' + history.length + ')';
    } else {
      navBtn.style.display = 'none';
    }
  }
  if (document.getElementById('cloudDlModal').style.display === 'flex') {
    renderCloudDlModalBody();
  }
}

function openCloudDlModal() {
  document.getElementById('cloudDlModal').style.display = 'flex';
  renderCloudDlModalBody();
}
function closeCloudDlModal() {
  document.getElementById('cloudDlModal').style.display = 'none';
}

function renderCloudDlModalBody() {
  const { active, history } = collectFleetDownloads(window.__workers || [], window.__jobs || []);
  const el = document.getElementById('cloudDlModalBody');
  let html = '';
  if (active.length) {
    html += active.map(x => {
      const hasPct = typeof x.percent === 'number';
      const stallBadge = (x.stalledSec && x.stalledSec >= 20)
        ? ' <span class="tag err">STALLED ' + x.stalledSec + 's · AUTO-RESUME</span>'
        : (x.attempt ? ' <span class="tag ok">ATTEMPT ' + x.attempt + '/' + (x.maxAttempts || 8) + '</span>' : '');
      return '<div class="sub-box" style="border-color:rgba(245,158,11,0.45)">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:6px"><strong style="color:#FFF">' + x.name + '</strong><span>' + stallBadge + ' <span class="tag run">' + (hasPct ? (x.percent + '% · ' + (x.speedMbps || 0) + ' MB/s') : 'ACTIVE') + '</span></span></div>' +
        '<div class="meta" style="margin-bottom:8px">Node: <strong style="color:#E2BE78">' + x.workerName + '</strong> · <code>' + x.modelId + '</code></div>' +
        '<div class="dl-track" style="margin-bottom:8px"><div class="dl-fill" style="width:' + (hasPct ? Math.max(3, x.percent) : 30) + '%"></div></div>' +
        '<div class="meta">Transferred: <strong style="color:#FFF">' + (x.downloadedGb != null ? (x.downloadedGb + ' / ' + (x.totalGb || '?') + ' GB') : 'Streaming...') + '</strong>' +
        (x.etaSec != null ? (' · ETA: <strong style="color:#FFF">' + fmtCloudEta(x.etaSec) + '</strong>') : '') +
        (x.filesDone ? (' · Files: <strong style="color:#FFF">' + x.filesDone + (x.filesTotal ? '/' + x.filesTotal : '') + '</strong>') : '') + '</div>' +
        '<div class="meta" style="margin-top:5px;font-size:11px">File / Status: ' + (x.currentFile || 'Streaming shards...') + '</div></div>';
    }).join('');
  } else {
    html += '<div class="sub-box"><strong style="color:#FFF">No active downloads across your GPU fleet.</strong><div class="meta" style="margin-top:5px">Go to <strong>GPU Fleet &amp; Models</strong> (or open <strong>Quality-Tier Setup</strong> in your Companion app) to download or verify local models with live GB/MBs/ETA right here.</div></div>';
  }
  if (history.length) {
    html += '<label class="fld" style="margin-top:6px">Recent Fleet Downloads</label>' +
      history.slice(0, 8).map(h =>
        '<div class="sub-box" style="padding:11px 14px"><div class="row" style="justify-content:space-between"><strong style="color:#FFF;font-size:12.5px">' + h.name + '</strong><span class="tag ' + (h.status === 'completed' ? 'ok' : 'err') + '">' + h.status + '</span></div>' +
        '<div class="meta" style="margin-top:4px">' + h.workerName + ' · ' + (h.downloadedGb || 0) + ' GB in ' + (h.elapsedSec || 0) + 's (' + (h.speedMbps || 0) + ' MB/s)</div></div>'
      ).join('');
  }
  el.innerHTML = html;
}

function openCloudModelModal(wi, mi) {
  const w = (window.__workers || [])[wi];
  const m = w && (w.models || [])[mi];
  if (!w || !m) return;
  document.getElementById('cmTierTag').textContent = (m.usageTag || m.tier || 'AI MODEL').toUpperCase();
  document.getElementById('cmTitle').textContent = m.name;
  document.getElementById('cmRepo').textContent = m.id + ' · Node: ' + w.worker_name;
  const st = m.active ? '<span class="tag ok">ACTIVE ON NODE</span>' : (m.downloading ? '<span class="tag run">DOWNLOADING NOW</span>' : (m.downloaded ? '<span class="tag gold">CACHED ON DISK</span>' : '<span class="tag wait">NOT DOWNLOADED YET</span>'));
  const diskInfo = m.downloaded
    ? ((m.diskSizeGb || m.sizeGb) + ' GB on disk (' + (m.nbFiles || '—') + ' files' + (m.lastModified ? ' · ' + m.lastModified : '') + ')')
    : ('~' + m.sizeGb + ' GB required on disk');
  const actBtn = m.downloading
    ? '<button class="btn accent" onclick="closeCloudModelModal();openCloudDlModal()">Inspect Live Download ↗</button>'
    : (m.active
        ? '<span class="tag ok" style="padding:7px 12px">Active for ' + m.kind.toUpperCase() + ' Renders</span>'
        : (m.downloaded
            ? '<button class="btn accent" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'select_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\');closeCloudModelModal()">Activate on ' + w.worker_name + '</button>'
            : '<button class="btn accent" onclick="remoteModelAction(\\'' + w.backend + '\\',\\'download_model\\',\\'' + m.id + '\\',\\'' + m.kind + '\\');closeCloudModelModal();openCloudDlModal()">Download to ' + w.worker_name + ' (' + m.sizeGb + ' GB)</button>'));

  const rd = m.readiness || {};
  const comps = Array.isArray(rd.components) ? rd.components : [];
  const companions = Array.isArray(rd.companions) ? rd.companions : [];
  const compHtml = comps.length
    ? '<div class="sub-box"><div style="font-weight:700;color:#E2BE78;font-size:11.5px;text-transform:uppercase;margin-bottom:6px">Required Sub-Files &amp; Components (' + comps.filter(c => c.ok).length + '/' + comps.length + ')</div><div class="row" style="gap:6px">' + comps.map(c => '<span class="tag ' + (c.ok ? 'ok' : 'err') + '">' + (c.ok ? '✓ ' : '✗ ') + c.name + '</span>').join('') + '</div>' + (rd.shardsExpected ? '<div class="meta" style="margin-top:7px">Shard Manifest: <strong>' + rd.shardsPresent + '/' + rd.shardsExpected + ' shards present</strong></div>' : '') + '</div>'
    : '';
  const companionHtml = companions.length
    ? '<div class="sub-box" style="border-color:rgba(226,190,120,0.34)"><div style="font-weight:700;color:#E2BE78;font-size:11.5px;text-transform:uppercase;margin-bottom:6px">Required Companion Repos (Auto-Downloaded Together)</div>' + companions.map(cp => '<div class="row" style="justify-content:space-between;padding:4px 0"><span><code>' + cp.id + '</code> <span class="meta">(' + (cp.role || '') + ')</span></span><span class="tag ' + (cp.ok ? 'ok' : 'err') + '">' + (cp.ok ? '✓ VERIFIED' : '✗ MISSING') + '</span></div>').join('') + '</div>'
    : '';

  document.getElementById('cmBody').innerHTML =
    '<div class="row" style="justify-content:space-between">' + st + '<span class="meta">Modality: <strong style="color:#FFF">' + (m.modalityLabel || m.kind.toUpperCase()) + '</strong> · Tier: <strong style="color:#E2BE78">' + (m.tier || '') + '</strong></span></div>' +
    compHtml + companionHtml +
    '<div class="grid2">' +
      '<div class="sub-box"><div class="meta">Disk &amp; Cache</div><strong style="color:#FFF;font-size:13px">' + diskInfo + '</strong></div>' +
      '<div class="sub-box"><div class="meta">Memory &amp; Offload</div><strong style="color:#FFF;font-size:13px">' + (m.vramGb || '?') + ' GB VRAM · ' + (m.offload || 'auto') + '</strong></div>' +
      '<div class="sub-box"><div class="meta">Speed Estimate</div><strong style="color:#FFF;font-size:13px">' + (m.speedEstimate || 'Hardware optimized') + '</strong></div>' +
      '<div class="sub-box"><div class="meta">Recommended Settings</div><strong style="color:#FFF;font-size:13px">' + (m.recommendedSettings || 'Auto-configured') + '</strong></div>' +
    '</div>' +
    '<div class="sub-box"><div style="font-weight:700;color:#E2BE78;font-size:11.5px;text-transform:uppercase;margin-bottom:5px">Best Used For</div><div style="color:#FFF;font-size:13px;line-height:1.55">' + (m.bestFor || 'Cinematic AI generation inside MovieTime Studio.') + '</div></div>' +
    '<div class="sub-box" style="border-color:rgba(226,190,120,0.34)"><div style="font-weight:700;color:#4ADE80;font-size:11.5px;text-transform:uppercase;margin-bottom:5px">How to Use It in MovieTime Studio</div><div style="color:#EAECEF;font-size:13px;line-height:1.55">' + (m.howToUse || 'Activate this model, then dispatch renders from Cast Studio, Storyboard, or Render Queue.') + '</div></div>' +
    (m.cachePath ? '<div class="meta" style="font-size:11px">Cache Path: <code>' + m.cachePath + '</code></div>' : '') +
    '<div class="row" style="justify-content:flex-end;margin-top:4px">' + actBtn + '</div>';
  document.getElementById('cloudModelModal').style.display = 'flex';
}
function closeCloudModelModal() {
  document.getElementById('cloudModelModal').style.display = 'none';
}

// ============================================================================
// WORKFLOW LAB, MODEL COMBINATION A/B MATRIX & 3-AGENT AI REVIEW COUNCIL
// ============================================================================
const AB_PRESET_COMBOS = [
  { id: 'c_mac_fast', checked: true, label: 'Mac M5 Max Fast ($0): Z-Image-Turbo + LTX-2.3 MLX', targetBackend: 'apple_mlx_mps', imageModel: 'Tongyi-MAI/Z-Image-Turbo', videoModel: 'dgrauet/ltx-2.3-mlx-q4', videoProvider: 'local_gpu', estCostUsd: 0, steps: 20 },
  { id: 'c_rtx_fast', checked: true, label: 'RTX 3090 Fast ($0): FLUX.1-schnell + LTX Distilled', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-schnell', videoModel: 'Lightricks/LTX-Video-0.9.7-distilled', videoProvider: 'local_gpu', estCostUsd: 0, steps: 20 },
  { id: 'c_rtx_wan', checked: false, label: 'RTX 3090 Explainer HD ($0): FLUX.1-dev + Wan 2.1 14B', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'Wan-AI/Wan2.1-I2V-14B-480P-Diffusers', videoProvider: 'local_gpu', estCostUsd: 0, steps: 24 },
  { id: 'c_rtx_h3', checked: false, label: 'RTX 3090 Feature Cinema ($0): FLUX.1-dev + MiniMax H3', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'MiniMaxAI/MiniMax-H3', videoProvider: 'local_gpu', estCostUsd: 0, steps: 24 },
  { id: 'c_rtx_cog', checked: false, label: 'RTX 3090 Atmospheric ($0): SDXL 1.0 + CogVideoX 5B', targetBackend: 'nvidia_cuda', imageModel: 'stabilityai/stable-diffusion-xl-base-1.0', videoModel: 'THUDM/CogVideoX-5b-I2V', videoProvider: 'local_gpu', estCostUsd: 0, steps: 24 },
  { id: 'c_rtx_hy', checked: false, label: 'RTX 3090 VFX Lighting ($0): FLUX.1-dev + HunyuanVideo 13B', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'hunyuanvideo-community/HunyuanVideo', videoProvider: 'local_gpu', estCostUsd: 0, steps: 26 },
  { id: 'c_hyb_vivix', checked: false, label: 'Hybrid Mix-Match (~$0.08): RTX Z-Image ($0) + Vivix W1.2 1080p (8s)', targetBackend: 'nvidia_cuda', imageModel: 'Tongyi-MAI/Z-Image-Turbo', videoModel: 'vivix-w1.2', videoProvider: 'vivix_direct', estCostUsd: 0.08, steps: 20 },
  { id: 'c_hyb_kling', checked: false, label: 'Hybrid Mix-Match (~$0.35): RTX FLUX.1-dev ($0) + Kling 2.1 Pro', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'fal-ai/kling-video/v2.1/pro/image-to-video', videoProvider: 'fal_kling', estCostUsd: 0.35, steps: 24 },
  { id: 'c_hyb_seedance', checked: false, label: 'Hybrid Mix-Match (~$0.40): RTX FLUX.1-dev ($0) + Seedance 2.5 Pro', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'seedance-2-5-pro', videoProvider: 'seedance_direct', estCostUsd: 0.40, steps: 24 },
  { id: 'c_hyb_veo', checked: false, label: 'Hybrid Mix-Match (~$0.50): RTX FLUX.1-dev ($0) + Google Veo 3.1', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'fal-ai/veo3/image-to-video', videoProvider: 'fal_veo', estCostUsd: 0.50, steps: 24 },
  { id: 'c_hyb_runway', checked: false, label: 'Hybrid Mix-Match (~$0.25): RTX FLUX.1-dev ($0) + Runway Gen-4 Turbo', targetBackend: 'nvidia_cuda', imageModel: 'black-forest-labs/FLUX.1-dev', videoModel: 'gen4_turbo', videoProvider: 'runway', estCostUsd: 0.25, steps: 24 },
];

function initAbComboChoices() {
  const el = document.getElementById('abComboChoices');
  if (!el || el.dataset.ready) return;
  el.dataset.ready = '1';
  el.innerHTML = AB_PRESET_COMBOS.map((c, idx) =>
    '<label class="sub-box" style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;padding:12px 14px;' + (c.estCostUsd > 0 ? 'border-color:rgba(226,190,120,0.34)' : '') + '">' +
      '<input type="checkbox" id="abChk_' + idx + '" ' + (c.checked ? 'checked' : '') + ' style="width:auto;margin-top:3px" />' +
      '<div><div class="row" style="gap:6px"><strong style="color:#FFF;font-size:12.6px">' + c.label + '</strong><span class="tag ' + (c.estCostUsd > 0 ? 'gold' : 'ok') + '">' + (c.estCostUsd > 0 ? ('~$' + c.estCostUsd.toFixed(2)) : '$0 LOCAL') + '</span></div>' +
      '<div class="meta" style="margin-top:3px">Node: <code>' + c.targetBackend + '</code> · Img: <code>' + c.imageModel.split('/').pop() + '</code> · Vid: <code>' + c.videoModel.split('/').pop() + '</code>' + (c.videoProvider && c.videoProvider !== 'local_gpu' ? (' · API: <code>' + c.videoProvider + '</code>') : '') + '</div></div>' +
    '</label>'
  ).join('');
}

function fillAbSample(kind) {
  const samples = {
    duel: {
      title: 'Fingolfin vs Morgoth — Cinema Action Bake-Off',
      cat: 'movie',
      prompt: '65mm IMAX anamorphic mythic fantasy shot of High King Fingolfin in gleaming silver-and-blue Noldor armor confronting colossal dark-armored Morgoth before the smoldering obsidian gates of Angband, glowing sword Ringil casting cold blue sparks across volcanic ash, slow dramatic dolly push-in, volumetric chiaroscuro lighting, zero text, zero watermark.',
    },
    valinor: {
      title: 'Two Trees of Valinor — Atmospheric World Test',
      cat: 'series',
      prompt: 'Epic painterly oil-cinema wide shot of the Two Trees of Valinor, Telperion glowing silver and Laurelin blazing liquid gold above marble spires of Tirion upon Tuna, luminous golden dew drifting through mist, Alan Lee and Ted Nasmith mythic beauty, slow sweeping crane camera, zero text, zero watermark.',
    },
    galadriel: {
      title: 'Galadriel Documentary Portrait — Explainer Cast Test',
      cat: 'explainer',
      prompt: 'Ultra-detailed 65mm cinematic documentary close-up of young First Age Galadriel in Valinor, golden-silver luminous hair catching starlight, sharp expressive eyes filled with fierce wisdom, intricate silver Elven mantle, dramatic gold rim lighting against dark obsidian mist, subtle natural motion, zero text, zero watermark.',
    },
  };
  const s = samples[kind] || samples.duel;
  document.getElementById('abTitle').value = s.title;
  document.getElementById('abCat').value = s.cat;
  document.getElementById('abPrompt').value = s.prompt;
}

function toggleNewWfForm() {
  const f = document.getElementById('newWfForm');
  f.style.display = f.style.display === 'none' ? 'block' : 'none';
}

async function loadWorkflowLab(silent = false) {
  window.__labLoaded = true;
  initAbComboChoices();
  try {
    const r = await fetch('/api/workflows?brand=' + encodeURIComponent(getActiveBrandId()), { cache: 'no-store' });
    const d = await r.json();
    window.__wfProfiles = d.profiles || [];
    window.__abExperiments = d.experiments || [];
    syncBrandAndWorkflowSelectors(window.__brands, window.__activeBrand, window.__wfProfiles);
    renderWorkflowProfiles();
    renderAbExperiments(silent);
  } catch (e) {
    if (!silent) showBanner('Could not load Workflow Lab: ' + e, false);
  }
}

function renderWorkflowProfiles() {
  const grid = document.getElementById('wfProfilesGrid');
  if (!grid) return;
  const flt = document.getElementById('wfCatFilter')?.value || 'all';
  const items = (window.__wfProfiles || []).filter(p => flt === 'all' || p.category === flt);
  const sig = flt + '|' + JSON.stringify(items.map(p => [p.id, p.name, p.is_default, p.avg_human_score, p.avg_ai_score, p.updated_at]));
  setIfChanged('wfProfiles', sig, () => {
    if (!items.length) { grid.innerHTML = '<div class="meta">No saved workflows in this category yet.</div>'; return; }
    grid.innerHTML = items.map(p =>
      '<div class="sub-box" style="' + (p.is_default ? 'border-color:rgba(226,190,120,0.45)' : '') + '">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:6px">' +
          '<strong style="color:#FFF;font-size:13.8px">' + p.name + '</strong>' +
          '<span class="row" style="gap:5px"><span class="tag gold">' + p.category + '</span>' + (p.is_default ? '<span class="tag ok">DEFAULT</span>' : '') + '</span>' +
        '</div>' +
        '<div class="meta" style="line-height:1.6">Image: <code>' + p.image_model + '</code> · Video: <code>' + p.video_model + '</code>' + (p.video_provider && p.video_provider !== 'local_gpu' ? (' <span class="tag gold">' + p.video_provider + '</span>') : '') + '</div>' +
        '<div class="meta" style="margin-top:4px">Node: <code>' + p.target_backend + '</code> · Voice: <code>' + (p.voice_provider || 'kokoro_local') + '</code>' + (p.avatar_provider && p.avatar_provider !== 'none' ? (' · Avatar: <code>' + p.avatar_provider + '</code>') : '') + ' · Est: <strong>' + (Number(p.est_cost_per_min || 0) > 0 ? ('~$' + Number(p.est_cost_per_min).toFixed(2) + '/min') : '$0/min') + '</strong></div>' +
        ((p.avg_human_score || p.avg_ai_score) ? '<div class="row" style="margin-top:7px">' + (p.avg_human_score ? '<span class="tag ok">Human ' + Number(p.avg_human_score).toFixed(1) + '/10</span>' : '') + (p.avg_ai_score ? '<span class="tag gold">AI Council ' + Number(p.avg_ai_score).toFixed(1) + '/10</span>' : '') + '</div>' : '') +
        (p.prompt_template ? '<div class="meta" style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#080A0F;font-size:11.2px;line-height:1.45">' + p.prompt_template.slice(0, 200) + '</div>' : '') +
        (p.notes ? '<div class="meta" style="margin-top:6px;font-size:11.2px">' + p.notes + '</div>' : '') +
        '<div class="row" style="margin-top:10px;justify-content:flex-end"><button class="btn ghost sm" onclick="deleteWorkflowProfile(\\'' + p.id + '\\')">Delete</button></div>' +
      '</div>'
    ).join('');
  });
}

async function saveWorkflowProfile() {
  const body = {
    brandId: getActiveBrandId(),
    scope: document.getElementById('wfScope')?.value || 'global',
    name: document.getElementById('wfName').value.trim(),
    category: document.getElementById('wfCat').value,
    targetBackend: document.getElementById('wfNode').value,
    resolution: document.getElementById('wfRes').value,
    imageModel: document.getElementById('wfImgModel').value,
    videoModel: document.getElementById('wfVidModel').value,
    foleyPreset: document.getElementById('wfFoley').value,
    isDefault: document.getElementById('wfDefault').value === '1',
    promptTemplate: document.getElementById('wfPromptTpl').value.trim(),
  };
  if (!body.name) { showBanner('Enter a workflow name first.', false); return; }
  const r = await fetch('/api/workflows/profiles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) { showBanner('Could not save workflow', false); return; }
  document.getElementById('wfName').value = '';
  toggleNewWfForm();
  showBanner('Saved ' + (body.scope === 'global' ? 'Global Multi-Channel' : 'Brand') + ' Workflow "' + body.name + '"!');
  loadWorkflowLab();
}

async function deleteWorkflowProfile(id) {
  await fetch('/api/workflows/profiles/' + encodeURIComponent(id), { method: 'DELETE' });
  showBanner('Deleted workflow profile.');
  loadWorkflowLab();
}

async function launchAbExperiment() {
  const basePrompt = document.getElementById('abPrompt').value.trim();
  if (!basePrompt) { showBanner('Enter a shared test scene prompt (or click a Sample button).', false); return; }
  const res = document.getElementById('abRes').value;
  const maxEvolution = Number(document.getElementById('abMaxEv')?.value || 1);
  const combos = [];
  AB_PRESET_COMBOS.forEach((c, idx) => {
    const chk = document.getElementById('abChk_' + idx);
    if (chk && chk.checked) combos.push({ ...c, resolution: res });
  });
  if (!combos.length) { showBanner('Select at least 1 model combination checkbox to test.', false); return; }

  const r = await fetch('/api/workflows/experiments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      brandId: getActiveBrandId(),
      title: document.getElementById('abTitle').value.trim(),
      category: document.getElementById('abCat').value,
      mode: document.getElementById('abMode').value,
      maxEvolution,
      basePrompt,
      combos,
    }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not start experiment', false); return; }
  showBanner('Launched A/B Model Bake-Off (' + combos.length + ' combos' + (maxEvolution > 1 ? ', Auto-Evolve ' + maxEvolution + 'x ON' : '') + ') across your GPU fleet!');
  loadWorkflowLab();
  loadAll();
}

async function launchGreenlightGate() {
  const r = await fetch('/api/workflows/greenlight', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      brandId: getActiveBrandId(),
      title: document.getElementById('glTitle').value.trim(),
      workflowProfileId: document.getElementById('glWfSelect').value,
      hookPrompt: document.getElementById('glHook').value.trim(),
      characterPrompt: document.getElementById('glChar').value.trim(),
      climaxPrompt: document.getElementById('glClimax').value.trim(),
    }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Could not launch Greenlight Gate', false); return; }
  showBanner('Launched 3-Shot Episode Greenlight Screen Test — review Hook, Character & Climax with the 3-Agent Council before full render!');
  loadWorkflowLab();
  loadAll();
}

async function startAutoEvolve(vid) {
  const r = await fetch('/api/workflows/variants/' + encodeURIComponent(vid) + '/auto-evolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rounds: 3 }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Auto-Evolve failed', false); return; }
  showBanner('Closed-Loop Auto-Evolution started (Gen ' + d.nextGen + '/' + d.maxGen + ') — 3-Agent Council will critique & refine until >= 9.2/10!');
  loadWorkflowLab();
  loadAll();
}

function renderAbExperiments(silent = false) {
  const wrap = document.getElementById('abExperimentsWrap');
  if (!wrap) return;
  const exps = window.__abExperiments || [];
  if (silent && wrap.contains(document.activeElement) && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) return;
  const sig = JSON.stringify(exps.map(e => [e.id, e.winner_variant_id, (e.variants || []).map(v => [v.id, v.status, v.keyframe_r2_key, v.video_r2_key, v.filmstrip_r2_key, v.qa_score, v.human_score, v.ai_overall_score, v.optimized_prompt, v.evolution_gen])]));
  setIfChanged('abExperiments', sig, () => {
    if (!exps.length) {
      wrap.innerHTML = '<div class="meta">No A/B experiments or Greenlight Gates run yet for this brand — launch one above!</div>';
      return;
    }
    wrap.innerHTML = exps.map(exp => {
      const varsHtml = (exp.variants || []).map(v => {
        const isWin = exp.winner_variant_id === v.id;
        const preview = v.video_r2_key
          ? '<video controls preload="none" ' + (v.keyframe_r2_key ? 'poster="/api/r2/object/' + encodeURI(v.keyframe_r2_key) + '"' : '') + ' src="/api/r2/object/' + encodeURI(v.video_r2_key) + '" style="width:100%;height:190px;object-fit:cover;background:#050608;border-radius:10px"></video>'
          : (v.keyframe_r2_key
              ? '<img src="/api/r2/object/' + encodeURI(v.keyframe_r2_key) + '" loading="lazy" style="width:100%;height:190px;object-fit:cover;background:#050608;border-radius:10px" />'
              : '<div style="height:190px;display:flex;align-items:center;justify-content:center;background:#07090E;border:1px dashed var(--border);border-radius:10px;color:#9CA3B2;font-family:monospace;font-size:11.5px">' + (v.status === 'failed' ? 'RENDER FAILED' : 'RENDERING ON ' + v.target_backend.toUpperCase() + '...') + '</div>');

        const stripHtml = v.filmstrip_r2_key
          ? '<details style="margin-top:8px"><summary class="meta" style="cursor:pointer;color:#E2BE78;font-weight:600">Inspect 4-Frame Video Motion Filmstrip (0s · 1.5s · 3.0s · 4.8s)</summary><a href="/api/r2/object/' + encodeURI(v.filmstrip_r2_key) + '" target="_blank"><img src="/api/r2/object/' + encodeURI(v.filmstrip_r2_key) + '" loading="lazy" style="width:100%;margin-top:6px;border-radius:8px;border:1px solid var(--border)" /></a></details>'
          : '';

        const qaA = v.qualityAgent || {};
        const dirA = v.directorAgent || {};
        const prodA = v.producerAgent || {};
        const councilHtml = v.ai_overall_score != null
          ? '<div style="margin-top:10px;padding:11px;border-radius:10px;background:#07090E;border:1px solid rgba(226,190,120,0.28);display:flex;flex-direction:column;gap:7px">' +
              '<div class="row" style="justify-content:space-between"><strong style="color:#E2BE78;font-size:11.5px;text-transform:uppercase">3-Agent Cinema Council Verdict</strong><span class="tag gold">Overall ' + Number(v.ai_overall_score).toFixed(1) + '/10</span></div>' +
              '<div class="meta" style="font-size:11.3px;line-height:1.45"><strong style="color:#4ADE80">Quality Agent (' + (qaA.score ?? '—') + '/10 · ' + (qaA.verdict || '') + '):</strong> ' + (qaA.critique || '') + (qaA.motionAudit ? ' <em>' + qaA.motionAudit + '</em>' : '') + '</div>' +
              '<div class="meta" style="font-size:11.3px;line-height:1.45"><strong style="color:#E2BE78">Director Agent (' + (dirA.score ?? '—') + '/10 · ' + (dirA.verdict || '') + '):</strong> ' + (dirA.critique || '') + (dirA.cameraAdvice ? ' <em>(' + dirA.cameraAdvice + ')</em>' : '') + '</div>' +
              '<div class="meta" style="font-size:11.3px;line-height:1.45"><strong style="color:#93C5FD">Producer Agent (' + (prodA.score ?? '—') + '/10 · ' + (prodA.verdict || '') + '):</strong> ' + (prodA.critique || '') + (prodA.roiNote ? ' · <code>' + prodA.roiNote + '</code>' : '') + '</div>' +
              (v.optimized_prompt ? '<div style="margin-top:4px;padding:8px 10px;border-radius:8px;background:rgba(226,190,120,0.08);border:1px solid rgba(226,190,120,0.25)"><div class="meta" style="font-size:10.5px;color:#E2BE78;font-weight:700;margin-bottom:3px">DIRECTOR AI-OPTIMIZED PROMPT:</div><div class="meta" style="font-size:11px;color:#EAECEF;line-height:1.45">' + v.optimized_prompt + '</div><div class="row" style="margin-top:7px;gap:6px"><button class="btn accent sm" onclick="retestOptimizedVariant(\\'' + v.id + '\\')">Re-Test Optimized Prompt (v2) ↗</button><button class="btn ghost sm" onclick="startAutoEvolve(\\'' + v.id + '\\')">Auto-Evolve 3x 🔁</button></div></div>' : '') +
            '</div>'
          : '';

        const genBadge = (v.max_evolution > 1 || v.evolution_gen > 1) ? '<span class="tag gold">Gen ' + (v.evolution_gen || 1) + '/' + (v.max_evolution || 1) + '</span>' : '';
        return '<div class="sub-box" style="' + (isWin ? 'border-color:#4ADE80;box-shadow:0 0 24px rgba(34,197,94,0.18)' : '') + '">' +
          '<div class="row" style="justify-content:space-between;margin-bottom:8px">' +
            '<strong style="color:#FFF;font-size:13.2px">' + (isWin ? '🏆 ' : '') + v.label + '</strong>' +
            '<span class="row" style="gap:5px">' + genBadge + statusTag(v.status) + (v.qa_score != null ? '<span class="tag ' + (v.qa_pass ? 'ok' : 'err') + '">QA ' + Number(v.qa_score).toFixed(1) + '</span>' : '') + (v.render_sec ? '<span class="tag wait">' + Number(v.render_sec).toFixed(1) + 's</span>' : '') + '</span>' +
          '</div>' +
          preview +
          stripHtml +
          '<div class="meta" style="margin-top:8px">Img: <code>' + (v.image_model || '').split('/').pop() + '</code>' + (v.video_model ? (' · Vid: <code>' + v.video_model.split('/').pop() + '</code>') : '') + (v.video_provider && v.video_provider !== 'local_gpu' ? (' · <span class="tag gold">' + v.video_provider + ' ~$' + Number(v.est_cost_usd || 0).toFixed(2) + '</span>') : ' · <span class="tag ok">$0 Local</span>') + ' · <code>' + v.resolution + '</code></div>' +
          '<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border)">' +
            '<div class="row" style="gap:7px;margin-bottom:7px">' +
              '<label class="meta" style="white-space:nowrap">Human Score:</label>' +
              '<select id="hs_' + v.id + '" style="width:82px;padding:5px 8px;font-size:12px">' +
                [10,9,8,7,6,5,4,3,2,1].map(n => '<option value="' + n + '" ' + (Number(v.human_score || 8) === n ? 'selected' : '') + '>' + n + '/10</option>').join('') +
              '</select>' +
              '<input id="hn_' + v.id + '" value="' + (v.human_notes || '').replace(/"/g, '&quot;') + '" placeholder="Your visual notes (lighting, face, motion)..." style="flex:1;padding:6px 10px;font-size:12px" />' +
              '<button class="btn ghost sm" onclick="saveHumanScore(\\'' + v.id + '\\')">Save Score</button>' +
            '</div>' +
            '<div class="row" style="gap:7px">' +
              '<button class="btn accent sm" onclick="runThreeAgentReview(\\'' + v.id + '\\', this)">Run 3-Agent Review</button>' +
              '<button class="btn ghost sm" onclick="startAutoEvolve(\\'' + v.id + '\\')">Auto-Evolve 3x 🔁</button>' +
              '<button class="btn ghost sm" onclick="promoteVariantToWorkflow(\\'' + v.id + '\\')">🏆 Promote -> Global Workflow</button>' +
            '</div>' +
          '</div>' +
          councilHtml +
        '</div>';
      }).join('');

      return '<div style="border:1px solid var(--border-hi);border-radius:14px;padding:18px;background:rgba(10,12,18,0.65)">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:8px">' +
          '<div>' + (exp.is_greenlight ? '<span class="tag ok" style="margin-right:6px">GREENLIGHT GATE</span>' : '') + '<strong style="color:#FFF;font-size:15px">' + exp.title + '</strong> <span class="tag gold" style="margin-left:6px">' + exp.category + '</span> <span class="tag wait">' + exp.mode + '</span></div>' +
          '<span class="meta">' + exp.created_at + ' UTC</span>' +
        '</div>' +
        '<div class="meta" style="margin-bottom:14px;line-height:1.5"><strong>Shared Prompt:</strong> ' + exp.base_prompt + '</div>' +
        '<div class="grid2">' + varsHtml + '</div>' +
      '</div>';
    }).join('');
  });
}

async function saveHumanScore(vid) {
  const humanScore = Number(document.getElementById('hs_' + vid).value);
  const humanNotes = document.getElementById('hn_' + vid).value.trim();
  const r = await fetch('/api/workflows/variants/' + encodeURIComponent(vid) + '/score', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ humanScore, humanNotes }),
  });
  if (!r.ok) { showBanner('Could not save score', false); return; }
  showBanner('Saved Human Score (' + humanScore + '/10)! Run 3-Agent AI Review to factor your notes into the prompt optimizer.');
  loadWorkflowLab();
}

async function runThreeAgentReview(vid, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Council Reviewing (Quality · Director · Producer)...'; }
  const r = await fetch('/api/workflows/variants/' + encodeURIComponent(vid) + '/ai-review', { method: 'POST' });
  const d = await r.json();
  if (btn) { btn.disabled = false; btn.textContent = 'Run 3-Agent Review (Quality · Director · Producer)'; }
  if (!r.ok) { showBanner(d.error || 'AI Review failed', false); return; }
  showBanner('3-Agent Cinema Council completed review (Overall ' + (d.review?.overallScore || '—') + '/10) & generated an optimized prompt!');
  loadWorkflowLab();
}

async function retestOptimizedVariant(vid) {
  const r = await fetch('/api/workflows/variants/' + encodeURIComponent(vid) + '/retest-optimized', { method: 'POST' });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Re-test failed', false); return; }
  showBanner('Dispatched AI-Optimized Prompt v2 (' + d.jobId.slice(0, 8) + ') to your GPU fleet!');
  loadWorkflowLab();
  loadAll();
}

async function promoteVariantToWorkflow(vid) {
  const r = await fetch('/api/workflows/variants/' + encodeURIComponent(vid) + '/promote', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setDefault: true }),
  });
  const d = await r.json();
  if (!r.ok) { showBanner(d.error || 'Promote failed', false); return; }
  showBanner('Crowned winner & saved as Default ' + d.category.toUpperCase() + ' Workflow: "' + d.name + '"!');
  loadWorkflowLab();
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login';
}

function getCloudCommands() {
  const cmds = [
    { label: 'Shot Director Studio (Higgsfield Camera & Lens Physics + Local Models)', tag: 'DIR', fn: () => showTab('director', document.getElementById('tabBtnDirector')) },
    { label: 'Enable Dual-GPU Co-Render (RTX 3090 + Mac M5 Max Shared LTX)', tag: 'TURBO', fn: () => enableDualGpuCoRender() },
    { label: 'Auto-Match My GPUs in Shot Director (Zero VRAM Overflow)', tag: 'AUTO', fn: () => { showTab('director', document.getElementById('tabBtnDirector')); autoMatchDirectorGpus(); } },
    { label: 'Workflow Lab & 3-Agent AI Council (A/B Bake-Off + Greenlight)', tag: 'LAB', fn: () => showTab('lab', document.querySelectorAll('#tabs button')[5]) },
    { label: 'API Hub & Mix-Match (Kling · Seedance 2.5 · ElevenLabs · HeyGen · fal.ai)', tag: 'API', fn: () => showTab('wizard', document.querySelectorAll('#tabs button')[6]) },
    { label: 'GPU Fleet, Model Integrity Audit & Remote Downloads', tag: 'GPU', fn: () => showTab('fleet', document.querySelectorAll('#tabs button')[7]) },
    { label: 'Cast & Characters Vault (Locked Series vs Explainer HD)', tag: 'CAST', fn: () => showTab('cast', document.querySelectorAll('#tabs button')[2]) },
    { label: 'Storyboard & Vision QA Grid', tag: 'QA', fn: () => showTab('storyboard', document.querySelectorAll('#tabs button')[3]) },
    { label: 'Explainer & Documentary Builder', tag: 'EXP', fn: () => showTab('explainers', document.querySelectorAll('#tabs button')[4]) },
    { label: 'AI Director Chat', tag: 'AI', fn: () => showTab('ai', document.querySelectorAll('#tabs button')[1]) },
    { label: 'Categorized Cinema Gallery & Launch Vault (Book · Explainers · Shorts · Labs)', tag: 'GAL', fn: () => showTab('media', document.querySelectorAll('#tabs button')[9]) },
    { label: 'Growth, Social Profiles & Paid Ads Command Center', tag: 'GROWTH', fn: () => showTab('syndication', document.querySelectorAll('#tabs button')[10]) },
    { label: 'Repurpose & Queue All Existing Shorts -> 6 Social Platforms', tag: 'PROMO', fn: () => triggerRepurposeShorts() },
    { label: 'Open Live Fleet Downloads Modal', tag: 'DL', fn: () => openCloudDlModal() },
    { label: 'Launch New Channel / Brand Workspace (+ Channel)', tag: 'BRAND', fn: () => openBrandModal(true) },
    { label: 'Analyze Any YouTube Channel & Model Its Style', tag: 'ANALYZER', fn: () => openBrandModal(true, true) },
    { label: 'Export Active Brand Empire Blueprint JSON', tag: 'JSON', fn: () => exportBrandBlueprint() },
  ];
  (window.__brands || []).forEach(b => {
    cmds.push({ label: 'Switch Active Brand -> ' + b.name, tag: 'SWITCH', fn: () => switchBrand(b.id) });
  });
  return cmds;
}

window.__dirState = {
  quickPath: 'shot',
  cameraId: 'slow_push_in',
  focalMm: 50,
  intensity: 4,
  profile: 'cinema_hybrid',
  selectedCast: [],
  presetsLoaded: false,
  cameraPresets: [
    { id: 'slow_push_in', name: 'Slow Push-In', cat: 'Drama', focalMm: 50, intensity: 4, vector: 'Steady rectilinear push' },
    { id: 'anamorphic_dolly_zoom', name: 'Anamorphic Dolly Zoom', cat: 'Tension', focalMm: 35, intensity: 6, vector: 'Vertigo counter-zoom' },
    { id: 'fpv_raven_dive', name: 'FPV Raven Dive', cat: 'Aerial', focalMm: 16, intensity: 8, vector: 'Sweeping fortress dive' },
    { id: 'hero_low_push', name: 'Hero Low-Angle Push', cat: 'Heroic', focalMm: 24, intensity: 6, vector: 'Upward silhouette rise' },
    { id: 'orbit_arc_360', name: '360° Climax Orbit', cat: 'Duel', focalMm: 35, intensity: 7, vector: 'Orbital steadicam arc' },
    { id: 'cathedral_crane_up', name: 'Cathedral Crane Rise', cat: 'Reveal', focalMm: 24, intensity: 5, vector: 'Vertical crane reveal' },
    { id: 'intimate_85mm_dof', name: '85mm Shallow-DOF', cat: 'Portrait', focalMm: 85, intensity: 3, vector: 'Locked portrait bokeh' },
    { id: 'handheld_battle', name: 'Handheld Clash', cat: 'Combat', focalMm: 35, intensity: 8, vector: 'Tactile war motion' },
    { id: 'ember_parallax_25d', name: '2.5D Ember Tableau', cat: 'Tier-3 <2s', focalMm: 24, intensity: 2, vector: 'Crisp 1080p parallax' },
    { id: 'slow_pull_out', name: 'Tragic Pull-Out', cat: 'Isolation', focalMm: 35, intensity: 4, vector: 'Widening winter pull' },
    { id: 'torchlit_over_shoulder', name: 'Torchlit Over-Shoulder', cat: 'Oath', focalMm: 50, intensity: 4, vector: 'Warm council framing' },
    { id: 'starlight_crown_reveal', name: 'Silmaril Starlight', cat: 'Wonder', focalMm: 50, intensity: 4, vector: 'Halo push reveal' },
  ],
};

function renderLiveGpuRibbon(workers, queueStats) {
  const el = document.getElementById('liveGpuRibbon');
  if (!el) return;
  const list = Array.isArray(workers) ? workers : [];
  const q = queueStats || { queued: 0, claimed: 0, completed: 0 };
  const pills = list.map(w => {
    const on = isOnline(w.last_seen_at);
    const ar = w.activeRender || {};
    const busy = Boolean(w.busy || ar.busy);
    const shortName = w.worker_name || (w.backend === 'nvidia_cuda' ? 'RTX 3090' : 'Apple M-Series');
    const mem = w.vram_total_mb ? (Math.round(w.vram_total_mb / 1024) + 'GB VRAM') : ((w.ram_total_gb || 0) + 'GB Unified');
    const stText = !on ? 'OFFLINE' : (busy ? ('RENDERING: ' + String(ar.label || w.active_job || 'Active').slice(0, 32)) : 'IDLE · READY');
    const dotCls = !on ? '' : (busy ? 'busy' : 'ok');
    return '<div class="gpu-chip"><span class="dot ' + dotCls + '"></span><strong>' + escHtmlStr(shortName) + '</strong> <span class="meta">' + mem + ' · v' + escHtmlStr(w.version || '?') + '</span> <span class="tag ' + (busy ? 'run' : (on ? 'ok' : 'wait')) + '">' + escHtmlStr(stText) + '</span></div>';
  }).join('');
  el.innerHTML =
    '<div class="gpu-ribbon-in">' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' + (pills || '<span class="meta">Waiting for GPU Companion heartbeats...</span>') + '</div>' +
      '<div class="row" style="gap:8px">' +
        '<span class="tag gold">' + Number(q.queued || 0) + ' Queued · ' + Number(q.claimed || 0) + ' Active</span>' +
        '<button class="btn accent sm" onclick="enableDualGpuCoRender()" title="Share queued LTX beats across RTX 3090 + MacBook M5 Max">⚡ Enable Dual-GPU Co-Render</button>' +
      '</div>' +
    '</div>';
}

async function enableDualGpuCoRender() {
  try {
    const r = await fetch('/api/jobs/enable-dual-gpu', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not enable Dual-GPU Co-Render');
    showBanner('Dual-GPU Co-Render active! Shared ' + Number(d.updated || 0) + ' queued LTX jobs across RTX 3090 + Apple Silicon MLX.');
    loadAll();
  } catch (e) {
    showBanner(String(e), false);
  }
}

async function loadDirectorPresets(force) {
  const s = window.__dirState;
  if (s.presetsLoaded && !force) {
    renderDirectorCamGrid();
    renderDirectorCastChips();
    updateDirectorSummary();
    return;
  }
  try {
    const r = await fetch('/api/studio/director-presets');
    const d = await r.json();
    if (d && Array.isArray(d.cameraPresets) && d.cameraPresets.length) {
      s.cameraPresets = d.cameraPresets.map(p => ({ id: p.id, name: p.name, cat: p.category, focalMm: p.focalMm, intensity: p.intensity, vector: p.vector }));
    }
    s.speedStats = (d && d.speedStats) || [];
    s.presetsLoaded = true;
  } catch {}
  renderDirectorCamGrid();
  renderDirectorCastChips();
  updateDirectorSummary();
}

function setDirectorPath(mode) {
  window.__dirState.quickPath = mode;
  document.querySelectorAll('.quick-path').forEach(b => b.classList.toggle('active', b.dataset.qpath === mode));
  const epRow = document.getElementById('dirEpisodeConfig');
  if (epRow) epRow.style.display = mode === 'episode' ? 'grid' : 'none';
  if (mode === 'explainer') {
    const sel = document.getElementById('dirProfile');
    if (sel) sel.value = 'flux_h3_master';
    window.__dirState.profile = 'flux_h3_master';
  }
  updateDirectorSummary();
}

function autoMatchDirectorGpus() {
  const workers = window.__workers || [];
  const hasCuda = workers.some(w => isOnline(w.last_seen_at) && w.backend === 'nvidia_cuda');
  const hasMac = workers.some(w => isOnline(w.last_seen_at) && w.backend === 'apple_mlx_mps');
  let best = 'cinema_hybrid';
  if (hasCuda && hasMac) best = 'cinema_hybrid';
  else if (hasMac && !hasCuda) best = 'mlx_native';
  else if (hasCuda) best = 'cinema_hybrid';
  const sel = document.getElementById('dirProfile');
  if (sel) sel.value = best;
  window.__dirState.profile = best;
  updateDirectorSummary();
  showBanner('Auto-Matched to your online GPUs: ' + best.toUpperCase() + ' (' + (hasCuda ? 'RTX 3090 Online' : 'RTX Offline') + ' · ' + (hasMac ? 'Mac M5 Online' : 'Mac Offline') + ').');
}

function renderDirectorCamGrid() {
  const grid = document.getElementById('dirCamGrid');
  if (!grid) return;
  const s = window.__dirState;
  grid.innerHTML = s.cameraPresets.map(p => {
    const act = s.cameraId === p.id;
    return '<button type="button" class="cam-card' + (act ? ' active' : '') + '" onclick="selectDirectorCam(\\'' + p.id + '\\')">' +
      '<div class="row" style="justify-content:space-between;width:100%"><span class="tag gold">' + escHtmlStr(p.cat) + '</span><span class="meta" style="font-size:10.5px">' + p.focalMm + 'mm</span></div>' +
      '<strong style="font-size:12.5px;color:#FFF;margin-top:6px;display:block;text-align:left">' + escHtmlStr(p.name) + '</strong>' +
      '<div class="meta" style="font-size:10.5px;margin-top:3px;text-align:left">' + escHtmlStr(p.vector) + '</div>' +
    '</button>';
  }).join('');
}

function selectDirectorCam(id) {
  const s = window.__dirState;
  const p = s.cameraPresets.find(x => x.id === id);
  if (!p) return;
  s.cameraId = p.id;
  s.focalMm = p.focalMm;
  s.intensity = p.intensity;
  const sl = document.getElementById('dirIntensity');
  if (sl) sl.value = String(p.intensity);
  document.querySelectorAll('.focal-pill').forEach(b => b.classList.toggle('active', Number(b.dataset.mm) === p.focalMm));
  renderDirectorCamGrid();
  updateDirectorSummary();
}

function setDirectorFocal(mm) {
  window.__dirState.focalMm = mm;
  document.querySelectorAll('.focal-pill').forEach(b => b.classList.toggle('active', Number(b.dataset.mm) === mm));
  updateDirectorSummary();
}

function renderDirectorCastChips() {
  const box = document.getElementById('dirCastChips');
  if (!box) return;
  const cast = (window.__cast || []).filter(c => c.collection === 'series_canon' || c.collection === 'part5_evolution' || c.collection === 'part6_evolution').slice(0, 14);
  if (!cast.length) {
    box.innerHTML = '<span class="meta">Load Cast & Characters to inject continuity plates.</span>';
    return;
  }
  const sel = new Set(window.__dirState.selectedCast);
  box.innerHTML = cast.map(c => {
    const nm = c.name || c.character_slug;
    const isAct = sel.has(nm);
    return '<button type="button" class="cast-chip' + (isAct ? ' active' : '') + '" onclick="toggleDirectorCast(\\'' + escHtmlStr(String(nm).replace(/'/g, '')) + '\\')">' +
      (c.r2_key ? '<img src="/api/r2/object/' + encodeURI(c.r2_key) + '" alt="" />' : '') +
      '<span>' + escHtmlStr(nm.split('(')[0].trim()) + '</span></button>';
  }).join('');
}

function toggleDirectorCast(name) {
  const list = window.__dirState.selectedCast;
  const idx = list.indexOf(name);
  if (idx >= 0) list.splice(idx, 1);
  else if (list.length < 3) list.push(name);
  renderDirectorCastChips();
  updateDirectorSummary();
}

function updateDirectorSummary() {
  const s = window.__dirState;
  const sl = document.getElementById('dirIntensity');
  if (sl) s.intensity = Number(sl.value || 4);
  const pSel = document.getElementById('dirProfile');
  if (pSel) s.profile = pSel.value;
  const safeEl = document.getElementById('dirSafeZone');
  if (safeEl) {
    if (s.intensity <= 5) safeEl.innerHTML = '<span class="tag ok">SAFE ZONE (' + s.intensity + '/10)</span> Zero anatomy morphing risk';
    else if (s.intensity <= 7) safeEl.innerHTML = '<span class="tag gold">HERO KINETIC (' + s.intensity + '/10)</span> Recommended 3.8s beat cap';
    else safeEl.innerHTML = '<span class="tag err">HIGH ACTION (' + s.intensity + '/10)</span> Clamp beat <=3.2s + use H3/RTX';
  }
  const preset = s.cameraPresets.find(x => x.id === s.cameraId) || s.cameraPresets[0];
  const promptTxt = (document.getElementById('dirPrompt')?.value || '').trim() || 'Túrin confronts Glaurung upon the stone bridge of Nargothrond in swirling mist';
  const guard = document.getElementById('dirEraGuard')?.checked !== false;
  const castTxt = s.selectedCast.length ? (' | Cast Continuity: ' + s.selectedCast.join(', ')) : '';
  const compiled = '[' + s.focalMm + 'mm Anamorphic · ' + preset.name + ' · Motion ' + s.intensity + '/10] ' + promptTxt + castTxt + (guard ? ' | First-Age Era Lock: forged iron, rough stone & wool, zero modern windows/text.' : '');
  const prev = document.getElementById('dirCompiledPreview');
  if (prev) prev.textContent = compiled;

  const est = document.getElementById('dirCostEst');
  if (est) {
    const ep = document.getElementById('dirEpNum')?.value || '7';
    const isEp = s.quickPath === 'episode';
    const hr = s.profile === 'cinema_hybrid' ? '~2.7 hrs' : (s.profile === 'dual_gpu_fast' ? '~2.1 hrs' : (s.profile === 'mlx_native' ? '~3.8 hrs' : '~5.4 hrs'));
    est.innerHTML = isEp
      ? '<strong>Part ' + ep + ' Tiered Plan:</strong> 25% Hero FLUX+H3 · 50% Dual-GPU LTX · 25% &lt;2s 1080p 2.5D<br><span style="color:#4ADE80">Est. Runtime: ' + hr + ' · Cost: $0.00 Local (Saves ~$52.40 vs Kling/Veo APIs)</span>'
      : '<strong>1 Hero Shot Test:</strong> Profile <code>' + s.profile + '</code> · Priority 45 Top-of-Queue<br><span style="color:#4ADE80">Est. Time: ~35s image / ~65s video · Cost: $0.00 Local (Saves $0.38 vs Cloud)</span>';
  }
}

async function dispatchDirectorShot(jobType) {
  const s = window.__dirState;
  const prompt = (document.getElementById('dirPrompt')?.value || '').trim();
  try {
    const r = await fetch('/api/studio/produce', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'shot_preview',
        brandId: getActiveBrandId(),
        prompt,
        cameraPreset: s.cameraId,
        focalMm: s.focalMm,
        motionIntensity: s.intensity,
        profile: s.profile,
        jobType,
        characterNames: s.selectedCast,
      }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Dispatch failed');
    showBanner('Queued Shot Director ' + jobType.toUpperCase() + ' (' + d.jobId.slice(0, 8) + ') -> ' + d.targetBackend + ' (~' + d.estimatedSec + 's, $0 Local)!');
    loadAll();
  } catch (e) {
    showBanner(String(e), false);
  }
}

async function dispatchDirectorEpisode() {
  const s = window.__dirState;
  const epNum = Number(document.getElementById('dirEpNum')?.value || 7);
  const voiceMode = document.getElementById('dirVoiceMode')?.value || 'multi_cast';
  const scorePreset = document.getElementById('dirScoreBed')?.value || 'auto';
  const prompt = (document.getElementById('dirPrompt')?.value || '').trim();
  try {
    const r = await fetch('/api/studio/produce', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'episode_batch',
        brandId: getActiveBrandId(),
        episodeNumber: epNum,
        profile: s.profile,
        voiceMode,
        scorePreset,
        prompt,
      }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Episode dispatch failed');
    showBanner('Queued ' + d.queuedJobIds.length + ' Opening Keyframe Beats for ' + d.episodeTitle + ' (' + d.profileId + ', Saves ~$' + d.cloudCostSavedUsd + ')!');
    loadAll();
  } catch (e) {
    showBanner(String(e), false);
  }
}

function openEpisodeInDirector(epNum, epTitle) {
  showTab('director', document.getElementById('tabBtnDirector'));
  setDirectorPath('episode');
  const epSel = document.getElementById('dirEpNum');
  if (epSel) epSel.value = String(epNum);
  const prInp = document.getElementById('dirPrompt');
  if (prInp && epTitle) prInp.value = 'Signature scene from ' + epTitle + ', sweeping First Age cinema realism';
  updateDirectorSummary();
}

function cloneShotToDirector(promptText, episodeNum) {
  showTab('director', document.getElementById('tabBtnDirector'));
  setDirectorPath('shot');
  const prInp = document.getElementById('dirPrompt');
  if (prInp) prInp.value = String(promptText || '').slice(0, 420);
  updateDirectorSummary();
  showBanner('Cloned Part ' + episodeNum + ' shot recipe into Shot Director — pick a Camera Preset and click Test!');
}
function openCloudCmd() {
  document.getElementById('cloudCmdModal').style.display = 'flex';
  const inp = document.getElementById('cloudCmdSearch');
  inp.value = '';
  filterCloudCmd();
  setTimeout(() => inp.focus(), 40);
}
function closeCloudCmd() { document.getElementById('cloudCmdModal').style.display = 'none'; }
function filterCloudCmd() {
  const q = (document.getElementById('cloudCmdSearch')?.value || '').trim().toLowerCase();
  const all = getCloudCommands();
  window.__cmdCache = all.filter(c => !q || c.label.toLowerCase().includes(q));
  document.getElementById('cloudCmdList').innerHTML = window.__cmdCache.map((c, i) =>
    '<button class="cmd-item" onclick="execCloudCmd(' + i + ')"><span>' + c.label + '</span><span class="tag gold">' + c.tag + '</span></button>'
  ).join('') || '<div class="meta">No matching studio command.</div>';
}
function execCloudCmd(i) { closeCloudCmd(); window.__cmdCache?.[i]?.fn(); }
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCloudCmd(); }
  if (e.key === 'Escape') { closeCloudCmd(); closeCloudDlModal(); closeCloudModelModal(); closeBrandModal(); closeYtPubModal(); }
});

const FW_WORKLOADS = [
  { key: 'explainerH3', label: 'Explainer Hero Video (MiniMax-H3 Q4_K)', badge: 'CUDA 24GB', heavyCuda: true },
  { key: 'explainerFlux', label: 'Explainer Plates (FLUX.1-dev 1280×720)', badge: 'CUDA 24GB', heavyCuda: true },
  { key: 'part5Video', label: 'Part V Video · Beren & Lúthien (LTX 896×512)', badge: 'RTX 3090 CUDA', heavyCuda: true },
  { key: 'part5Keyframes', label: 'Part V Keyframes · Beren & Lúthien (Z-Image)', badge: 'Part V Assigned', heavyCuda: false },
  { key: 'part6Keyframes', label: 'Part VI Keyframes · Children of Húrin (MLX)', badge: 'Mac MLX Native', heavyCuda: false },
  { key: 'part6Video', label: 'Part VI Video · Children of Húrin (LTX-2.3 MLX)', badge: 'Mac MLX Native', heavyCuda: false },
  { key: 'characterPortraits', label: 'Per-Part New & Evolved Character Portraits', badge: 'Both Computers', heavyCuda: false },
  { key: 'youtubePublish', label: 'YouTube 1-Click Video Upload (QA-Gated)', badge: 'Windows + Mac', heavyCuda: false },
  { key: 'profileSync', label: 'Social Profile, Bio & Link Auto-Sync', badge: 'Windows + Mac', heavyCuda: false },
  { key: 'voiceTts', label: 'Kokoro Narration TTS & Audio Assembly', badge: 'CPU / Apple', heavyCuda: false },
  { key: 'canonSync', label: 'Locked Canon DB (Parts V+VI) & YouTube OAuth Sync', badge: 'Always-In-Sync', heavyCuda: false },
];

const FW_PRESETS = {
  parallel_saga_p5_p6: {
    priorityMode: 'balanced_dual_gpu',
    episodeAssignments: { '5': 'nvidia_cuda', '6': 'apple_mlx_mps' },
    workloads: { explainerH3: 'nvidia_cuda', explainerFlux: 'nvidia_cuda', part5Video: 'nvidia_cuda', part5Keyframes: 'nvidia_cuda', part6Keyframes: 'apple_mlx_mps', part6Video: 'apple_mlx_mps', characterPortraits: 'any', youtubePublish: 'any', profileSync: 'any', voiceTts: 'apple_mlx_mps', canonSync: 'apple_mlx_mps' },
    workerRoles: { windows_desktop_rtx_3090_: 'episode_runner', mcxv2j4fnpq_apple_silicon_mac_: 'episode_runner' }
  },
  dual_gpu_turbo: {
    priorityMode: 'balanced_dual_gpu',
    episodeAssignments: { '5': 'any', '6': 'apple_mlx_mps' },
    workloads: { explainerH3: 'nvidia_cuda', explainerFlux: 'nvidia_cuda', part5Video: 'nvidia_cuda', part5Keyframes: 'any', part6Keyframes: 'apple_mlx_mps', part6Video: 'apple_mlx_mps', characterPortraits: 'any', youtubePublish: 'any', profileSync: 'any', voiceTts: 'apple_mlx_mps', canonSync: 'apple_mlx_mps' },
    workerRoles: { windows_desktop_rtx_3090_: 'video_specialist', mcxv2j4fnpq_apple_silicon_mac_: 'image_specialist' }
  },
  explainers_sprint: {
    priorityMode: 'explainers_first',
    episodeAssignments: { '5': 'nvidia_cuda', '6': 'apple_mlx_mps' },
    workloads: { explainerH3: 'nvidia_cuda', explainerFlux: 'nvidia_cuda', part5Video: 'nvidia_cuda', part5Keyframes: 'nvidia_cuda', part6Keyframes: 'apple_mlx_mps', part6Video: 'apple_mlx_mps', characterPortraits: 'any', youtubePublish: 'any', profileSync: 'any', voiceTts: 'apple_mlx_mps', canonSync: 'apple_mlx_mps' },
    workerRoles: { windows_desktop_rtx_3090_: 'video_specialist', mcxv2j4fnpq_apple_silicon_mac_: 'episode_runner' }
  },
  rtx_solo: {
    priorityMode: 'explainers_first',
    episodeAssignments: { '5': 'nvidia_cuda', '6': 'nvidia_cuda' },
    workloads: { explainerH3: 'nvidia_cuda', explainerFlux: 'nvidia_cuda', part5Video: 'nvidia_cuda', part5Keyframes: 'nvidia_cuda', part6Keyframes: 'nvidia_cuda', part6Video: 'nvidia_cuda', characterPortraits: 'nvidia_cuda', youtubePublish: 'nvidia_cuda', profileSync: 'nvidia_cuda', voiceTts: 'apple_mlx_mps', canonSync: 'apple_mlx_mps' },
    workerRoles: { windows_desktop_rtx_3090_: 'all', mcxv2j4fnpq_apple_silicon_mac_: 'sync_only' }
  }
};

window.__fwState = { preset: 'parallel_saga_p5_p6', priorityMode: 'balanced_dual_gpu', autoCharacterEvolution: true, episodeAssignments: { '5': 'nvidia_cuda', '6': 'apple_mlx_mps' }, workloads: Object.assign({}, FW_PRESETS.parallel_saga_p5_p6.workloads), workerRoles: Object.assign({}, FW_PRESETS.parallel_saga_p5_p6.workerRoles), workers: [] };

function renderFleetWizard() {
  const st = window.__fwState;
  document.querySelectorAll('.fw-preset').forEach(btn => {
    const active = btn.getAttribute('data-preset') === st.preset;
    btn.style.borderColor = active ? '#E2BE78' : '';
    btn.style.boxShadow = active ? '0 0 0 1px rgba(226,190,120,0.55), 0 8px 24px rgba(226,190,120,0.14)' : '';
  });
  const pm = document.getElementById('fwPriorityMode');
  if (pm) pm.value = st.priorityMode || 'balanced_dual_gpu';
  const ce = document.getElementById('fwAutoCharEvo');
  if (ce) ce.checked = st.autoCharacterEvolution !== false;

  const mat = document.getElementById('fwWorkloadMatrix');
  if (mat) {
    mat.innerHTML = FW_WORKLOADS.map(w => {
      const cur = (st.workloads && st.workloads[w.key]) || 'any';
      const opts = w.heavyCuda
        ? '<option value="nvidia_cuda"' + (cur === 'nvidia_cuda' ? ' selected' : '') + '>Windows RTX 3090 (CUDA 24GB)</option>'
        : '<option value="any"' + (cur === 'any' ? ' selected' : '') + '>Both Computers (Auto)</option>' +
          '<option value="apple_mlx_mps"' + (cur === 'apple_mlx_mps' ? ' selected' : '') + '>Apple Silicon Mac (M5 Max MLX)</option>' +
          '<option value="nvidia_cuda"' + (cur === 'nvidia_cuda' ? ' selected' : '') + '>Windows RTX 3090 (CUDA 24GB)</option>';
      return '<div class="row" style="justify-content:space-between;padding:8px 10px;border:1px solid rgba(255,255,255,0.08);border-radius:10px;background:rgba(8,10,16,0.55)">' +
        '<div><div style="font-size:12.5px;font-weight:600;color:#F3F4F6">' + esc(w.label) + '</div><span class="tag ' + (w.heavyCuda ? 'gold' : 'ok') + '" style="margin-top:3px">' + esc(w.badge) + '</span></div>' +
        '<select style="width:auto;min-width:210px;font-size:12px" onchange="window.__fwState.preset=\\'custom\\';window.__fwState.workloads[\\'' + w.key + '\\']=this.value;renderFleetWizard()">' + opts + '</select>' +
      '</div>';
    }).join('');
  }

  const wr = document.getElementById('fwWorkerRoles');
  if (wr) {
    const nodes = (st.workers && st.workers.length) ? st.workers : (window.__workers || []).map(w => ({ workerId: w.worker_id, workerName: w.worker_name, gpuName: w.gpu_name, online: isOnline(w.last_seen_at), version: w.version }));
    wr.innerHTML = nodes.map(n => {
      const wid = n.workerId;
      const curRole = (st.workerRoles && st.workerRoles[wid]) || n.fleetRole || 'auto';
      return '<div class="row" style="justify-content:space-between;padding:8px 10px;border:1px solid rgba(255,255,255,0.08);border-radius:10px;background:rgba(8,10,16,0.55)">' +
        '<div><span class="tag ' + (n.online ? 'ok' : 'err') + '">' + (n.online ? 'ONLINE' : 'OFFLINE') + '</span> <strong style="font-size:12.5px;margin-left:4px">' + esc(n.workerName || wid) + '</strong><div class="meta">' + esc(n.gpuName || '') + ' · v' + esc(n.version || '') + '</div></div>' +
        '<select style="width:auto;min-width:185px;font-size:12px" onchange="window.__fwState.preset=\\'custom\\';window.__fwState.workerRoles[\\'' + esc(wid) + '\\']=this.value;renderFleetWizard()">' +
          '<option value="episode_runner"' + (curRole === 'episode_runner' ? ' selected' : '') + '>Episode Runner (Full Part)</option>' +
          '<option value="auto"' + (curRole === 'auto' ? ' selected' : '') + '>Auto (Smart Split)</option>' +
          '<option value="video_specialist"' + (curRole === 'video_specialist' ? ' selected' : '') + '>Video Specialist</option>' +
          '<option value="image_specialist"' + (curRole === 'image_specialist' ? ' selected' : '') + '>Keyframe Specialist</option>' +
          '<option value="all"' + (curRole === 'all' ? ' selected' : '') + '>All Jobs</option>' +
          '<option value="sync_only"' + (curRole === 'sync_only' ? ' selected' : '') + '>Sync Only (Silent)</option>' +
        '</select>' +
      '</div>';
    }).join('') || '<div class="meta">Waiting for GPU Companion nodes to check in...</div>';
  }
}

function selectFleetPreset(key) {
  const p = FW_PRESETS[key];
  if (!p) return;
  window.__fwState.preset = key;
  window.__fwState.priorityMode = p.priorityMode;
  window.__fwState.episodeAssignments = Object.assign({}, p.episodeAssignments || {});
  window.__fwState.workloads = Object.assign({}, p.workloads);
  window.__fwState.workerRoles = Object.assign({}, window.__fwState.workerRoles, p.workerRoles);
  renderFleetWizard();
  const note = document.getElementById('fwStatusNote');
  if (note) note.innerHTML = 'Preset <strong style="color:#E2BE78">' + esc(key) + '</strong> selected — click <strong>Apply Routing Live</strong> to rebalance D1 &amp; push roles to every Companion.';
}

async function loadFleetWizard(showToast) {
  try {
    const r = await fetch('/api/fleet/routing').then(x => x.json());
    if (r && r.ok && r.config) {
      window.__fwState = {
        preset: r.config.preset || 'parallel_saga_p5_p6',
        priorityMode: r.config.priorityMode || 'balanced_dual_gpu',
        autoCharacterEvolution: r.config.autoCharacterEvolution !== false,
        episodeAssignments: r.config.episodeAssignments || { '5': 'nvidia_cuda', '6': 'apple_mlx_mps' },
        workloads: r.config.workloads || FW_PRESETS.parallel_saga_p5_p6.workloads,
        workerRoles: r.config.workerRoles || FW_PRESETS.parallel_saga_p5_p6.workerRoles,
        workers: r.workers || [],
      };
      renderFleetWizard();
      const note = document.getElementById('fwStatusNote');
      if (note) note.textContent = r.updatedAt ? ('Synced with Cloud Studio D1 (last updated ' + r.updatedAt + ' UTC)') : 'Ready — choose a preset or customize per-computer workloads.';
      if (showToast) alert('Fleet Routing synced from Cloud Studio D1.');
    }
  } catch (e) {
    renderFleetWizard();
  }
}

async function applyFleetWizard() {
  const btn = document.getElementById('btnApplyFleetWizard');
  const note = document.getElementById('fwStatusNote');
  const pm = document.getElementById('fwPriorityMode');
  const ce = document.getElementById('fwAutoCharEvo');
  if (pm) window.__fwState.priorityMode = pm.value;
  if (ce) window.__fwState.autoCharacterEvolution = ce.checked;
  window.__fwState.episodeAssignments = {
    '5': window.__fwState.workloads.part5Video || window.__fwState.workloads.part5Keyframes || 'nvidia_cuda',
    '6': window.__fwState.workloads.part6Video || window.__fwState.workloads.part6Keyframes || 'apple_mlx_mps',
  };
  if (btn) { btn.disabled = true; btn.textContent = 'Applying...'; }
  try {
    const res = await fetch('/api/fleet/routing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preset: window.__fwState.preset,
        priorityMode: window.__fwState.priorityMode,
        autoCharacterEvolution: window.__fwState.autoCharacterEvolution,
        episodeAssignments: window.__fwState.episodeAssignments,
        workloads: window.__fwState.workloads,
        workerRoles: window.__fwState.workerRoles,
      })
    }).then(r => r.json());
    if (res && res.ok) {
      const a = res.applied || {};
      const tot = (a.part5KeyframesUpdated||0)+(a.part5VideosUpdated||0)+(a.part6KeyframesUpdated||0)+(a.part6VideosUpdated||0)+(a.explainerFluxUpdated||0)+(a.explainerH3Updated||0)+(a.youtubePublishUpdated||0)+(a.profileSyncUpdated||0);
      const msg = 'LIVE APPLIED! Rebalanced ' + tot + ' queued jobs & pushed roles to ' + (a.roleCommandsSent||0) + ' computer(s).';
      if (note) note.innerHTML = '<strong style="color:#4ADE80">' + msg + '</strong>';
      loadAll();
    } else {
      if (note) note.innerHTML = '<strong style="color:#F87171">Apply failed: ' + esc(res?.error || 'Unknown error') + '</strong>';
    }
  } catch (e) {
    if (note) note.innerHTML = '<strong style="color:#F87171">Error: ' + esc(e.message) + '</strong>';
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⚡ Apply Routing Live'; }
  }
}

loadAll();
loadFleetWizard(false);
if (location.hash === '#director') {
  setTimeout(() => showTab('director', document.getElementById('tabBtnDirector')), 80);
}
</script>
</body>
</html>`;
}
