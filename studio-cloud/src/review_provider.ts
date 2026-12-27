// A pending trailer must never put a key into the workspace-wide jobs vault.
// This store has one write-once entry per episode, no key-export route and no
// generation path. A future approved render must check the exact prompt set.
import { timingSafeStringEqual } from "./auth";

export const reviewTarget = {
  projectId: "5c5af5a5-878c-466f-b648-4421502771f7",
  episodeId: "623c0fcb-cf7d-5a86-96d1-1334f7cb0656",
  episodeNumber: 91,
} as const;

const createStore = `CREATE TABLE IF NOT EXISTS episode_video_providers (
  episode_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  provider_id TEXT NOT NULL,
  model TEXT NOT NULL,
  sealed_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`;

type Selection = { provider_id: string; model: string };
const { projectId, episodeId, episodeNumber } = reviewTarget;
const encoder = new TextEncoder();

function validSelection(provider: unknown, model: unknown) {
  if (typeof model !== "string" || model.length > 96) return false;
  switch (provider) {
    case "vivix_direct": return /^vivix-(?:w1\.2(?:-auto|-fast|-ultrafast)?|a1)$/.test(model);
    case "minimax_h3": return /^(?:MiniMax-H3|MiniMax-Hailuo-[\w.-]+|Hailuo-[\w.-]+)$/i.test(model);
    case "veo_gemini": return /^veo-[0-9][a-z0-9.-]*$/.test(model);
    default: return false;
  }
}

function publicState(row: Selection) {
  if (!validSelection(row.provider_id, row.model)) return null;
  return { episodeId, episodeNumber, providerId: row.provider_id, model: row.model,
    scope: "episode", state: "pending_approval", hasKey: true, enabled: false, approved: false };
}

const selectTarget = "FROM episode_video_providers WHERE episode_id = ? AND project_id = ? AND episode_number = ?";

export async function reviewProviderStatus(db: D1Database) {
  // Existing workspaces acquire the table on first sync. Opening the dashboard
  // is a read, and even the encrypted value is excluded from its projection.
  const table = await db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='episode_video_providers'"
  ).first();
  if (!table) return null;
  const row = await db.prepare(`SELECT provider_id, model ${selectTarget} AND length(sealed_key) > 40`)
    .bind(episodeId, projectId, episodeNumber).first<Selection>();
  return row ? publicState(row) : null;
}

// Domain-separated key derivation keeps the AES key independent from session
// signatures. Rotating SESSION_SECRET requires re-wrapping the stored key.
async function wrappingKey(secret: string) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256", salt: encoder.encode(projectId),
    info: encoder.encode("movietime/episode-provider/v1/" + episodeId),
  }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

const draftCheck = `EXISTS (
    SELECT 1 FROM episodes e JOIN brands b ON b.project_id = e.project_id
    WHERE b.id='chronicles_of_arda' AND e.id = ? AND e.project_id = ? AND e.episode_number = ?
      AND e.title = 'The Silmarillion Illustrated · Trailer · C++ review'
      AND e.status='draft' AND e.ready_shots=0 AND e.total_shots=28
  ) AND EXISTS (
    SELECT 1 FROM studio_shots WHERE project_id = ? AND episode_number = ?
    GROUP BY project_id,episode_number
    HAVING COUNT(*)=28 AND COUNT(DISTINCT shot_number)=28 AND MIN(shot_number)=1 AND MAX(shot_number)=28
      AND SUM(CASE WHEN episode_id = ? AND typeof(shot_number)='integer' AND status='motion_review'
        AND length(video_r2_key)>0 AND length(keyframe_r2_key)>0 THEN 1 ELSE 0 END)=28
  )`;
const draftArgs = [episodeId, projectId, episodeNumber, projectId, episodeNumber, episodeId];

export async function syncReviewProvider(req: Request, db: D1Database, secret: string) {
  const fail = (status: number, error: string) => ({ status, body:{ ok: false, error } });
  if (new URL(req.url).protocol !== "https:" || !/^application\/json(?:;|$)/i.test(req.headers.get("Content-Type") || "")) {
    return fail(400, "A secure JSON request is required.");
  }
  if (secret.length < 16) return fail(503, "Episode key protection is unavailable.");
  if (Number(req.headers.get("content-length")) > 8192) return fail(413, "Request too large.");
  const text = await req.text();
  if (text.length > 8192) return fail(413, "Request too large.");
  let data;
  try { data = JSON.parse(text); } catch { return fail(400, "Invalid request."); }
  if (!data || typeof data !== "object" || Object.keys(data).length !== 6 ||
      !validSelection(data.providerId, data.model) || typeof data.apiKey !== "string" ||
      !/^[!-~]{8,2048}$/.test(data.apiKey) || /^(?:\*+|x+|redacted|undefined|<.*>)$/i.test(data.apiKey)) {
    return fail(400, "Invalid provider, model or credential.");
  }
  if (data.episodeId !== episodeId || data.projectId !== projectId || data.episodeNumber !== episodeNumber) {
    return fail(409, "This selection is for a different episode.");
  }
  const { providerId, model, apiKey } = data;
  const changed = fail(409, "The review changed or an episode credential already exists.");
  if (!await db.prepare("SELECT 1 WHERE " + draftCheck).bind(...draftArgs).first()) return changed;
  const key = await wrappingKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = encoder.encode(JSON.stringify([projectId, episodeId, episodeNumber, providerId, model]));
  const sealed = await crypto.subtle.encrypt({ name:"AES-GCM", iv, additionalData }, key, encoder.encode(apiKey));
  const payload = btoa(String.fromCharCode(...iv, ...new Uint8Array(sealed)));
  await db.prepare(createStore).run();
  // Repeat the draft guard in the write itself. A retry or competing sync can
  // never replace an existing credential, even if it is for the same provider.
  await db.prepare(`INSERT OR IGNORE INTO episode_video_providers
    (episode_id, project_id, episode_number, provider_id, model, sealed_key)
    SELECT ?, ?, ?, ?, ?, ? WHERE ${draftCheck}`)
    .bind(episodeId, projectId, episodeNumber, providerId, model, payload, ...draftArgs).run();
  const saved = await db.prepare(`SELECT provider_id, model, sealed_key ${selectTarget} AND ${draftCheck}`)
    .bind(episodeId, projectId, episodeNumber, ...draftArgs).first<Selection & {sealed_key:string}>();
  if (!saved || saved.provider_id !== providerId || saved.model !== model) return changed;
  // Verify a round trip inside the Worker. Neither the key nor a fingerprint
  // crosses back to the Companion or dashboard.
  const bytes = Uint8Array.from(atob(saved.sealed_key), c => c.charCodeAt(0));
  const verified = await crypto.subtle.decrypt(
    { name:"AES-GCM", iv:bytes.subarray(0,12), additionalData }, key, bytes.subarray(12)
  );
  if (!await timingSafeStringEqual(new TextDecoder().decode(verified), apiKey)) return changed;
  return { status: 200, body: { ok: true, reviewProvider: publicState(saved) } };
}
