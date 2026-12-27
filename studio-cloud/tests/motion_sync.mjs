// Node 24. Use the Worker in memory with its real schema and no transport.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

const hooks = registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith("./") && !spec.endsWith(".ts") && ctx.parentURL?.endsWith(".ts") ? spec + ".ts" : spec, ctx);
  }
});
const { default: worker } = await import("../src/worker.ts");
hooks.deregister();

function memoryDb(db) {
  return {
    prepare(sql) {
      // The Cloud dashboard uses D1 .prepare() and executes with .first/.all/.run.
      let args = [];
      return {
        bind(...params) { args = params; return this; },
        async first() { return db.prepare(sql).get(...args); },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async run() { return db.prepare(sql).run(...args); },
      };
    },
  };
}

test("private motion review sync keeps directions and clips, with no jobs or public access", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("External request in offline fixture"));
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../schema.sql",import.meta.url), "utf8"));
  const projectId = db.prepare("SELECT project_id FROM brands WHERE id='chronicles_of_arda'").get().project_id;
  const objects = new Map();
  const env = {
    DB:memoryDb(db), WORKER_API_TOKEN:"fake-pair",
    MEDIA:{
      async put(key, body, {httpMetadata}) {
        const bytes = await new Response(body).arrayBuffer();
        objects.set(key, {body:bytes, size:bytes.byteLength,httpEtag:"fixture",writeHttpMetadata(h) { h.set("Content-Type",httpMetadata.contentType); }});
        return {size:bytes.byteLength};
      },
      async get(k) { return objects.get(k); }
    }
  };
  const submit = (route, data, auth=true, mime="application/json") => worker.fetch(
    new Request("https://studio.invalid" + route, {
      method:data===undefined?"GET":typeof data==="string"?"PUT":"POST",
      headers:{ "Content-Type":mime, ...(auth?{Authorization:"Bearer fake-pair"}:{}) },
      body:typeof data==="string"?data:JSON.stringify(data),
    }), env);
  const base = "projects/"+projectId+"/reviews/silmarillion/0123456789abcdef/";
  const episode = {id:"review",projectId,episodeNumber:90,title:"Review",status:"draft",totalShots:28,readyShots:0};
  const shots = Array.from({length:28},(_,i) => {
    const n=String(i+1).padStart(2,"0");
    return {id:"shot-"+n,shotNumber:i+1,episodeId:episode.id,episodeNumber:90,
      status:"motion_review",durationSec:4,sceneTitle:"Shot "+n, prompt:"Shot "+n+" "+"a".repeat(1167),
      videoR2Key:base+"videos/shot_"+n+".mp4",keyframeR2Key:base+"frames/"+n+".jpg"};
  });
  const result = await submit("/api/r2/upload?"+new URLSearchParams({projectId,episodeId:episode.id,
    key:base+"motion.json",category:"assets"}),JSON.stringify({shots,approved:false}));
  assert.equal(result.status,200);
  assert.equal((await submit("/public/media/"+base+"motion.json",undefined,false)).status,403);
  assert.equal((await submit("/api/r2/object/"+base+"motion.json",undefined,false)).status,401);
  assert.deepEqual((await (await submit("/api/r2/object/"+base+"motion.json")).json()).shots,shots);
  assert.equal((await submit("/api/sync/project",{episodes:[episode]})).status,200);
  assert.equal((await submit("/api/sync/ecosystem",{projectId,storyboardShots:shots})).status,200);
  const board=await (await submit("/api/storyboard?brand=chronicles_of_arda&episode=90")).json();
  assert.equal(board.shots.length,28);
  for (const [i,row] of board.shots.entries()) {
    assert.equal(row.status,"motion_review");
    assert.equal(row.prompt,shots[i].prompt);
    assert.equal(row.keyframe_r2_key,shots[i].keyframeR2Key);
    assert.equal(row.video_r2_key,shots[i].videoR2Key);
    assert.equal(row.qa_pass,null);
  }
  for(const reference of [{shotId:shots[8].id},{episodeId:episode.id},{inputR2Key:shots[8].keyframeR2Key},{inputR2Key:shots[8].videoR2Key}]) {
    const result=await submit("/api/jobs",{...reference,jobType:"video"});
    assert.equal(result.status,409);
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM render_jobs").get().n,0);
  assert.equal((await submit("/api/jobs",{shotId:"unrelated",jobType:"image"})).status,201);
});

test("the Vivix form works with an older vault and never treats a workflow or stale test as credentials", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected network request"));
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../schema.sql",import.meta.url), "utf8"));
  db.exec("DELETE FROM api_providers WHERE provider_id='vivix_direct'");
  const env = { DB:memoryDb(db), WORKER_API_TOKEN:"fake-pair" };
  const get = (path, body, auth=true) => worker.fetch(new Request("https://studio.invalid/api/"+path, {
    method:body?"POST":"GET", body:body && JSON.stringify(body),
    headers:auth?{Authorization:"Bearer fake-pair"}:{}
  }),env);
  const state = async () => (await (await get("director/review-status")).json()).vivix;
  const row = async () => (await (await get("providers")).json()).providers.find(p=>p.providerId==="vivix_direct");
  assert.equal((await get("director/review-status",undefined,false)).status,401);
  assert.equal((await get("director/review-status",{})).status,405);
  assert.equal((await row()).hasKey,false);
  assert.equal((await state()).stored,false);
  const blank = await (await get("providers",{providerId:"vivix_direct",defaultModel:"vivix-w1.2"})).json();
  assert.equal(blank.hasKey,false);
  assert.equal(blank.enabled,false);
  db.exec("UPDATE api_providers SET category='publishing',api_key='fixture-private-value',enabled=0,last_test_ok=1 WHERE provider_id='vivix_direct'");
  assert.equal((await row()).category,"video");
  const save = await get("providers",{providerId:"vivix_direct",defaultModel:"vivix-w1.2-auto"});
  const data = await save.json();
  assert.equal(data.hasKey,true);
  assert.equal(data.enabled,false);
  assert.equal((await row()).lastTestOk,null);
  assert.deepEqual(await state(),{stored:true,enabled:false,hasKey:true,videoCategory:false,w1:true});
  assert.equal(db.prepare("SELECT api_key FROM api_providers WHERE provider_id='vivix_direct'").get().api_key,"fixture-private-value");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM render_jobs").get().n,0);
});
