// Episode 91 is a separate, private video layer over a pinned C++ storyboard.
// The upload verifier checks the MP4 hashes. Here we recheck the object and
// registry metadata without downloading video when a director opens the cut.
const projectId = "5c5af5a5-878c-466f-b648-4421502771f7";
const episodeId = "623c0fcb-cf7d-5a86-96d1-1334f7cb0656";
const episodeNumber = 91;
const revision = "7c69788abf2a0ccf";
const source = `projects/${projectId}/reviews/silmarillion/22a1db1de12a6173/`;
const prefix = `${source}edits/${revision}/`;
const masterR2Key = prefix + "master.mp4";
// The colon keeps the sidecar outside the generic R2 upload/read key alphabet.
const editsKey = `${source}edits/${revision}:review.json`;

// In shot order, from episode-91-motion.json and pictures.json.
// Each entry contains the original shot ID, frame count (24 fps) and MP4 bytes.
export const shotBindings = [
  ["e442d6a0-bf29-51fe-b09d-1eeb0334d1d8",  96,  4598349],
  ["d6ca6df7-cb54-5fa9-a270-4beecbcc2068", 144, 10433541],
  ["547060b9-b036-5e7a-9ef8-9119df3a8a73", 144,  9411625],
  ["25d05684-8768-5d48-807c-f8423eb03bdb", 144,  5079132],
  ["d1090044-b1cf-51af-ae18-28c0a469b676", 144, 15493771],
  ["f2cbb2d8-56fa-5df2-8bf0-01652a8589fd", 120,  5560183],
  ["d481a3de-2a0a-525a-ba35-3037687a968d", 120,  5030481],
  ["5c914446-ac83-508a-83b6-775f9d6773f7",  96,  4485540],
  ["25e67094-bc0c-510e-a3ac-ba604344379d",  96,  6739275],
  ["a6bbec59-0984-5f1a-ad18-5fa30448b1ea",  72,  3841578],
  ["9d1fc3e4-575d-5a41-98a2-a0a491da4ebf", 120,  7031444],
  ["c324d138-1e3c-5f75-a711-ac694584bb0b",  72,  5222545],
  ["3279a55b-db54-578c-aba1-df57f24473b9",  96,  5825484],
  ["a01c69e6-7181-55c9-9978-279aa73e6cfb",  96,  6162457],
  ["3524db4f-1a37-5ce3-8de7-a9b8f045dce8",  72,  4945418],
  ["03321a7c-39b9-5444-95ce-acfba811a57b", 108,  5922589],
  ["7086b732-c185-54f1-a8d6-ec7366923769",  84,  4091233],
  ["e8bc50b3-6d8a-5c22-b608-6eb845d413e4",  96,  7299308],
  ["4d433696-eb5b-561a-83ba-e852d930a69a",  96,  5341524],
  ["2172f283-1862-5881-8716-25a9744369fa",  96,  4991584],
  ["7e6e23e6-b11c-5e47-a178-5f6475da8fe6",  96,  4261066],
  ["de2c110b-49e1-5134-8ff8-ff813ce3ed34",  72,  3669684],
  ["0a321603-7e1b-5a72-abf5-134b27e7c119",  72,  3542584],
  ["fec7a191-3542-5483-b8c2-5adcc30c23bf",  48,  3257595],
  ["039a17d6-cb5b-5618-a0bc-4b20f0e9d3bf",  48,  2694466],
  ["8c6300da-df2f-5faf-ab7e-ff2c87b5fe3c",  96,  2769678],
  ["deef37dd-b6e6-5ba9-8643-acde5f5811c4", 240, 13275076],
  ["c3ebf718-3626-5624-8ce0-dd5608959ce2",  96,  2837086],
] as const;

const numberLabel = (n: number) => String(n).padStart(2, "0");
const shots = shotBindings.map(([id, frames], index) => ({
  id, shotNumber: index + 1, videoR2Key: prefix + numberLabel(index + 1) + ".mp4", frames,
}));
const sizes = new Map([[masterR2Key, 167737965]]);
shots.forEach((s, index) => sizes.set(s.videoR2Key, shotBindings[index][2]));

async function isSynced({ DB, MEDIA }: Env): Promise<boolean> {
  const { objects } = await MEDIA.list({ prefix, include: ["httpMetadata"], limit: 64 });
  const media = new Map(objects.map(o => [o.key, o]));
  for (const [key, bytes] of sizes) {
    const object = media.get(key);
    if (object?.size !== bytes || (object.httpMetadata?.contentType ?? "video/mp4") !== "video/mp4") return false;
  }

  // Read the draft and the upload registry in a single D1 snapshot. Select
  // every shot in the project's episode slot so duplicates also invalidate it.
  const [storyboard, assets] = await DB.batch<Record<string, unknown>>([
    DB.prepare(`
      SELECT s.id, s.shot_number, s.episode_id, s.status, s.duration_sec, s.video_r2_key, s.keyframe_r2_key
      FROM studio_shots s JOIN episodes e ON e.project_id=s.project_id AND e.episode_number=s.episode_number
      JOIN projects p ON p.id=e.project_id JOIN brands b ON b.project_id=p.id
      WHERE b.id='chronicles_of_arda' AND e.project_id=? AND e.id=? AND e.episode_number=?
        AND e.title='The Silmarillion Illustrated · Trailer · C++ review'
        AND e.status='draft' AND e.ready_shots=0 AND e.total_shots=28
        AND NOT EXISTS (SELECT 1 FROM episodes other WHERE other.project_id=e.project_id
          AND other.episode_number=e.episode_number AND other.id<>e.id)
      ORDER BY s.shot_number LIMIT 29`).bind(projectId, episodeId, episodeNumber),
    DB.prepare(`
      SELECT r2_key, size_bytes FROM media_assets
      WHERE project_id=? AND episode_id=? AND kind='video' AND category='labs'
        AND content_type='video/mp4' AND r2_key IN (${Array(sizes.size).fill("?").join(",")})`)
      .bind(projectId, episodeId, ...sizes.keys()),
  ]);
  const registered = new Map(assets.results.map(row => [row.r2_key, row.size_bytes]));
  for (const [key, bytes] of sizes) if (registered.get(key) !== bytes) return false;

  return storyboard.results.length === shots.length && shots.every(({ id, shotNumber, frames }, index) => {
    const row = storyboard.results[index];
    const label = numberLabel(shotNumber);
    return row.id === id && row.episode_id === episodeId && row.shot_number === shotNumber
      && row.status === "motion_review" && row.duration_sec === frames / 24
      && row.video_r2_key === source + "videos/shot_" + label + ".mp4"
      && row.keyframe_r2_key === source + "frames/" + label + ".jpg";
  });
}

type Edit = { startFrame: number; endFrame: number; brightness: number; note: string };
type Update = { version: string; shotNumber: number; edit: Edit };
type JsonResponse = (data: unknown, status?: number, headers?: Record<string, string>) => Response;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function validEdit(shotNumber: number, edit: unknown): edit is Edit {
  const shot = shots[shotNumber - 1];
  if (!shot || !isRecord(edit) || Object.keys(edit).length !== 4) return false;
  const { startFrame, endFrame, brightness, note } = edit;
  return integer(startFrame) && integer(endFrame) && startFrame >= 0
    && startFrame < endFrame && endFrame <= shot.frames
    && integer(brightness) && brightness >= 50 && brightness <= 150
    && typeof note === "string" && note.length <= 1200;
}

function validEdits(value: unknown): value is Record<string, Edit> {
  return isRecord(value) && Object.entries(value).every(([key, edit]) =>
    String(Number(key)) === key && validEdit(Number(key), edit));
}

// The Worker has already verified the Studio session or paired Worker token.
// A save additionally requires the signed-in director's same-origin request.
export async function trailerCut(request: Request, env: Env, signedIn: boolean, json: JsonResponse) {
  const fail = (status: number, error: string) => json({ ok: false, error }, status);
  const conflict = () => fail(409, "The review changed. Reload the cut before saving.");
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "PUT") {
    return json({ ok: false, error: "Unsupported method." }, 405, { Allow: "GET, PUT" });
  }
  if (url.search) return fail(400, "Unexpected review parameters.");

  let update: Update | undefined;
  if (request.method === "PUT") {
    if (!signedIn || url.protocol !== "https:" || request.headers.get("Origin") !== url.origin) {
      return fail(403, "Save from the signed-in Studio dashboard.");
    }
    if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") || "")) {
      return fail(415, "Send the edit as JSON.");
    }
    if (Number(request.headers.get("Content-Length")) > 8192) return fail(413, "Edit too large.");
    const body = await request.text();
    if (body.length > 8192) return fail(413, "Edit too large.");
    let input: unknown;
    try { input = JSON.parse(body); } catch { return fail(400, "Invalid JSON."); }
    if (!isRecord(input) || Object.keys(input).length !== 4 || typeof input.version !== "string"
        || !integer(input.shotNumber) || !validEdit(input.shotNumber, input.edit)) {
      return fail(400, "Invalid shot, trim, brightness or note.");
    }
    if (input.revision !== revision) return conflict();
    update = { version: input.version, shotNumber: input.shotNumber, edit: input.edit };
  }

  try {
    if (!await isSynced(env)) return fail(409, "This cut is not synced to the current storyboard.");
    const saved = await env.MEDIA.get(editsKey);
    const edits = saved ? await saved.json<unknown>() : {};
    if (!validEdits(edits)) return fail(409, "Could not verify the saved edits.");
    const version = saved?.etag ?? "initial";
    if (!update) {
      return json({ ok: true, projectId, episodeId, episodeNumber, revision, masterR2Key, shots, version, edits });
    }
    if (version !== update.version) return conflict();

    // Compare the read ETag in R2 itself so simultaneous saves, including
    // concurrent first saves, never overwrite a newer set of director edits.
    edits[update.shotNumber] = update.edit;
    const result = await env.MEDIA.put(editsKey, JSON.stringify(edits), {
      onlyIf: saved ? { etagMatches: saved.etag } : { etagDoesNotMatch: "*" },
      httpMetadata: { contentType: "application/json", cacheControl: "private, no-store" },
    });
    return result ? json({ ok: true, version: result.etag }) : conflict();
  } catch {
    return fail(503, "Trailer review storage is unavailable.");
  }
}
