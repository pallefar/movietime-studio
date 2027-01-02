import fs from "node:fs";
import path from "node:path";
import { getSettings } from "./db";

/** Tripo3D's API (v3, prepaid). Docs: https://developers.tripo3d.ai/en/docs */
const API = () => process.env.MOVIETIME_TRIPO_API_URL || "https://openapi.tripo3d.ai/v3";
const MAX_MODEL_BYTES = 300 * 1024 * 1024;

export class TripoError extends Error {}
/** The task itself ended without a result, so waiting longer makes no sense. */
export class TripoTaskFailed extends TripoError {}

export const tripoKey = async () => (await getSettings()).tripo?.apiKey?.trim() || process.env.TRIPO_API_KEY?.trim() || "";

interface Answer {
  code?: number;
  message?: string;
  data?: Record<string, unknown>;
}

async function call(pathname: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const key = await tripoKey();
  if (!key) throw new TripoError("Add a Tripo API key under Models first");
  const res = await fetch(`${API()}${pathname}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(120_000) }).catch((err: Error) => {
    // Past the time limit, Tripo may have taken the order without the answer arriving here.
    if (err.name === "TimeoutError") throw new TripoError("Tripo did not answer in time. Look in your Tripo account whether the work was started before you try again.");
    throw new TripoError("Tripo could not be reached. Check the internet connection and try again.");
  });
  const body = (await res.json().catch(() => null)) as Answer | null;
  if (res.ok && body?.code === 0 && body.data) return body.data;
  if (res.status === 401) throw new TripoError("Tripo did not accept the API key");
  const why = body?.message?.slice(0, 200);
  if (res.status === 429) throw new TripoError("Tripo is busy with other work of this account. Try again in a minute.");
  throw new TripoError(why ? `Tripo said: ${why}` : `Tripo answered with an error (${res.status})`);
}

export async function uploadPicture(file: string): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(fs.readFileSync(file))], { type: "image/png" }), "picture.png");
  const { file_token: token } = await call("/files", { method: "POST", body: form });
  if (typeof token !== "string") throw new TripoError("Tripo did not take the picture");
  return token;
}

/** Starts a paid or free task and returns its id. */
export async function startTask(pathname: string, body: Record<string, unknown>): Promise<string> {
  const { task_id: id } = await call(pathname, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (typeof id !== "string") throw new TripoError("Tripo did not start the work");
  return id;
}

export interface TripoTask {
  done: boolean;
  progress: number;
  output: { model_url?: string; riggable?: boolean; rig_type?: string };
  /** In dollars, as Tripo reports it. */
  cost: number | null;
}

export async function readTask(id: string): Promise<TripoTask> {
  const t = await call(`/tasks/${encodeURIComponent(id)}`);
  if (["failed", "cancelled", "banned", "expired"].includes(String(t.status))) {
    throw new TripoTaskFailed(`Tripo could not finish this${t.error_message ? `: ${String(t.error_message).slice(0, 200)}` : ""}. Tripo does not charge for failed work.`);
  }
  if (t.files_expired === true) throw new TripoTaskFailed("Tripo has already deleted this result. It keeps files for 7 days.");
  const cost = t.currency === undefined || t.currency === "USD" ? Number(t.cost_amount ?? NaN) : NaN;
  return { done: t.status === "success", progress: Number(t.progress) || 0, output: (t.output ?? {}) as TripoTask["output"], cost: Number.isFinite(cost) ? cost : null };
}

/** Saves a GLB. Tripo's links are short-lived, so this happens as soon as a task is done. */
export async function downloadModel(url: string | undefined, to: string): Promise<void> {
  if (!url || (new URL(url).protocol !== "https:" && !process.env.MOVIETIME_TRIPO_API_URL)) throw new TripoError("Tripo finished without a model");
  const res = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new TripoError(`The model could not be downloaded (${res.status})`);
  if (Number(res.headers.get("content-length") || 0) > MAX_MODEL_BYTES) throw new TripoError("The model is over 300 MB");
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > MAX_MODEL_BYTES || data.toString("latin1", 0, 4) !== "glTF") throw new TripoError("Tripo sent something that is not a 3D model");
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(`${to}.tmp`, data);
  fs.renameSync(`${to}.tmp`, to);
}
