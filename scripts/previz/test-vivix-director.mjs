// Node 24, FFmpeg and ffprobe. All transport stays in memory, including file uploads.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("Director bindings and Vivix job serialization", async (t) => {
  const previous = process.cwd();
  const work = fs.mkdtempSync(join(tmpdir(), "director-vivix-"));
  t.after(() => {
    process.chdir(previous);
    fs.rmSync(work, { recursive: true, force: true });
  });
  // Keep the provider's upload cache isolated. Install the double before importing the provider.
  process.chdir(work);
  const files = [];
  const jobs = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://fixture.invalid/v1/videos/jobs") {
      jobs.push(JSON.parse(init.body).jobs[0]);
      // Stop after serialization, before polling or downloading.
      return Response.json({ code: 400, message: "offline fixture stop" }, { status: 400 });
    }
    const file = init.body.get("file");
    files.push({ url, name: file.name, bytes: Buffer.from(await file.arrayBuffer()) });
    return Response.json({ code: 0, data: { url: "fixture:" + file.name } });
  });
  const hooks = registerHooks({
    resolve(name, ctx, next) {
      return next(name === "./vivix-plan" ? "./vivix-plan.ts" : name, ctx);
    },
  });
  t.after(() => hooks.deregister());
  const { composeDirectorPrompt, vivixGenerateVideo } = await import(
    "../../src/lib/providers/vivix-provider.ts"
  );
  const prompt = "Keep the opening title area clear.\n" + "A line of light. ".repeat(65) + "Silent picture.";
  const refs = { portraitCount: 2, motion: true };

  await t.test("preserves the full approved text and distinguishes layout from cast", () => {
    const bound = composeDirectorPrompt("  " + prompt + "  ", refs);
    assert.ok(bound.endsWith("\n\n" + prompt));
    assert.match(bound, /Image 1 is portrait 1.*Image 2 is portrait 2.*Image 3 sets the scene layout.*Video 1.*timing/);
    const landscape = composeDirectorPrompt(prompt, { portraitCount: 0, motion: true });
    assert.match(landscape, /^Image 1 sets the scene layout.*Video 1/);
    assert.doesNotMatch(landscape, /character|portrait|breathing|ambience/i);
    assert.doesNotMatch(composeDirectorPrompt(prompt, { ...refs, motion: false }), /Video 1/);
    for (const bad of [null, { ...refs, motion: 1 }, ...[-1, 0.5, 5, NaN].map(portraitCount => ({ ...refs, portraitCount }))])
      assert.throws(() => composeDirectorPrompt(prompt, bad));
    assert.throws(() => composeDirectorPrompt("   ", refs));
    const remaining = 2000 - (bound.length - prompt.length);
    assert.equal(composeDirectorPrompt("x".repeat(remaining), refs).length, 2000);
    assert.throws(() => composeDirectorPrompt("x".repeat(remaining + 1), refs), /2,000/);
  });

  function fixture(name, color, ...args) {
    const path = join(work, name);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=" + color + ":s=128x72:r=24", ...args, "-threads", "1", path]);
    return path;
  }
  const motion = fixture("04.mp4", "blue", "-t", "4", "-c:v", "libx264");
  const images = ["red", "green", "white"].map((c) => fixture(c + ".jpg", c, "-frames:v", "1"));
  const broken = join(work, "broken.mp4");
  fs.writeFileSync(broken, "not a movie");
  const settings = { vivix: {
    apiKey: "fixture", baseUrl: "https://fixture.invalid",
    conditioningMode: "multimodal_refs", qaAutoRetry: false,
  } };
  const submit = (changes = {}) => vivixGenerateVideo(settings, {
    prompt, directorReferences: refs, aspectRatio: "16:9", durationSec: 4,
    outputAbsPath: join(work, "output.mp4"),
    storyboardImageAbsPath: images.at(-1), referenceImageAbsPaths: images,
    referenceVideoAbsPaths: [motion], ...changes,
  });
  await t.test("refuses dropped or broken references before uploading anything", async () => {
    for (const change of [
      { referenceImageAbsPaths: [images[0], images[2]] },
      { referenceImageAbsPaths: [images[0], "absent.jpg", images[2]] },
      { storyboardImageAbsPath: images[0] },
      { referenceVideoAbsPaths: [] },
      { referenceVideoAbsPaths: ["absent.mp4"] },
      { referenceVideoAbsPaths: [broken] },
      { referenceVideoAbsPaths: [motion, motion] },
      { directorReferences: { ...refs, motion: false } },
      { loopMode: true },
      { prompt: "x".repeat(2000) },
    ]) await assert.rejects(submit(change));
    assert.equal(files.length, 0);
    assert.equal(jobs.length, 0);
  });
  await t.test("keeps image order and the full clean MP4, with no first-frame fallback", async () => {
    await assert.rejects(submit(), /offline fixture stop/);
    assert.equal(files.length, 4);
    const guide = files.find((f) => f.url.endsWith("/files/videos"));
    assert.deepEqual(guide.bytes, fs.readFileSync(motion));
    assert.equal(jobs.length, 1);
    assert.deepEqual(jobs[0].ref_images, ["red", "green", "white"].map(c => ({ url: "fixture:" + c + ".jpg" })));
    assert.deepEqual(jobs[0].ref_videos, [{ url: "fixture:04.mp4" }]);
    assert.equal(jobs[0].first_frame_image, undefined);
    assert.equal(jobs[0].prompt, composeDirectorPrompt(prompt, refs));
    assert.equal(jobs[0].duration, 5);
  });
  await t.test("trims longer previews to the existing 14.5-second limit", async () => {
    const preview = fixture("preview.mp4", "yellow", "-t", "16", "-c:v", "libx264");
    await assert.rejects(submit({ referenceVideoAbsPaths: [preview] }), /offline fixture stop/);
    const trimmed = join(work, "trimmed.mp4");
    fs.writeFileSync(trimmed, files.at(-1).bytes);
    const duration = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration",
      "-of", "csv=p=0", trimmed], { encoding: "utf8" });
    assert.equal(Number(duration), 14.5);
    assert.equal(jobs.length, 2);
    assert.deepEqual(jobs[1].ref_videos, [{ url: "fixture:ref_video_0.mp4" }]);
  });
});
