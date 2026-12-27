// Run offline with Node 24 via node --test tests/director_catalog.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { directorVideo, readDirectorCatalog } from "../src/director_catalog.ts";

const video = {
  engine: "diffusers", model: "Lightricks/LTX-Video-0.9.7-distilled",
  imageToVideo: true, ready: true, reason: "", loras: ["Studio lens.safetensors"],
};

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const catalog = () => readDirectorCatalog({
    prepare(sql) {
      assert.match(sql, /^SELECT /i);
      assert.doesNotMatch(sql, /\*|api_key|api_secret|base_url/i);
      return { async all() { return { results: db.prepare(sql).all() }; } };
    },
  });
  const put = db.prepare("INSERT INTO gpu_workers (worker_id,worker_name,metadata_json) VALUES (?,?,?)");
  return { db, catalog, put };
}

test("only bounded, unique LoRA filenames for a supported engine are exposed", () => {
  const unsafe = ["../../private.safetensors", "C:\\private.safetensors", "/home/private.safetensors",
    "bad.zip", "sk-private.safetensors", "<script>.safetensors", "", null, { name: "private" }];
  assert.deepEqual(directorVideo({ ...video, loras: [...unsafe, ...video.loras, ...video.loras] }), video);
  assert.equal(directorVideo({ ...video, loras: Array.from({ length: 150 }, (_, i) => i + ".safetensors") }).loras.length, 64);
  for (const engine of ["sd-cli", "mlx"]) assert.deepEqual(directorVideo({ ...video, engine }).loras, []);
  assert.equal(directorVideo({ ...video, engine: "unknown" }), undefined);
});

test("incomplete or malformed capabilities cannot advertise readiness", () => {
  for (const patch of [{ ready: "false" }, { imageToVideo: false }, { model: "/debug/private" }, { reason: "unknown" }]) {
    assert.equal(directorVideo({ ...video, ...patch }).ready, false);
  }
  assert.equal(directorVideo({ ...video, reason: "A CUDA or Metal device is required." }).reason,
    "A CUDA or Metal device is required.");
  assert.doesNotMatch(directorVideo({ ...video, reason: "failure /debug/private" }).reason, /private/);
});

test("read-only projection excludes credentials, logs, local paths and unrelated providers", async t => {
  const { db, catalog, put } = fixture(t);
  const model = { id: video.model, name: "LTX", kind: "video", downloaded: true };
  put.run("studio_1", "Studio GPU", JSON.stringify({
    directorVideo: video, logs: ["private"], workerUrl: "https://private",
    models: [{ ...model, cachePath: "/private" }, { ...model, id: "/private/model" }],
  }));
  db.exec("UPDATE api_providers SET api_key='private', api_secret='private', base_url='https://private'");
  const result = await catalog();
  assert.deepEqual(result.workers, [
    { id: "studio_1", name: "Studio GPU", online: true, directorVideo: video, models: [model] },
  ]);
  assert.ok(result.providers.some(p => p.id === "fal_gateway" && p.model.includes("image-to-video")));
  assert.ok(result.providers.some(p => p.id === "vivix_direct"));
  assert.ok(!result.providers.some(p => p.id === "elevenlabs"));
  for (const p of result.providers) assert.deepEqual(Object.keys(p).sort(), ["enabled", "id", "model", "name"]);
  assert.doesNotMatch(JSON.stringify(result), /private|api_key|api_secret|cachePath/);
});

test("stale, paused and busy workers are unavailable even after a ready heartbeat", async t => {
  const { db, catalog, put } = fixture(t);
  put.run("studio_1", "Studio GPU", JSON.stringify({ directorVideo: video }));
  for (const [field, reason] of [["paused", "paused"], ["busy", "busy"], ["last_seen_at", "offline"]]) {
    db.exec("UPDATE gpu_workers SET paused=0, busy=0");
    db.exec("UPDATE gpu_workers SET " + field + "=" + (field === "last_seen_at" ? "datetime('now','-90 seconds')" : "1"));
    const [worker] = (await catalog()).workers;
    assert.equal(worker.online, reason !== "offline");
    assert.equal(worker.directorVideo.ready, false);
    assert.equal(worker.directorVideo.reason, "Companion is " + reason + ".");
  }
});

test("a legacy worker with malformed metadata still appears without invented models", async t => {
  const { catalog, put } = fixture(t);
  put.run("legacy", "Laptop", "{");
  const [worker] = (await catalog()).workers;
  assert.equal(worker.id, "legacy");
  assert.equal(worker.directorVideo, undefined);
  assert.deepEqual(worker.models, []);
});
