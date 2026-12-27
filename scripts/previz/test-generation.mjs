// Node 24 + FFmpeg/ffprobe. Run with node --test scripts/previz/test-generation.mjs.
// This suite calls the Next route directly. No database, worker or provider is needed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import http from "node:http";
import { registerHooks } from "node:module";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import ts from "typescript";

const shot = {
  id: "shot-1",
  projectId: "project-1",
  episodeId: "episode-1",
  durationSec: 5,
  cameraMove: "Push In",
};
const motionTakeId = randomUUID();
const dir = "projects/project-1/exports/director/" + motionTakeId;
const take = {
  id: motionTakeId,
  shotId: shot.id,
  duration: 20,
  blend: dir + "/scene.blend",
  video: dir + "/preview.mp4",
};
let record = take;
let activeShot = shot;
let activeTakeId = motionTakeId;
let provider = "mock";
let maxCreditsPerRun = 5000;
let adultShot = false;
const calls = [];
const history = [];

// Module doubles for the database, history writer and provider dispatch.
export const getSettings = async () => ({
  capabilityMap: { video: { provider } },
  gemini: { apiKey: "fixture", videoModel: "sample" },
  minimax: { apiKey: "fixture", videoModel: "sample" },
  vivix: {
    apiKey: "fixture",
    videoModel: "vivix-w1.2",
    resolution: "1080p",
    maxCreditsPerRun,
    qaAutoRetry: true,
    fallbackToLocalLtx: true,
  },
});
export const getProject = async (id) => ({ id, aspectRatio: "16:9" });
export const getShot = async (id) => (id === activeShot.id ? activeShot : null);
export const listCharacters = async () => [
  { id: "bob", referenceImages: { front: "projects/project-1/portrait.jpg" } },
  { id: "alice", referenceImages: { front: "projects/project-1/second.jpg" } },
  { id: "foreign", referenceImages: { front: "projects/project-2/portrait.jpg" } },
];
export const recordTake = async (...args) => history.push(args);
let review;
export const savedDirection = async (id) => ({
  id, adult: adultShot && id === shot.id, prompt: "Close up", review,
});
export const directorDB = async () => ({
  query: async (sql, params) => {
    assert.match(sql, /id=\$1 AND project_id=\$2 AND episode_id=\$3/);
    assert.deepEqual(params.slice(1), [shot.projectId, shot.episodeId]);
    return { rows: params[0] === activeTakeId ? [{ take: record }] : [] };
  },
});
export async function routeVideoGeneration(req, settings) {
  calls.push({ req, settings });
  assert.equal(settings.capabilityMap.video.provider, provider);
  assert.deepEqual(fs.readFileSync(req.storyboardImageAbsPath), fs.readFileSync("frame.jpg"));
  fs.copyFileSync("output.mp4", req.outputAbsPath);
}

function fixtureModules() {
  const sources = new URL("../../src/", import.meta.url);
  const doubles = new Set(
    ["lib/db.ts", "lib/providers/router.ts", "lib/director-server.ts"].map((f) => new URL(f, sources).href),
  );
  return registerHooks({
    resolve(name, ctx, next) {
      if (name === "next/server") return next("next/server.js", ctx);
      let url;
      if (name.startsWith("@/")) url = new URL(name.slice(2) + ".ts", sources).href;
      else if (name.startsWith("./") && ctx.parentURL?.endsWith(".ts"))
        url = new URL(name + ".ts", ctx.parentURL).href;
      else return next(name, ctx);
      return { url: doubles.has(url) ? import.meta.url : url, shortCircuit: true };
    },
    load(url, ctx, next) {
      if (!url.startsWith(sources.href) || !url.endsWith(".ts")) return next(url, ctx);
      // The route imports TypeScript parameter properties, which need transformation.
      const source = ts.transpileModule(fs.readFileSync(new URL(url), "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      }).outputText;
      return { format: "module", source, shortCircuit: true };
    },
  });
}

test("Director generation", async (t) => {
  const previous = process.cwd();
  const temp = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), "studio-generate-")));
  const hooks = fixtureModules();
  t.after(() => {
    hooks.deregister();
    process.chdir(previous);
    fs.rmSync(temp, { recursive: true, force: true });
  });
  process.chdir(temp);
  const sockets = t.mock.method(Socket.prototype, "connect", () =>
    assert.fail("Unexpected network access"),
  );
  t.mock.method(globalThis, "fetch", async () => assert.fail("Unexpected provider call"));

  const { GET, POST } = await import("../../src/app/api/projects/[id]/director/generate/route.ts");
  const { getFfmpegBin } = await import("../../src/lib/ffmpeg.ts");
  const ffmpeg = (...args) =>
    execFileSync(getFfmpegBin(), [
      "-loglevel",
      "error",
      "-nostdin",
      "-f",
      "lavfi",
      "-i",
      "color=size=64x64:rate=1",
      ...args,
    ]);
  ffmpeg("-frames:v", "1", "frame.jpg");
  ffmpeg("-t", "4", "-c:v", "mpeg4", "output.mp4");
  fs.mkdirSync("data/" + dir, { recursive: true });
  fs.copyFileSync("frame.jpg", "data/projects/project-1/portrait.jpg");
  const url = "http://localhost/api/projects/project-1/director/generate";
  const ctx = { params: Promise.resolve({ id: shot.projectId }) };
  const body = {
    provider: "gemini",
    model: "sample",
    shotId: shot.id,
    prompt: "Close up",
    frame: "data:image/jpeg;base64," + fs.readFileSync("frame.jpg", "base64"),
    confirm: true,
    durationSec: 7.5,
  };
  async function submit(patch, status, headers = {}, context = ctx) {
    const response = await POST(
      new Request(url, {
        method: "POST",
        body: JSON.stringify({ ...body, ...patch }),
        headers: { "content-type": "application/json", ...headers },
      }),
      context,
    );
    const json = await response.json();
    assert.equal(response.status, status, JSON.stringify(json));
    return json;
  }
  await t.test("blocks unapproved, stale, cross-project and invalid requests before dispatch", async () => {
    const status = await (await GET(new Request(url), ctx)).json();
    assert.equal(status.ready, false);
    assert.equal(JSON.stringify(status).includes("fixture"), false);
    await submit({}, 409);
    provider = "gemini";
    for (const invalid of [
      { confirm: false },
      { durationSec: 31 },
      { adult: true },
      { adult: true, adultsConfirmed: false },
      { frame: "data:image/jpeg;base64,/9jA/9k=" },
      { castIds: ["bob"] },
      { motionTakeId },
      { motionTakeId: "../../x" },
      { workerId: "gpu_1" },
    ])
      await submit(invalid, 400);
    await submit({ shotId: "absent" }, 404);
    await submit({}, 404, {}, { params: Promise.resolve({ id: "other" }) });
    await submit({}, 403, { "sec-fetch-site": "cross-site" });
    await submit({}, 415, { "content-type": "text/plain" });
    await submit({ model: "other" }, 409);
    assert.equal(calls.length, 0);
  });
  await t.test("blocks unsaved approvals and changed wording before either renderer", async () => {
    review = {};
    try {
      assert.match((await submit({}, 409)).error, /approve this exact prompt/);
      review = { approvedPrompt: "Close up" };
      await submit({ prompt: "Revised" }, 409);
      await submit({ prompt: "Revised", provider: "companion", workerId: "gpu_1" }, 409);
      assert.equal(calls.length, 0);
    } finally { review = undefined; }
  });
  await t.test("saved age flags cannot be cleared by a generation request", async () => {
    adultShot = true;
    try {
      await submit({}, 409);
      await submit({ adult: false, adultsConfirmed: true }, 409);
      await submit({ adult: true, adultsConfirmed: true, prompt: "Actor aged 17" }, 400);
      assert.equal(calls.length, 0);
    } finally {
      adultShot = false;
    }
  });
  await t.test("measures actual output and records separate takes without overwriting media", async () => {
    provider = "gemini";
    const a = await submit({}, 201);
    assert.equal(a.durationSec, 4);
    assert.equal(calls.at(-1).req.durationSec, 7.5);
    assert.equal(a.take.video, a.video);
    assert.deepEqual(history.at(-1), [shot.projectId, shot.episodeId, a.take]);
    provider = "minimax_h3";
    const b = await submit({ provider }, 201);
    assert.notEqual(a.video, b.video);
    assert.ok(fs.existsSync(join("data", a.video)));
  });
  await t.test(
    "Vivix binds approved cast and camera references, disables automatic retries and enforces the credit cap",
    async () => {
      provider = "vivix_w1";
      const vivix = { provider, model: "vivix-w1.2", castIds: ["bob"] };
      const before = calls.length;
      await submit({ ...vivix, castIds: ["foreign"] }, 400);
      maxCreditsPerRun = 0;
      await submit(vivix, 409);
      assert.equal(calls.length, before);
      maxCreditsPerRun = 5000;
      await submit(vivix, 201);
      const { req, settings } = calls.at(-1);
      assert.equal(settings.vivix.qaAutoRetry, false);
      assert.equal(settings.vivix.fallbackToLocalLtx, false);
      assert.equal(settings.vivix.conditioningMode, "multimodal_refs");
      assert.deepEqual(req.referenceImageAbsPaths, [
        join(temp, "data/projects/project-1/portrait.jpg"),
        req.storyboardImageAbsPath,
      ]);
    },
  );
  await t.test(
    "validates Blender ownership, motion file and duration, including trimmed reference costs",
    async () => {
      provider = "vivix_w1";
      const withMotion = { provider, model: "vivix-w1.2", castIds: ["bob"], motionTakeId };
      const before = calls.length;
      await submit({ ...withMotion, motionTakeId: randomUUID() }, 400);
      await submit(withMotion, 400);
      const video = join(temp, "data", take.video);
      ffmpeg("-t", "20", "-c:v", "mpeg4", "motion.mp4");
      fs.symlinkSync(join(temp, "motion.mp4"), video);
      await submit(withMotion, 400);
      fs.unlinkSync(video);
      fs.copyFileSync("motion.mp4", video);
      for (const invalid of [
        { shotId: "" },
        { shotId: "other-id" },
        { duration: 12 },
        { video: dir + "/../x.mp4" },
        { id: randomUUID() },
        { blend: undefined },
      ]) {
        record = { ...take, ...invalid };
        await submit(withMotion, 400);
      }
      record = take;
      maxCreditsPerRun = 200;
      await submit(withMotion, 409);
      assert.equal(calls.length, before);
      // 490 credits covers the 14.5-second reference but not the full 20-second source.
      maxCreditsPerRun = 490;
      await submit({ ...withMotion, frame: undefined }, 400);
      await submit(withMotion, 201);
      await submit({ ...withMotion, castIds: [] }, 201);
      assert.equal(calls.length, before + 2);
      for (const c of calls.slice(before)) {
        assert.equal(c.settings.vivix.conditioningMode, "multimodal_refs");
        assert.deepEqual(c.req.referenceVideoAbsPaths, [video]);
        assert.equal(c.req.referenceImageAbsPaths.at(-1), c.req.storyboardImageAbsPath);
      }
      assert.equal(calls.at(-2).req.referenceImageAbsPaths.length, 2);
      assert.equal(calls.at(-1).req.referenceImageAbsPaths.length, 1);
    },
  );
  await t.test(
    "Vivix accepts only the reviewed, shot-specific C++ clip and cast",
    async (tc) => {
      const saved = { record, activeShot, activeTakeId, provider, review, maxCreditsPerRun };
      tc.after(() => {
        ({ record, activeShot, activeTakeId, provider, review, maxCreditsPerRun } = saved);
      });
      provider = "vivix_w1";
      maxCreditsPerRun = 5000;
      activeTakeId = randomUUID();
      // Unlike Blender, the raw take is numbered inside a separate batch directory.
      const batch = "projects/project-1/exports/director/" + randomUUID();
      const cpp = {
        id: activeTakeId, shotId: shot.id, duration: 4,
        video: batch + "/01.mp4", poster: batch + "/01.jpg",
      };
      const input = {
        provider, model: "vivix-w1.2", motionTakeId: cpp.id, durationSec: 4, castIds: ["bob"],
      };
      const original = {
        ...shot, shotNumber: 1, durationSec: 4, characterIds: ["bob"],
        videoPath: cpp.video, storyboardImagePath: cpp.poster,
      };
      const approved = { takeId: cpp.id, still: cpp.poster, note: "", approvedPrompt: body.prompt };
      const local = (path) => join(temp, "data", path);
      fs.mkdirSync(local(batch), { recursive: true });
      fs.copyFileSync("frame.jpg", local("projects/project-1/second.jpg"));
      fs.copyFileSync("frame.jpg", local(cpp.poster));
      fs.copyFileSync("output.mp4", local(cpp.video));
      const before = calls.length;
      const previousHistory = history.length;
      const reset = () => {
        record = cpp;
        review = approved;
        activeShot = original;
        maxCreditsPerRun = 5000;
      };
      const blocked = async (patch = {}, status = 400) => {
        await submit({ ...input, ...patch }, status);
        assert.equal(calls.length, before, "invalid C++ reference reached provider");
        assert.equal(history.length, previousHistory);
      };
      await tc.test("requires a saved approval and the exact reviewed take", async () => {
        reset();
        await blocked({ confirm: false }, 400);
        await blocked({ prompt: "Reworded" }, 409);
        review = { ...approved, approvedPrompt: undefined };
        await blocked({}, 409);
        review = undefined;
        await blocked();
        review = { ...approved, takeId: randomUUID() };
        await blocked();
        review = { ...approved, still: batch + "/02.jpg" };
        await blocked();
        reset();
        await blocked({ motionTakeId: randomUUID() });
      });
      await tc.test("rejects foreign, replaced and mistimed shots", async () => {
        reset();
        for (const change of [
          { shotId: "shot-2" }, { id: randomUUID() }, { duration: 3 },
          { poster: batch + "/02.jpg" },
        ]) {
          record = { ...cpp, ...change };
          await blocked();
        }
        reset();
        for (const change of [
          { videoPath: batch + "/02.mp4" },
          { storyboardImagePath: batch + "/02.jpg" },
          { shotNumber: 2 },
          { durationSec: 5 },
        ]) {
          activeShot = { ...original, ...change };
          await blocked({ durationSec: activeShot.durationSec });
        }
        reset();
        await blocked({ durationSec: 5 }, 409);
      });
      await tc.test("rejects matching database paths pointing at a master or another shot", async () => {
        for (const [folder, stem] of [
          [batch, "master"], [batch, "02"],
          ["projects/project-1/exports/director/not-a-batch", "01"],
          [batch.replace("project-1", "project-2"), "01"],
        ]) {
          fs.mkdirSync(local(folder), { recursive: true });
          const video = folder + "/" + stem + ".mp4";
          const poster = folder + "/" + stem + ".jpg";
          fs.copyFileSync("output.mp4", local(video));
          fs.copyFileSync("frame.jpg", local(poster));
          record = { ...cpp, video, poster };
          activeShot = { ...original, videoPath: video, storyboardImagePath: poster };
          review = { ...approved, still: poster };
          await blocked();
        }
      });
      await tc.test("rejects symlinks, mistimed clips and a renamed master with audio", async () => {
        reset();
        for (const [file, source] of [[cpp.video, "output.mp4"], [cpp.poster, "frame.jpg"]]) {
          fs.unlinkSync(local(file));
          fs.symlinkSync(join(temp, source), local(file));
          try {
            await blocked({ frame: undefined });
          } finally {
            fs.unlinkSync(local(file));
            fs.copyFileSync(source, local(file));
          }
        }
        ffmpeg("-t", "3", "-c:v", "mpeg4", "short.mp4");
        ffmpeg("-f", "lavfi", "-i", "anullsrc=r=8000:cl=mono",
          "-t", "4", "-c:v", "mpeg4", "-c:a", "aac", "master.mp4");
        try {
          for (const badClip of ["short.mp4", "master.mp4"]) {
            fs.copyFileSync(badClip, local(cpp.video));
            await blocked();
          }
        } finally {
          fs.copyFileSync("output.mp4", local(cpp.video));
        }
      });
      await tc.test("requires the assigned cast in order, even when other portraits exist", async () => {
        reset();
        for (const castIds of [undefined, [], ["alice"], ["bob", "alice"]])
          await blocked({ castIds }, 409);
        activeShot = { ...original, characterIds: ["bob", "alice"] };
        await blocked({ castIds: ["alice", "bob"] }, 409);
      });
      await tc.test("bills raw motion once and sends portraits before the camera frame", async () => {
        reset();
        // 5 billed seconds, image references and 4 raw video seconds cost 141.7 credits.
        maxCreditsPerRun = 141;
        assert.match((await submit(input, 409)).error, /credit cap/i);
        assert.equal(calls.length, before);
        maxCreditsPerRun = 142;
        const result = await submit({ ...input, frame: undefined }, 201);
        assert.equal(calls.length, before + 1);
        assert.equal(history.length, previousHistory + 1);
        assert.equal(result.take.shotId, shot.id);
        assert.notEqual(result.take.video, cpp.video);
        const { req, settings } = calls.at(-1);
        assert.equal(req.prompt, approved.approvedPrompt);
        assert.deepEqual(req.directorReferences, { portraitCount: 1, motion: true });
        assert.equal(req.durationSec, 4);
        assert.deepEqual(fs.readFileSync(req.storyboardImageAbsPath), fs.readFileSync(local(cpp.poster)));
        assert.deepEqual(req.referenceVideoAbsPaths, [local(cpp.video)]);
        assert.deepEqual(req.referenceImageAbsPaths, [
          local("projects/project-1/portrait.jpg"), req.storyboardImageAbsPath,
        ]);
        assert.equal(settings.vivix.conditioningMode, "multimodal_refs");
        assert.equal(settings.vivix.qaAutoRetry, false);
        assert.equal(settings.vivix.fallbackToLocalLtx, false);
      });
      await tc.test("accepts a manual frame and preserves both assigned portrait positions", async () => {
        reset();
        activeShot = { ...original, characterIds: ["bob", "alice"] };
        await submit({ ...input, castIds: ["bob", "alice"] }, 201);
        const { req } = calls.at(-1);
        assert.deepEqual(req.directorReferences, { portraitCount: 2, motion: true });
        assert.equal(req.prompt, approved.approvedPrompt);
        assert.deepEqual(req.referenceVideoAbsPaths, [local(cpp.video)]);
        assert.deepEqual(req.referenceImageAbsPaths, [
          local("projects/project-1/portrait.jpg"),
          local("projects/project-1/second.jpg"),
          req.storyboardImageAbsPath,
        ]);
      });
      await tc.test("allows a reviewed environment shot with no assigned cast", async () => {
        reset();
        activeShot = { ...original, characterIds: [] };
        await submit({ ...input, castIds: [], frame: undefined }, 201);
        const { req } = calls.at(-1);
        assert.deepEqual(req.directorReferences, { portraitCount: 0, motion: true });
        assert.deepEqual(req.referenceVideoAbsPaths, [local(cpp.video)]);
        assert.deepEqual(req.referenceImageAbsPaths, [req.storyboardImageAbsPath]);
      });
      await tc.test("explicit camera-only mode still accepts a manual frame", async () => {
        reset();
        await submit({ ...input, castIds: [], motionTakeId: undefined, frame: undefined }, 400);
        await submit({ ...input, castIds: [], motionTakeId: undefined }, 201);
        assert.deepEqual(calls.at(-1).req.referenceVideoAbsPaths, []);
      });
    },
  );
  await t.test(
    "Companion requires an approved I2V worker, model and adapter and never forwards internal flags",
    async (tc) => {
      const before = calls.length;
      const comp = {
        provider: "companion",
        workerId: "gpu_1",
        model: "model/ltx",
        adult: true,
        adultsConfirmed: true,
        durationSec: 4,
      };
      await submit(comp, 409);
      for (const invalid of [
        { workerId: undefined },
        { url: "https://bad.invalid" },
        { lora: "../path.safetensors" },
        { workerId: "http://unknown" },
        { apiKey: "fake" },
      ]) {
        await submit({ ...comp, ...invalid }, 400);
      }
      fs.writeFileSync(
        "data/gpu_workers.json",
        JSON.stringify([
          { id: "gpu_1", name: "Test", url: "http://camera.invalid:8789/" },
          { id: "bad", name: "Bad", url: "file:///etc/none" },
        ]),
      );
      let controller;
      tc.mock.method(globalThis, "fetch", async (u, opts) => {
        assert.equal(u, "http://camera.invalid:8789/health");
        assert.equal(opts.redirect, "error");
        return Response.json({ ok: true, directorVideo: controller });
      });
      const getStatus = async () => await (await GET(new Request(url + "?companion=1"), ctx)).json();
      const legacy = await getStatus();
      assert.equal(legacy.workers.length, 1);
      assert.equal(legacy.workers[0].ready, false);
      assert.equal(JSON.stringify(legacy).includes("http"), false);
      await submit(comp, 409);
      controller = {
        model: comp.model,
        engine: "diffusers",
        ready: true,
        imageToVideo: false,
        loras: ["ok.safetensors", "../bad.safetensors"],
      };
      await submit(comp, 409);
      controller.imageToVideo = true;
      assert.deepEqual((await getStatus()).workers[0].loras, ["ok.safetensors"]);
      await submit({ ...comp, model: "unapproved" }, 409);
      await submit({ ...comp, lora: "unapproved.safetensors" }, 409);
      await submit({ ...comp, castIds: ["bob"] }, 400);
      await submit({ ...comp, motionTakeId }, 400);
      const workerCalls = [];
      let responseStatus = 200;
      tc.mock.method(http, "request", (u, opts, done) => {
        assert.equal(u, "http://camera.invalid:8789/render/video");
        const ev = new EventEmitter();
        ev.end = (body) => {
          workerCalls.push(JSON.parse(body));
          const res = Readable.from(fs.readFileSync("output.mp4"));
          res.statusCode = responseStatus;
          res.headers = { "content-type": "video/mp4" };
          done(res);
        };
        return ev;
      });
      const rendered = await submit({ ...comp, lora: "ok.safetensors" }, 201);
      assert.equal(rendered.durationSec, 4);
      assert.equal(rendered.provider, "companion");
      assert.equal(workerCalls[0].lora, "ok.safetensors");
      assert.equal(workerCalls[0].keyframeBase64, fs.readFileSync("frame.jpg", "base64"));
      assert.equal(workerCalls[0].director, true);
      assert.equal(workerCalls[0].mode, "i2v");
      assert.equal(workerCalls[0].adult, undefined);
      assert.equal(workerCalls[0].adultsConfirmed, undefined);
      assert.equal(workerCalls[0].prompt, body.prompt);
      for (const engine of ["mlx", "sd-cli"]) {
        controller.engine = engine;
        assert.deepEqual((await getStatus()).workers[0].loras, []);
        await submit({ ...comp, lora: "ok.safetensors" }, 409);
        await submit(comp, 201);
      }
      responseStatus = 302;
      await submit(comp, 502);
      assert.equal(workerCalls.length, 4);
      assert.equal(calls.length, before);
    },
  );
  assert.equal(sockets.mock.callCount(), 0);
});
