#Requires -Version 5.1
<#
.SYNOPSIS
  Promote this Windows RTX 3090 PC to the primary MovieTime Studio workstation,
  hydrate all Cloud Studio metadata + Part IX canon audio & R2 renders (and optionally
  Parts 7 & 8 canon), repoint Companion to local http://127.0.0.1:3100, and run
  scripts/finish_and_publish_part9.py hands-free to 15/15 YouTube publication.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\setup_windows_primary.ps1
  powershell -ExecutionPolicy Bypass -File scripts\setup_windows_primary.ps1 -PullAllRemaining
#>
param(
  [switch]$PullAllRemaining,
  [switch]$SkipPart9Finisher,
  [switch]$SkipStudioStart
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

Write-Host "=== MovieTime Studio: Windows RTX 3090 Primary Migration ===" -ForegroundColor Cyan
Write-Host "Repo: $RepoRoot"

# 1. Pick Python (prefer Companion .venv so Pillow/numpy/etc. are guaranteed installed)
$VenvPy = Join-Path $RepoRoot "companion-gpu-worker\.venv\Scripts\python.exe"
if (Test-Path $VenvPy) {
  $Py = $VenvPy
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
  $Py = (Get-Command python).Source
} else {
  throw "Python not found. Install Python 3.11+ or ensure companion-gpu-worker\.venv exists."
}
Write-Host "Using Python: $Py" -ForegroundColor Green

# 2. Load WORKER_API_TOKEN automatically from companion_secrets.json / companion_config.json / .env
if (-not $env:WORKER_API_TOKEN) {
  $TokenCandidates = @(
    (Join-Path $RepoRoot "companion-gpu-worker\companion_secrets.json"),
    (Join-Path $RepoRoot "companion-gpu-worker\companion_config.json")
  )
  foreach ($cand in $TokenCandidates) {
    if (Test-Path $cand) {
      try {
        $j = Get-Content $cand -Raw | ConvertFrom-Json
        foreach ($k in @("worker_token", "cloud_token", "api_token")) {
          if ($j.$k) { $env:WORKER_API_TOKEN = [string]$j.$k; break }
        }
      } catch {}
    }
    if ($env:WORKER_API_TOKEN) { break }
  }
}
if (-not $env:WORKER_API_TOKEN -and (Test-Path (Join-Path $RepoRoot ".env"))) {
  foreach ($ln in (Get-Content (Join-Path $RepoRoot ".env"))) {
    if ($ln -match '^\s*WORKER_API_TOKEN\s*=\s*"?([^"\r\n]+)"?') {
      $env:WORKER_API_TOKEN = $Matches[1].Trim()
      break
    }
  }
}
if (-not $env:WORKER_API_TOKEN) {
  throw "WORKER_API_TOKEN not found in env, companion_secrets.json, companion_config.json, or .env."
}
Write-Host "Cloud Studio WORKER_API_TOKEN loaded." -ForegroundColor Green

# 3. Ensure DATABASE_URL & .env exist locally
if (-not $env:DATABASE_URL) {
  $env:DATABASE_URL = "postgresql://movietime:movietime@localhost:5432/movietime"
}
$EnvFile = Join-Path $RepoRoot ".env"
if (-not (Test-Path $EnvFile)) {
  @(
    "DATABASE_URL=$($env:DATABASE_URL)"
    "STUDIO_CLOUD_URL=https://studio.chroniclesofarda.com"
  ) | Set-Content -Encoding UTF8 $EnvFile
  Write-Host "Created local .env with DATABASE_URL." -ForegroundColor Yellow
}

# 4. Install Node dependencies if missing
if (-not (Test-Path (Join-Path $RepoRoot "node_modules\pg"))) {
  Write-Host "Installing Node dependencies (npm install)..." -ForegroundColor Cyan
  npm install --no-audit --no-fund
}

# 5. Ensure PostgreSQL is running on localhost:5432 (start Docker postgres if port 5432 is closed)
$pgOpen = $false
try {
  $tcp = New-Object System.Net.Sockets.TcpClient
  $iar = $tcp.BeginConnect("127.0.0.1", 5432, $null, $null)
  $pgOpen = $iar.AsyncWaitHandle.WaitOne(1500, $false) -and $tcp.Connected
  $tcp.Close()
} catch { $pgOpen = $false }

if (-not $pgOpen) {
  if (Get-Command docker -ErrorAction SilentlyContinue) {
    Write-Host "Starting PostgreSQL via docker compose up -d postgres..." -ForegroundColor Cyan
    docker compose up -d postgres
    Write-Host "Waiting for PostgreSQL on localhost:5432..."
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Seconds 2
      try {
        $tcp = New-Object System.Net.Sockets.TcpClient
        $iar = $tcp.BeginConnect("127.0.0.1", 5432, $null, $null)
        if ($iar.AsyncWaitHandle.WaitOne(1000, $false) -and $tcp.Connected) { $tcp.Close(); $pgOpen = $true; break }
        $tcp.Close()
      } catch {}
    }
  }
}
if (-not $pgOpen) {
  throw "PostgreSQL is not reachable on localhost:5432. Start Docker Desktop (docker compose up -d postgres) or local PostgreSQL service and re-run."
}
Write-Host "PostgreSQL reachable on localhost:5432." -ForegroundColor Green

# 6. Initialize PostgreSQL schema cleanly (idempotent)
Write-Host "Ensuring PostgreSQL schema tables exist..." -ForegroundColor Cyan
$InitSqlJs = @'
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgresql://movietime:movietime@localhost:5432/movietime" });
(async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL DEFAULT '', logline TEXT NOT NULL DEFAULT '', genre TEXT NOT NULL DEFAULT 'Cinematic Drama', aspect_ratio TEXT NOT NULL DEFAULT '16:9', visual_style_json JSONB NOT NULL DEFAULT '{}'::jsonb, series_packaging_json JSONB NOT NULL DEFAULT '{}'::jsonb, stage TEXT NOT NULL DEFAULT 'ingest', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS chapters (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, chapter_index INTEGER NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, word_count INTEGER NOT NULL DEFAULT 0, summary TEXT NOT NULL DEFAULT '', key_entities_json JSONB NOT NULL DEFAULT '[]'::jsonb);
    CREATE TABLE IF NOT EXISTS episodes (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, episode_number INTEGER NOT NULL, title TEXT NOT NULL, logline TEXT NOT NULL DEFAULT '', target_duration_sec INTEGER NOT NULL DEFAULT 60, chapter_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb, screenplay TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft');
    CREATE TABLE IF NOT EXISTS characters (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'Supporting', bio TEXT NOT NULL DEFAULT '', prompt_dna TEXT NOT NULL DEFAULT '', wardrobe TEXT NOT NULL DEFAULT '', voice_profile_json JSONB NOT NULL DEFAULT '{}'::jsonb, reference_images_json JSONB NOT NULL DEFAULT '{}'::jsonb, locked BOOLEAN NOT NULL DEFAULT FALSE);
    CREATE TABLE IF NOT EXISTS locations (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', prompt_dna TEXT NOT NULL DEFAULT '', lighting_mood TEXT NOT NULL DEFAULT '', reference_image TEXT, locked BOOLEAN NOT NULL DEFAULT FALSE);
    CREATE TABLE IF NOT EXISTS props (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', prompt_dna TEXT NOT NULL DEFAULT '', reference_image TEXT, locked BOOLEAN NOT NULL DEFAULT FALSE);
    CREATE TABLE IF NOT EXISTS scenes (id TEXT PRIMARY KEY, episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, scene_number INTEGER NOT NULL, heading TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', location_id TEXT, mood TEXT NOT NULL DEFAULT '', music_cue TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS shots (id TEXT PRIMARY KEY, scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE, episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, shot_number INTEGER NOT NULL, shot_type TEXT NOT NULL DEFAULT 'Medium', camera_move TEXT NOT NULL DEFAULT 'Static', duration_sec DOUBLE PRECISION NOT NULL DEFAULT 5, action_prompt TEXT NOT NULL DEFAULT '', compiled_prompt TEXT NOT NULL DEFAULT '', character_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb, prop_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb, location_id TEXT, dialogue_json JSONB NOT NULL DEFAULT '[]'::jsonb, sfx_prompt TEXT NOT NULL DEFAULT '', storyboard_image_path TEXT, video_path TEXT, proxy_path TEXT, status TEXT NOT NULL DEFAULT 'pending', error TEXT, motion_control_json JSONB NOT NULL DEFAULT '{}'::jsonb, keyframes_json JSONB NOT NULL DEFAULT '[]'::jsonb);
    CREATE TABLE IF NOT EXISTS timelines (episode_id TEXT PRIMARY KEY REFERENCES episodes(id) ON DELETE CASCADE, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, state_json JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS exports (id TEXT PRIMARY KEY, episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, resolution TEXT NOT NULL DEFAULT '1080p', burn_subtitles BOOLEAN NOT NULL DEFAULT FALSE, status TEXT NOT NULL DEFAULT 'queued', progress INTEGER NOT NULL DEFAULT 0, output_path TEXT, srt_path TEXT, vtt_path TEXT, error TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json JSONB NOT NULL);
    CREATE TABLE IF NOT EXISTS agent_jobs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, job_type TEXT NOT NULL, target_id TEXT, status TEXT NOT NULL DEFAULT 'pending', prompt TEXT NOT NULL DEFAULT '', payload_json JSONB NOT NULL DEFAULT '{}'::jsonb, result_json JSONB, error TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
  `);
  await pool.end();
  console.log("PostgreSQL schema verified.");
})().catch((e) => { console.error(e); process.exit(1); });
'@
node -e $InitSqlJs

# 7. Repoint local Companion config from Mac Studio URL -> local Windows http://127.0.0.1:3100
$CompCfg = Join-Path $RepoRoot "companion-gpu-worker\companion_config.json"
if (Test-Path $CompCfg) {
  & $Py -c "
import json, pathlib
p = pathlib.Path(r'$CompCfg')
d = json.loads(p.read_text(encoding='utf-8'))
old = d.get('studio_url')
if old != 'http://127.0.0.1:3100':
    d['studio_url'] = 'http://127.0.0.1:3100'
    p.write_text(json.dumps(d, indent=2), encoding='utf-8')
    print(f'Updated Companion studio_url: {old} -> http://127.0.0.1:3100')
else:
    print('Companion studio_url already http://127.0.0.1:3100')
"
}

# 8. Hydrate Cloud Studio projects, episodes, cast profiles, and launch ledger
Write-Host "`n[1/3] Hydrating Cloud Studio metadata into local PostgreSQL..." -ForegroundColor Cyan
& $Py -u scripts\hydrate_local_from_cloud.py

# 9. Pull locked canon dialogue WAVs & DB rows from Cloud Studio R2
if ($PullAllRemaining) {
  Write-Host "`n[2/3] Pulling Parts 7, 8 & 9 canon bundles from Cloud Studio R2..." -ForegroundColor Cyan
  & $Py -u scripts\transfer_episode_via_cloud.py --all-remaining --pull
} else {
  Write-Host "`n[2/3] Pulling Part IX canon bundle (109 shots + 106 locked canon WAVs) from Cloud Studio R2..." -ForegroundColor Cyan
  & $Py -u scripts\transfer_episode_via_cloud.py --episode 9 --pull
}

# 10. Hydrate all 687 Part IX Keyframes + 687 LTX Beats from R2
Write-Host "`n[3/3] Hydrating all 687 Part IX KFs + 687 LTX beats from Cloud Studio R2..." -ForegroundColor Cyan
& $Py -u scripts\hydrate_r2_renders.py --episode 9 --kind both --workers 16

# 11. Ensure Local MovieTime Studio UI (port 3100) is running in a background window
if (-not $SkipStudioStart) {
  $studioUp = $false
  try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $iar = $tcp.BeginConnect("127.0.0.1", 3100, $null, $null)
    $studioUp = $iar.AsyncWaitHandle.WaitOne(1000, $false) -and $tcp.Connected
    $tcp.Close()
  } catch { $studioUp = $false }
  if (-not $studioUp) {
    Write-Host "`nStarting Local MovieTime Studio (http://127.0.0.1:3100) in a separate window..." -ForegroundColor Cyan
    Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "Set-Location '$RepoRoot'; npm run dev"
  } else {
    Write-Host "`nLocal MovieTime Studio already running on http://127.0.0.1:3100." -ForegroundColor Green
  }
}

# 12. Run Part IX hands-free muxer, packager, QA gate, R2 sync & YouTube publisher!
if (-not $SkipPart9Finisher) {
  Write-Host "`n=== Launching Part IX Hands-Free Finisher (9A/9B/9C + 12 Shorts -> YouTube + R2) ===" -ForegroundColor Green
  & $Py -u scripts\finish_and_publish_part9.py
} else {
  Write-Host "`nMigration complete! Run `&$Py -u scripts\finish_and_publish_part9.py` whenever you're ready to publish Part IX." -ForegroundColor Green
}
