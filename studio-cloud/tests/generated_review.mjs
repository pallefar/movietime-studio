// Node 24, offline. Use the actual Worker and schema with SQLite and an in-memory object store.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { shotBindings } from "../src/generated_review.ts";
import { createSessionCookie } from "../src/auth.ts";

const hooks = registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith("./") && !spec.endsWith(".ts") && ctx.parentURL?.endsWith(".ts") ? spec + ".ts" : spec, ctx);
  },
});
const { default: worker } = await import("../src/worker.ts");
hooks.deregister();

const projectId = "5c5af5a5-878c-466f-b648-4421502771f7";
const episodeId = "623c0fcb-cf7d-5a86-96d1-1334f7cb0656";
const revision = "7c69788abf2a0ccf";
const source = `projects/${projectId}/reviews/silmarillion/22a1db1de12a6173/`;
const prefix = source + "edits/" + revision + "/";
const master = prefix + "master.mp4";
const sidecar = source + "edits/" + revision + ":review.json";
const origin = "https://studio.example.invalid";
const path = "/api/director/trailer-cut";
const edit = { startFrame: 0, endFrame: 96, brightness: 100, note: "Hold this frame." };
const input = { revision, shotNumber: 1, version: "initial", edit };

async function fixture(t) {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected external request"));
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  db.exec("ALTER TABLE media_assets ADD COLUMN category TEXT");
  db.prepare("INSERT INTO projects(id,title) VALUES(?, 'Arda')").run(projectId);
  db.prepare(`INSERT INTO episodes(id, project_id, episode_number, title, total_shots)
    VALUES(?, ?, 91, 'The Silmarillion Illustrated · Trailer · C++ review', 28)`).run(episodeId, projectId);
  const insertShot = db.prepare(`INSERT INTO studio_shots(id,project_id,episode_id,episode_number,
    shot_number,status,duration_sec,video_r2_key,keyframe_r2_key,prompt)
    VALUES(?,?,?,91,?,'motion_review',?,?,?,'private test prompt')`);
  const insertMedia = db.prepare(`INSERT INTO media_assets(id,project_id,episode_id,title,
    r2_key,content_type,size_bytes,category) VALUES(?,?,?,'test',?,'video/mp4',?,'labs')`);
  const objects = new Map();
  function addVideo(key, size) {
    objects.set(key, { key, size, httpMetadata: { contentType: "video/mp4" } });
    insertMedia.run(key, projectId, episodeId, key, size);
  }
  addVideo(master, 167737965);
  shotBindings.forEach(([id, frames, size], i) => {
    const n = String(i + 1).padStart(2, "0");
    insertShot.run(id, projectId, episodeId, i + 1, frames / 24,
      source + "videos/shot_" + n + ".mp4", source + "frames/" + n + ".jpg");
    addVideo(prefix + n + ".mp4", size);
  });
  const state = { lists: 0, reads: 0, writes: [], saved: null, compete: false };
  const env = {
    SESSION_SECRET: "fixture-test-secret", WORKER_API_TOKEN: "fixture-worker", DIRECTOR_CATALOG_TOKEN: "fixture-catalog",
    DB: {
      prepare(sql) {
        assert.match(sql, /^\s*SELECT /);
        assert.doesNotMatch(sql, /provider|prompt|api_key|job/i);
        return { bind: (...args) => () => ({ results: db.prepare(sql).all(...args) }) };
      },
      batch: statements => statements.map(select => select()),
    },
    MEDIA: {
      async list(options) {
        assert.equal(options.prefix, prefix);
        state.lists++;
        return { objects: [...objects.values()] };
      },
      async get(key) {
        assert.equal(key, sidecar);
        state.reads++;
        const snapshot = state.saved;
        return snapshot && { etag: snapshot.etag, json: async () => JSON.parse(snapshot.value) };
      },
      async put(key, value, { onlyIf, httpMetadata }) {
        assert.equal(key, sidecar);
        assert.equal(httpMetadata.cacheControl, "private, no-store");
        state.writes.push(onlyIf);
        if (state.compete) state.saved = { etag: "competing", value: JSON.stringify({ 2: edit }) };
        if (state.saved ? onlyIf.etagMatches !== state.saved.etag : onlyIf.etagDoesNotMatch !== "*") return null;
        return state.saved = { etag: "v" + state.writes.length, value };
      },
    },
  };
  const cookie = (await createSessionCookie("director@example.invalid", "admin", env.SESSION_SECRET, true)).split(";")[0];
  async function send(status, data, { method = data === undefined ? "GET" : "PUT", auth = "admin",
    route = path, from = origin, mime = "application/json" } = {}) {
    const headers = { "Content-Type": mime };
    if (from) headers.Origin = from;
    if (auth === "admin") headers.Cookie = cookie;
    else if (auth) headers.Authorization = "Bearer fixture-" + auth;
    const body = typeof data === "string" ? data : JSON.stringify(data);
    const response = await worker.fetch(new Request(origin + route, { headers, method, body }), env);
    const text = await response.text();
    assert.equal(response.status, status, text);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.doesNotMatch(text, /private test prompt|fixture-test-secret|fixture-worker/);
    const value = JSON.parse(text);
    assert.equal(value.ok, status === 200);
    return value;
  }
  return { db, objects, state, send };
}

test("only authenticated readers see the matching cut and GET never writes", async t => {
  const { send, state } = await fixture(t);
  for (const auth of ["", "catalog"]) await send(401, undefined, { auth });
  await send(405, undefined, { method: "DELETE" });
  await send(400, undefined, { route: path + "?episode=92" });
  await send(403, undefined, { route: "/public/media/" + master, auth: "" });
  assert.equal(state.lists, 0);
  // Computed independently from the approved frame counts, original IDs and transfer sizes.
  assert.equal(createHash("sha256").update(JSON.stringify(shotBindings)).digest("hex"),
    "b387549800114b4ded1161f947c89735eecd6b0e9f7a9e165098515742325478");
  const shots = shotBindings.map(([id, frames], i) => ({
    id, frames, shotNumber: i + 1, videoR2Key: prefix + String(i + 1).padStart(2, "0") + ".mp4",
  }));
  assert.equal(shots.reduce((sum, s) => sum + s.frames, 0), 2880);
  for (const auth of ["admin", "worker"]) {
    assert.deepEqual(await send(200, undefined, { auth }), {
      ok: true, revision, projectId, episodeId, episodeNumber: 91, masterR2Key: master, shots, edits: {}, version: "initial",
    });
  }
  assert.equal(state.writes.length, 0);
});

test("incomplete or changed uploads and changed C++ drafts block GET and PUT", async t => {
  const { db, objects, send, state } = await fixture(t);
  for (const change of [
    "DELETE FROM media_assets WHERE r2_key LIKE '%/master.mp4'",
    "DELETE FROM media_assets WHERE r2_key LIKE '%/28.mp4'",
    ...["project_id='other'", "episode_id='other'", "kind='image'", "content_type='audio/mp4'",
      "category='assets'", "size_bytes=size_bytes-1"].map(s => "UPDATE media_assets SET " + s + " WHERE r2_key LIKE '%/15.mp4'"),
    ...["status='ready'", "shot_number=20", "id='other'", "episode_id='other'", "duration_sec=4",
      "video_r2_key='other'", "keyframe_r2_key='other'"].map(s => "UPDATE studio_shots SET " + s + " WHERE shot_number=16"),
    "UPDATE episodes SET status='ready'", "UPDATE episodes SET episode_number=92", "UPDATE episodes SET ready_shots=1",
    "INSERT INTO episodes(id,project_id,episode_number,title) SELECT 'other',project_id,91,title FROM episodes",
  ]) {
    db.exec("BEGIN; " + change);
    await send(409);
    await send(409, input);
    db.exec("ROLLBACK");
  }
  objects.get(master).size++;
  await send(409);
  objects.get(master).size--;
  objects.delete(prefix + "01.mp4");
  await send(409);
  assert.equal(state.reads, 0);
  assert.equal(state.writes.length, 0);
});

test("only explicit same-origin signed-in edits are accepted", async t => {
  const { send, state } = await fixture(t);
  await send(401, input, { auth: "" });
  await send(403, input, { auth: "worker" });
  await send(403, input, { from: "" });
  await send(403, input, { from: origin + ".other.invalid" });
  await send(415, input, { mime: "text/plain" });
  await send(413, " ".repeat(8193));
  await send(400, "{");
  await send(409, { ...input, revision: "other" });
  for (const change of [{ shotNumber: 0 }, { shotNumber: 29 }, { shotNumber: "2" }, { shotNumber: 1.1 },
    { key: "another/file" }, { approved: true }, { edit: null }, { version: 123 }]) await send(400, { ...input, ...change });
  for (const fields of [{ startFrame: -1 }, { startFrame: 1.5 }, { endFrame: 96.1 }, { endFrame: 97 },
    { endFrame: 0 }, { brightness: 49 }, { brightness: 99.5 }, { brightness: 151 }, { brightness: "100" },
    { note: 123 }, { note: "x".repeat(1201) }, { videoR2Key: "other" }]) {
    await send(400, { ...input, edit: { ...edit, ...fields } });
  }
  assert.equal(state.lists, 0);
  assert.equal(state.writes.length, 0);
});

test("a save changes only the sidecar, preserves other shots, and rejects stale versions", async t => {
  const { send, state } = await fixture(t);
  const first = { ...input, edit: { ...edit, brightness: 50, note: "x".repeat(1200) } };
  assert.deepEqual(await send(200, first), { ok: true, version: "v1" });
  await send(409, input);
  const second = { ...input, version: "v1", shotNumber: 16, edit: { ...edit, startFrame: 107, endFrame: 108, brightness: 150 } };
  assert.deepEqual(await send(200, second), { ok: true, version: "v2" });
  assert.deepEqual(state.writes, [{ etagDoesNotMatch: "*" }, { etagMatches: "v1" }]);
  assert.deepEqual((await send(200)).edits, { 1: first.edit, 16: second.edit });
  await send(400, undefined, { route: "/api/r2/object/" + sidecar });
  state.saved.value = '{"1":{"unexpected":"field"}}';
  await send(409);
  await send(409, { ...input, version: "v2" });
  assert.equal(state.writes.length, 2);
});

test("competing first writes and later saves return conflicts", async t => {
  const { send, state } = await fixture(t);
  for (const saved of [null, { etag: "v1", value: "{}" }]) {
    state.saved = saved;
    state.compete = true;
    await send(409, { ...input, version: saved?.etag ?? "initial" });
    assert.deepEqual((await send(200)).edits, { 2: edit });
  }
  assert.deepEqual(state.writes, [{ etagDoesNotMatch: "*" }, { etagMatches: "v1" }]);
});
