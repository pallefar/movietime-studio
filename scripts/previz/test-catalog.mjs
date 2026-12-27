// Node 24. No database or live catalog required.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(name, ctx, next) {
    if (name === "@/lib/db")
      return {
        url:
          "data:text/javascript," +
          encodeURIComponent(
            'export const getProject=async id=>id==="local"?{id}:null',
          ),
        shortCircuit: true,
      };
    if (name.startsWith("@/"))
      return {
        url: new URL("../../src/" + name.slice(2) + ".ts", import.meta.url)
          .href,
        shortCircuit: true,
      };
    return next(name, ctx);
  },
});
const { GET } = await import(
  "../../src/app/api/projects/[id]/director/catalog/route.ts"
);
const token = "catalog-fixture-credential";
const request = (id = "local", method = "GET") =>
  GET(
    new Request(
      "http://localhost:3100/api/projects/" +
        id +
        "/director/catalog?url=https://other.invalid",
      { method, headers: { Authorization: "Bearer unrelated" } },
    ),
    { params: Promise.resolve({ id }) },
  );
const worker = {
  id: "worker1",
  name: "Desktop",
  online: true,
  directorVideo: {
    model: "org/model",
    engine: "diffusers",
    imageToVideo: true,
    ready: true,
    reason: "",
    loras: ["scene.safetensors"],
  },
  models: [
    { id: "org/model", name: "Cinema", kind: "video", downloaded: true },
  ],
};
const provider = {
  id: "vivix",
  name: "Vivix",
  model: "vivix-w1.2",
  enabled: true,
};
test("read-only cloud catalog", async (t) => {
  const original = process.env.DIRECTOR_CATALOG_TOKEN;
  t.after(() => {
    if (original === undefined) delete process.env.DIRECTOR_CATALOG_TOKEN;
    else process.env.DIRECTOR_CATALOG_TOKEN = original;
  });
  let respond;
  const mock = t.mock.method(globalThis, "fetch", async () => respond());
  delete process.env.DIRECTOR_CATALOG_TOKEN;
  assert.equal((await (await request()).json()).ready, false);
  process.env.DIRECTOR_CATALOG_TOKEN = token;
  assert.equal((await request("other")).status, 404);
  assert.equal((await request("local", "HEAD")).status, 405);
  assert.equal(mock.mock.callCount(), 0);
  respond = () =>
    Response.json({
      debug: token,
      workers: [
        {
          ...worker,
          metadata: token,
          directorVideo: { ...worker.directorVideo, trace: token },
          models: [{ ...worker.models[0], localPath: token }],
        },
      ],
      providers: [{ ...provider, key: token }],
    });
  const response = await request();
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    ready: true,
    workers: [worker],
    providers: [provider],
  });
  const [url, opts] = mock.mock.calls[0].arguments;
  assert.equal(url, "https://studio.chroniclesofarda.com/api/director/catalog");
  assert.equal(opts.headers.Authorization, "Bearer " + token);
  assert.equal(opts.redirect, "error");
  assert.equal(opts.method, "GET");
  assert.equal(opts.body, undefined);
  for (const failure of [
    () =>
      Response.json({ workers: [], providers: [{ ...provider, name: token }] }),
    () => Response.json({ workers: [{ ...worker, online: 1 }], providers: [] }),
    () =>
      Response.json({
        workers: [
          {
            ...worker,
            directorVideo: { ...worker.directorVideo, engine: "unknown" },
          },
        ],
        providers: [],
      }),
    () => new Response(token, { status: 401 }),
    () => new Response(token, { status: 404 }),
    () => new Response(token, { status: 500 }),
    () => {
      throw Error(token);
    },
  ]) {
    respond = failure;
    const result = await (await request()).json();
    assert.equal(result.ready, false);
    assert.ok(result.reason);
    assert.ok(!JSON.stringify(result).includes(token));
  }
});
