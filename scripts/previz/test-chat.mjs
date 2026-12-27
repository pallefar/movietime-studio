// Node 24, STUDIO_TEST_DATABASE_URL pointing to a local test database.
// Uses an isolated schema and a fake CLI. No model or provider requests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";

const db = process.env.STUDIO_TEST_DATABASE_URL;
test(
  "episode chat uses the approved CLI flags and resumes only its own thread",
  { skip: !db },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "codex-fixture-"));
    const thread = randomUUID();
    const schema = "studio_test_" + randomUUID().replaceAll("-", "");
    const client = new Client({ connectionString: db });
    await client.connect();
    await client.query("CREATE SCHEMA " + schema);
    t.after(async () => {
      await globalThis.__movietimePgPool?.end();
      await client.query("DROP SCHEMA " + schema + " CASCADE");
      await client.end();
      await rm(dir, { recursive: true, force: true });
    });
    const url = new URL(db);
    url.searchParams.set("options", "-c search_path=" + schema);
    process.env.DATABASE_URL = url.href;
    // A directory containing only the fixture prevents accidentally using a real CLI.
    process.env.PATH = dir;
    await writeFile(
      join(dir, "codex"),
      `#!${process.execPath}
const fs=require("node:fs"),assert=require("node:assert");
const args=process.argv.slice(2);
const emit=value=>console.log(JSON.stringify(value));
if(args[0]==="debug"){
  emit({models:process.env.STUDIO_TEST_CATALOG==="no"?[]:[{slug:"gpt-6.3-astra",supported_reasoning_levels:[{effort:"medium"}]}]});
  process.exit(0);
}
assert.equal(args[0],"exec");
assert.equal(args[args.indexOf("--model")+1],"gpt-6.3-astra");
assert.equal(args[args.indexOf("--sandbox")+1],"read-only");
assert.ok(args.includes('model_reasoning_effort="medium"'));
assert.ok(args.includes("shell_tool"));
assert.ok(!args.includes("--last"));
assert.ok(!process.env.DATABASE_URL);
const request=JSON.parse(fs.readFileSync(0,"utf8").trim().split("\\n").at(-1));
if(request.message==="First")assert.ok(!args.includes("resume"));
else assert.deepEqual(args.slice(-3),["resume","${thread}","-"]);
emit({type:"thread.started",thread_id:"${thread}"});
const text=JSON.stringify({text:"Suggestion",proposal:{actors:request.message==="Invalid"?9:2}});
emit({type:"item.completed",item:{type:"agent_message",text}});
emit({type:"turn.completed"});
`,
      { mode: 0o700 },
    );

    registerHooks({
      resolve(specifier, ctx, next) {
        if (specifier.startsWith("@/"))
          return {
            url: new URL(
              "../../src/" + specifier.slice(2) + ".ts",
              import.meta.url,
            ).href,
            shortCircuit: true,
          };
        if (
          specifier.startsWith("./") &&
          ctx.parentURL?.endsWith(".ts") &&
          !specifier.endsWith(".ts")
        )
          return next(specifier + ".ts", ctx);
        return next(specifier, ctx);
      },
    });
    const { ensureSchema } = await import("../../src/lib/db.ts");
    const { GET, POST } = await import(
      "../../src/app/api/projects/[id]/director/chat/route.ts"
    );
    const pool = await ensureSchema();
    await pool.query(
      "INSERT INTO projects(id,title) VALUES ('p','Studio'),('q','Other')",
    );
    await pool.query(
      "INSERT INTO episodes(id,project_id,episode_number,title) VALUES ('a','p',1,'Test')",
    );
    function call(
      message,
      extra = {},
      origin = "http://localhost:3100",
      project = "p",
    ) {
      const method = message ? "POST" : "GET";
      const request = new Request(
        "http://localhost:3100/api/projects/" +
          project +
          "/director/chat?episode=a",
        {
          method,
          headers: {
            host: "localhost:3100",
            origin,
            "content-type": "application/json",
          },
          body: message
            ? JSON.stringify({ episode: "a", message, context: {}, ...extra })
            : undefined,
        },
      );
      return (message ? POST : GET)(request, {
        params: Promise.resolve({ id: project }),
      });
    }
    process.env.STUDIO_ASTRA = "0";
    assert.equal((await call("First")).status, 409);
    process.env.STUDIO_ASTRA = "1";
    process.env.STUDIO_TEST_CATALOG = "no";
    assert.equal((await call("First")).status, 409);
    delete process.env.STUDIO_TEST_CATALOG;
    assert.equal((await call("First", { thread_id: thread })).status, 400);
    assert.equal(
      (await call("First", {}, "https://other.invalid")).status,
      403,
    );
    assert.equal((await call("First", {}, undefined, "q")).status, 404);
    const concurrent = await pool.connect();
    try {
      await concurrent.query("BEGIN");
      await concurrent.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('director:p:a', 0))",
      );
      assert.equal((await call("First")).status, 409);
    } finally {
      await concurrent.query("ROLLBACK");
      concurrent.release();
    }
    const first = await (await call("First")).json();
    assert.equal(first.proposal?.actors, 2);
    assert.equal(first.messages.length, 2);
    assert.equal(JSON.stringify(first).includes(thread), false);
    assert.equal((await call("Invalid")).status, 502);
    const second = await (await call("Next")).json();
    assert.equal(second.messages.length, 4);
    assert.deepEqual((await (await call()).json()).messages, second.messages);
  },
);
