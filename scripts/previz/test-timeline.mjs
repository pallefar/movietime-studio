// Run offline with Node 24, FFmpeg and ffprobe: node --test scripts/previz/test-timeline.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const { timelinePlayback, clipSourceTime, clipVolume, splitClipAtTime, createDefaultTracks } =
  await import("../../src/lib/timeline-utils.ts");

function fixture() {
  const tracks = createDefaultTracks().map(t => ({ ...t, muted: false, volume: 1 }));
  const clips = ["v1", "a1", "a2", "a3"].map((id, i) => ({
    id, trackId: "track_" + id, type: i === 0 ? "video" : "audio",
    mediaPath: i === 0 ? "silent.mp4" : id + ".wav",
    startSec: 0, durationSec: 2, trimInSec: 0, trimOutSec: 2,
    volume: 1, speed: 1, fadeInSec: 0, fadeOutSec: 0,
  }));
  return { tracks, clips };
}

test("Select all concurrent stems, apply track levels, and seek correctly after a split", () => {
  const state = fixture();
  const [, voice, fx] = state.clips;
  const track = state.tracks.find(t => t.id === voice.trackId);
  assert.equal(timelinePlayback(state).audio.length, 3);
  track.muted = true;
  assert.equal(timelinePlayback(state).audio.length, 2);
  Object.assign(track, { solo: true, muted: false, volume: 0.6 });
  const { audio, video } = timelinePlayback(state);
  assert.deepEqual(audio, [voice]);
  assert.equal(video.length, 1);
  voice.volume = 0.5;
  assert.equal(clipVolume(voice, track), 0.3);
  Object.assign(fx, { speed: 1.5, trimInSec: 5, trimOutSec: 8 });
  const split = splitClipAtTime(state, fx.id, 1);
  const cuts = split.clips.filter(c => c.trackId === fx.trackId);
  assert.equal(cuts[0].trimOutSec, 6.5);
  assert.equal(clipSourceTime(cuts[1], 1.5), 7.25);
});

test("Export three stems over silent footage and a cut to native sound", async t => {
  const temp = fs.mkdtempSync(join(tmpdir(), "studio-audio-"));
  const previous = process.cwd();
  const hooks = registerHooks({
    resolve(name, ctx, next) {
      if (ctx.parentURL?.endsWith(".ts") && name.startsWith("./"))
        return next(name + ".ts", ctx);
      return next(name, ctx);
    },
  });
  t.after(() => {
    hooks.deregister();
    process.chdir(previous);
    fs.rmSync(temp, { recursive: true, force: true });
  });
  process.chdir(temp);
  fs.mkdirSync("data");
  const { getFfmpegBin, renderTimelineToMp4, probeMedia } = await import("../../src/lib/ffmpeg.ts");
  const ffmpeg = (...args) => execFileSync(getFfmpegBin(), ["-loglevel", "error", ...args]);
  const picture = ["-f", "lavfi", "-i", "color=c=blue:s=320x180:r=24:d=2"];
  const tone = hz => ["-f", "lavfi", "-i", "sine=f=" + hz + ":r=48000:d=2"];
  ffmpeg(...picture, "-c:v", "mpeg4", "data/silent.mp4");
  ffmpeg(...picture, ...tone(1040), "-c:v", "mpeg4", "-c:a", "aac", "data/native.mp4");
  [440, 660, 880].forEach((hz, i) => ffmpeg(...tone(hz), "data/a" + (i + 1) + ".wav"));
  const timeline = fixture();
  timeline.tracks.find(t => t.id === "track_a2").volume = 0.5;
  timeline.clips[3].startSec = 0.5;
  timeline.clips[3].durationSec = 1.5;
  const outputAbsPath = join(temp, "out.mp4");
  async function render() {
    await renderTimelineToMp4({
      timeline, outputAbsPath, resolution: "720p", aspectRatio: "16:9",
      srtAbsPath: join(temp, "out.srt"), vttAbsPath: join(temp, "out.vtt"),
    });
    const output = await probeMedia(outputAbsPath);
    assert.ok(output.hasAudio && output.hasVideo);
    assert.ok(Math.abs(output.durationSec - 2) < 0.03);
    const pcm = ffmpeg("-i", outputAbsPath, "-vn", "-ar", "48000", "-ac", "1", "-f", "f32le", "-");
    return (at, hz) => {
      let x = 0, y = 0;
      for (let i = at * 48000; i < at * 48000 + 4800; ++i) {
        const a = i * 2 * Math.PI * hz / 48000;
        const sample = pcm.readFloatLE(i * 4);
        x += sample * Math.cos(a);
        y += sample * Math.sin(a);
      }
      return Math.hypot(x, y) / 2400;
    };
  }
  let level = await render();
  assert.ok(level(0.2, 440) > 0.04);
  const ratio = level(0.2, 660) / level(0.2, 440);
  assert.ok(Math.abs(ratio - 0.5) < 0.1);
  assert.ok(level(0.2, 880) < 0.005 && level(0.8, 880) > 0.04);
  timeline.clips[0].durationSec = 1;
  timeline.clips.push({ ...timeline.clips[0], id: "native", mediaPath: "native.mp4", startSec: 1 });
  timeline.tracks.find(t => t.id === "track_a1").solo = true;
  level = await render();
  assert.ok(level(0.2, 1040) < 0.005 && level(1.2, 1040) > 0.04);
  assert.ok(level(1.2, 440) > 0.04 && level(1.2, 660) < 0.005 && level(1.2, 880) < 0.005);
});
