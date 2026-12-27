// Configuration, approval and response handling. Never contact an external service.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(name, ctx, next) {
    if (name === "./director") return next("./director.ts", ctx);
    return next(name, ctx);
  },
});
const { directionsRequest, deepSeekStatus, planDirections } = await import(
  "../../src/lib/director-deepseek.ts"
);

test("DeepSeek direction needs separate approval and returns only a text draft", async (t) => {
  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  process.env = { ...original, DEEPSEEK_MODEL: "", DEEPSEEK_API_KEY: "" };
  assert.equal(deepSeekStatus().ready, false);
  process.env.DEEPSEEK_MODEL = "deepseek-fixture";
  process.env.DEEPSEEK_API_KEY = "test-value";
  assert.equal(deepSeekStatus().ready, true);
  const input = {
    episode: "ep",
    shotId: "shot",
    adult: true,
    prompt: "Text for test",
    confirm: true,
  };
  assert.ok(!directionsRequest.safeParse(input).success);
  const approved = { ...input, adultsConfirmed: true };
  assert.ok(
    !directionsRequest.safeParse({ ...approved, confirm: false }).success,
  );
  assert.ok(
    !directionsRequest.safeParse({ ...approved, frame: "data:" }).success,
  );
  const validated = directionsRequest.parse(approved);
  let result = { prompt: "Test response" };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    assert.deepEqual(body.messages[1], { role: "user", content: input.prompt });
    assert.equal(body.model, "deepseek-fixture");
    return Response.json({
      choices: [
        { finish_reason: "stop", message: { content: JSON.stringify(result) } },
      ],
    });
  });
  assert.deepEqual(await planDirections(validated), result);
  await assert.rejects(planDirections({ ...approved, prompt: "age 14" }));
  assert.equal(calls, 1);
  result = { prompt: "age 14" };
  await assert.rejects(planDirections(validated));
  result = { prompt: "Unsafe response", send: true };
  await assert.rejects(planDirections(validated));
});
