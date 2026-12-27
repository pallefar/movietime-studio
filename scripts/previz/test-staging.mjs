import assert from "node:assert/strict";
import { test } from "node:test";
import { directorShot, initialShot, promptReady, editShot } from "../../src/lib/director.ts";

function shot(actionPrompt, characterIds = []) {
  return directorShot.parse(initialShot({
    id: "test", sceneId: "test", actionPrompt, characterIds,
    durationSec: 6, cameraMove: "Push In", shotType: "Wide",
  }, ""));
}

test("landscape stages frame their subject without inserting performers", () => {
  for (const [direction, set] of [
    ["An orrery turns", "observatory"],
    ["Two trees shining", "grove"],
    ["The fleet passes the port", "voyage"],
    ["White towers on a citadel", "citadel"],
  ]) {
    const s = shot(direction);
    assert.equal(s.set, set);
    assert.equal(s.actors, 0);
    assert.ok(s.camera.position[2] > s.endCamera.position[2]);
    assert.ok(s.endCamera.position[2] > s.camera.target[2]);
    assert.equal(shot(direction, ["narrator"]).actors, 1);
  }
});

test("jewel arrangement is distinct from a single crystal and forge staging is preserved", () => {
  const close = shot("Three jewels in a hall");
  assert.equal(close.prop, "jewels");
  assert.equal(close.actors, 0);
  assert.equal(shot("A lone jewel").prop, "crystal");
  assert.equal(shot("Two artisans reach for the hammer").set, "workshop");
  assert.equal(shot("A shipwright with a map").set, "hall");
});

test("approval is specific to the reviewed wording and unavailable to chat edits", () => {
  const ordinary = shot("Approach the citadel");
  assert.ok(promptReady(ordinary, ordinary.prompt));
  const review = {
    takeId: "74110d2b-b91d-40c3-8eee-7d210b6585a3",
    still: "projects/sample/storyboards/review/guide.jpg",
    note: "Preserve the arch.",
  };
  const draft = directorShot.parse({ ...ordinary, review });
  assert.equal(promptReady(draft, draft.prompt), false);
  assert.throws(() => editShot(draft, { review: { ...review, approvedPrompt: draft.prompt } }));
  const approved = directorShot.parse({
    ...draft, review: { ...review, approvedPrompt: draft.prompt },
  });
  assert.ok(promptReady(approved, draft.prompt));
  assert.equal(promptReady(approved, "Other"), false);
  const revised = editShot(approved, { prompt: "Hold the shot" });
  assert.equal(revised.review.approvedPrompt, undefined);
  assert.equal(promptReady(revised, revised.prompt), false);
  assert.equal(approved.review.approvedPrompt, draft.prompt);
  assert.throws(() => directorShot.parse({
    ...draft, review: { ...review, still: "projects/sample/../different.jpg" },
  }));
});
