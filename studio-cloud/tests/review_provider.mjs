// Node 24. Exercise the real Worker against an isolated D1-shaped SQLite fixture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

const hooks = registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith("./") && !spec.endsWith(".ts") && ctx.parentURL?.endsWith(".ts") ? spec + ".ts" : spec, ctx);
  },
});
const { default: worker } = await import("../src/worker.ts");
const { createSessionCookie } = await import("../src/auth.ts");
hooks.deregister();

function memoryDb(db) {
  return {
    prepare(sql) {
      let args = [];
      return {
        bind(...params) { args = params; return this; },
        async first() { return db.prepare(sql).get(...args) ?? null; },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async run() {
          const meta = db.prepare(sql).run(...args);
          return { success: true, meta };
        },
      };
    },
  };
}

const path = "/api/director/review-provider";
const episodeId = "623c0fcb-cf7d-5a86-96d1-1334f7cb0656";
const episodeNumber = 91;
const providerId = "vivix_direct";
const model = "vivix-w1.2";
const apiKey = "fixture-privately-stored-credential";
const replacement = "fixture-different-private-credential";
const pending = {
  episodeId, episodeNumber, providerId, model,
  hasKey: true, enabled: false, approved: false, scope: "episode", state: "pending_approval",
};

function seed(db) {
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  // Simulate deployment over the older workspace vault.
  db.exec("DROP TABLE IF EXISTS episode_video_providers");
  const { id: brand, project_id: projectId, name } = db.prepare(
    "SELECT id, project_id, name FROM brands WHERE id='chronicles_of_arda'",
  ).get();
  db.prepare("INSERT INTO projects(id,title) VALUES(?,?)").run(projectId, name);
  db.prepare(
    `INSERT INTO episodes(id,project_id,episode_number,title,status,total_shots,ready_shots)
     VALUES(?,?,?,?,'draft',28,0)`,
  ).run(episodeId, projectId, episodeNumber, "The Silmarillion Illustrated · Trailer · C++ review");
  const insert = db.prepare(
    `INSERT INTO studio_shots(id,project_id,episode_id,episode_number,shot_number,status,
     keyframe_r2_key,video_r2_key,prompt,duration_sec) VALUES(?,?,?,?,?,'motion_review',?,?,?,4)`,
  );
  for (let n = 1; n <= 28; n++) {
    const number = String(n).padStart(2, "0");
    const dir = "projects/" + projectId + "/reviews/silmarillion/0123456789abcdef/";
    insert.run("shot-" + number, projectId, episodeId, episodeNumber, n,
      dir + "frames/" + number + ".jpg", dir + "videos/shot_" + number + ".mp4", "Draft " + n);
  }
  return { brand, projectId };
}

test("a private Vivix review credential stays with the 28-shot draft and cannot start work", async t => {
  const net = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected external request"));
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { brand, projectId } = seed(db);
  const env = {
    DB: memoryDb(db),
    WORKER_API_TOKEN: "fixture-pairing-only",
    DIRECTOR_CATALOG_TOKEN: "fixture-catalog-only",
    SESSION_SECRET: "fixture-signing-material-for-in-memory-tests-only-2026",
  };
  const input = { projectId, episodeId, episodeNumber, providerId, model, apiKey };
  const storyboard = "/api/storyboard?brand=" + brand + "&episode=";
  const rows = table => db.prepare("SELECT * FROM " + table).all();
  const providers = rows("api_providers");
  const shots = rows("studio_shots");
  const episodes = rows("episodes");
  const stored = () => db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='episode_video_providers'",
  ).get() ? rows("episode_video_providers") : [];

  function privateOnly(text) {
    for (const secret of [apiKey, replacement, env.SESSION_SECRET, env.WORKER_API_TOKEN]) {
      assert.equal(text.includes(secret), false, "A plaintext credential escaped");
      assert.equal(text.includes(Buffer.from(secret).toString("base64")), false, "A credential was only encoded");
    }
  }
  async function request(route, data, status, opts = {}) {
    const { token = env.WORKER_API_TOKEN, mime = "application/json", scheme = "https",
      method = data === undefined ? "GET" : "POST" } = opts;
    const res = await worker.fetch(new Request(scheme + "://studio.invalid" + route, {
      method,
      headers: { "Content-Type": mime, ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(opts.cookie ? { Cookie: opts.cookie } : {}) },
      body: JSON.stringify(data),
    }), env);
    const text = await res.text();
    privateOnly(text);
    for (const row of stored()) assert.equal(text.includes(row.sealed_key), false);
    assert.equal(res.status, status, method + " " + route);
    assert.equal(res.headers.get("cache-control"), "no-store");
    return JSON.parse(text);
  }
  const save = (patch = {}, status = 200, opts) => request(path, { ...input, ...patch }, status, opts);
  const state = () => request(path, undefined, 200);

  await t.test("requires a worker token and secure JSON submission", async () => {
    for (const token of ["", "wrong", env.DIRECTOR_CATALOG_TOKEN]) {
      await request(path, undefined, 401, { token });
      await save({}, 401, { token });
    }
    await request(path, undefined, 405, { method: "DELETE" });
    const cookie = await createSessionCookie("review@studio.invalid", "admin", env.SESSION_SECRET, true);
    await save({}, 403, { token: "", cookie: cookie.split(";")[0] });
    await save({}, 400, { scheme: "http" });
    await save({}, 400, { mime: "text/plain" });
    assert.deepEqual(await state(), { ok: true, reviewProvider: null });
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='episode_video_providers'").get(), undefined);
    assert.deepEqual(stored(), []);
  });

  await t.test("rejects foreign episodes, alternate models and invalid credentials", async () => {
    for (const patch of [
      { projectId: crypto.randomUUID() }, { episodeId: crypto.randomUUID() }, { episodeNumber: 90 },
    ]) await save(patch, 409);
    for (const patch of [
      { providerId: "fal_gateway" }, { model: "vivix-unsupported" }, { model: "MiniMax-H3" },
      { apiKey: "" }, { apiKey: "   " }, { apiKey: "********" }, { apiKey: "redacted" },
      { enabled: true }, { approved: true },
    ]) await save(patch, 400);
    await save({ apiKey: "A".repeat(8192) }, 413);
    assert.deepEqual(stored(), []);
  });

  await t.test("requires an intact draft and one motion pair for every numbered shot", async () => {
    for (const sql of [
      "UPDATE episodes SET status='published'",
      "UPDATE episodes SET ready_shots=1",
      "UPDATE episodes SET title='Other draft'",
      "UPDATE episodes SET total_shots=29",
      "DELETE FROM studio_shots WHERE shot_number=28",
      "UPDATE studio_shots SET shot_number=27 WHERE shot_number=28",
      "UPDATE studio_shots SET shot_number=12.5 WHERE shot_number=12",
      "UPDATE studio_shots SET status='ready' WHERE shot_number=2",
      "UPDATE studio_shots SET episode_id='other' WHERE shot_number=3",
      "UPDATE studio_shots SET episode_number=90 WHERE shot_number=4",
      "UPDATE studio_shots SET project_id='other' WHERE shot_number=5",
      "UPDATE studio_shots SET keyframe_r2_key='' WHERE shot_number=6",
      "UPDATE studio_shots SET video_r2_key=NULL WHERE shot_number=7",
    ]) {
      db.exec("SAVEPOINT change");
      try {
        db.exec(sql);
        await save({}, 409);
        assert.deepEqual(stored(), [], sql);
      } finally {
        db.exec("ROLLBACK TO change; RELEASE change");
      }
    }
  });

  await t.test("creates one sealed record, accepts replay and refuses replacement", async () => {
    assert.deepEqual(await save(), { ok: true, reviewProvider: pending });
    const first = stored();
    assert.equal(first.length, 1);
    assert.deepEqual(await state(), { ok: true, reviewProvider: pending });
    assert.deepEqual(await save(), { ok: true, reviewProvider: pending });
    await save({ apiKey: replacement }, 409);
    await save({ model: "vivix-w1.2-fast" }, 409);
    await save({ providerId: "minimax_h3", model: "MiniMax-H3" }, 409);
    assert.deepEqual(stored(), first);
    assert.ok(first[0].sealed_key.length > 40);
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
      privateOnly(JSON.stringify(rows(name)));
    }
  });

  await t.test("tampering with sealed bytes prevents replay and never repairs or replaces the row", async () => {
    const [row] = stored();
    const sealed = Buffer.from(row.sealed_key, "base64");
    sealed[sealed.length - 1] ^= 1;
    db.exec("SAVEPOINT damage");
    try {
      db.prepare("UPDATE episode_video_providers SET sealed_key=?").run(sealed.toString("base64"));
      const damaged = stored();
      const error = await save({}, 500);
      assert.equal(error.ok, false);
      assert.deepEqual(stored(), damaged);
    } finally {
      db.exec("ROLLBACK TO damage; RELEASE damage");
    }
    assert.deepEqual(await save(), { ok: true, reviewProvider: pending });
  });

  await t.test("only this storyboard sees metadata and workers cannot use the key", async () => {
    const board = await request(storyboard + episodeNumber, undefined, 200);
    assert.deepEqual(board.reviewProvider, pending);
    assert.equal(board.shots.length, 28);
    const other = await request(storyboard + 90, undefined, 200);
    assert.equal(other.reviewProvider ?? null, null);
    await request("/api/workers/provider-creds?provider=" + providerId, undefined, 404);
    const workspace = await request("/api/director/review-status", undefined, 200);
    assert.equal(workspace.vivix.hasKey, false);
    for (const ref of [{ episodeId }, { shotId: shots[0].id }, { inputR2Key: shots[0].video_r2_key }]) {
      await request("/api/jobs", { projectId, jobType: "video", ...ref }, 409);
    }
    assert.deepEqual(rows("render_jobs"), []);
    assert.deepEqual(rows("api_providers"), providers);
    assert.deepEqual(rows("studio_shots"), shots);
    assert.deepEqual(rows("episodes"), episodes);
  });
  assert.equal(net.mock.callCount(), 0);
});
