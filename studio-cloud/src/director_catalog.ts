type Row = Record<string, unknown>;

// The catalog has a distinct read-only audience. Never spread a heartbeat,
// provider row, dependency audit or diagnostics bundle into this response.
function text(value: unknown, pattern: RegExp, limit = 160) {
  if (typeof value !== "string" || value.length > limit || value.includes(".."))
    return "";
  if (/(?:^|\s)(?:sk-|hf_|ghp_|Bearer\s|AIza)|[A-Za-z0-9_-]{48,}/i.test(value))
    return "";
  return pattern.test(value) ? value : "";
}

const id = /^[\w.-]+$/;
const name = /^[\p{L}\p{N} ()+.,&'·–×_-]+$/u;
const repo = /^[a-z0-9][\w.-]*(?:\/[a-z0-9][\w.-]*)?$/i;
const providerModel = /^[a-z0-9][\w.-]*(?:\/[a-z0-9][\w.-]*){0,6}$/i;
const adapter = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\.safetensors$/;

// Only known status messages cross this boundary. A dependency exception
// could otherwise include a filesystem path or credential.
const reasons = new Set([
  "Select an image-to-video model in Companion.",
  "Complete model installation and dependency checks in Companion.",
  "Install the local ltx-2-mlx engine.",
  "Install sd-cli on the Companion host before rendering.",
  "A CUDA or Metal device is required.",
  "Companion is paused.",
  "Companion is busy.",
]);

export function directorVideo(value: unknown) {
  if (!value || typeof value !== "object") return;
  const v = value as Row;
  const engine = v.engine;
  if (engine !== "mlx" && engine !== "sd-cli" && engine !== "diffusers") return;
  const model = text(v.model, repo);
  const imageToVideo = v.imageToVideo === true;
  const ready = !!model && imageToVideo && v.ready === true && !v.reason;
  const reason =
    typeof v.reason === "string" && reasons.has(v.reason)
      ? v.reason
      : "Check the selected model in Companion.";
  const files =
    engine === "diffusers" && Array.isArray(v.loras)
      ? v.loras.slice(0, 120)
      : [];
  const loras = [
    ...new Set(files.map((item) => text(item, adapter, 132)).filter(Boolean)),
  ].slice(0, 64);
  return {
    model,
    engine,
    imageToVideo,
    ready,
    reason: ready ? "" : reason,
    loras,
  };
}

function workerEntry(row: Row) {
  const workerId = text(row.worker_id, id, 80);
  if (!workerId) return [];
  let meta: Row = {};
  try {
    meta = JSON.parse(String(row.metadata_json || "{}")) || {};
  } catch {
    /* Older workers may have no inventory. */
  }
  const last = String(row.last_seen_at || "");
  const seen = Date.parse(
    last.endsWith("Z") ? last : last.replace(" ", "T") + "Z",
  );
  const online = Number.isFinite(seen) && Math.abs(Date.now() - seen) < 45000;
  const video = directorVideo(meta.directorVideo);
  if (video && (!online || row.paused || row.busy)) {
    video.ready = false;
    video.reason = !online
      ? "Companion is offline."
      : row.paused
        ? "Companion is paused."
        : "Companion is busy.";
  }
  const models = (
    Array.isArray(meta.models) ? meta.models.slice(0, 120) : []
  ).flatMap((m) => {
    const modelId = text(m?.id, repo);
    const kind = text(m?.kind, /^[a-z_]+$/, 24);
    if (!modelId || !kind) return [];
    return [
      {
        id: modelId,
        name: text(m.name, name) || modelId,
        kind,
        downloaded: m.downloaded === true,
      },
    ];
  });
  return [
    {
      id: workerId,
      name: text(row.worker_name, name, 120) || workerId,
      online,
      directorVideo: video,
      models,
    },
  ];
}

export async function readDirectorCatalog(db: D1Database) {
  const [workers, providers] = await Promise.all([
    db
      .prepare(
        `SELECT worker_id, worker_name, last_seen_at, paused, busy, metadata_json
                FROM gpu_workers ORDER BY last_seen_at DESC LIMIT 64`,
      )
      .all<Row>(),
    db
      .prepare(
        `SELECT provider_id, display_name, default_model, enabled FROM api_providers
                WHERE category IN ('video', 'gateway') ORDER BY display_name LIMIT 100`,
      )
      .all<Row>(),
  ]);
  return {
    workers: workers.results.flatMap(workerEntry),
    providers: providers.results.flatMap((p) => {
      const providerId = text(p.provider_id, id, 64);
      if (!providerId) return [];
      // Provider marketing names often contain parenthetical descriptions with slashes.
      const display = String(p.display_name || "").split(" (")[0];
      return [
        {
          id: providerId,
          name: text(display, name) || providerId,
          model: text(p.default_model, providerModel),
          enabled: p.enabled === 1,
        },
      ];
    }),
  };
}
