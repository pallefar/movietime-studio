// Run with node --test tests/motion_review.mjs. No network or browser required.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Script, runInNewContext } from "node:vm";
import { renderStudioDashboardHtml } from "../src/ui.ts";

const html = renderStudioDashboardHtml("test@example.invalid");
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const credentialHelpers = script.slice(script.indexOf("function needsProviderSecret("), script.indexOf("function updateMixMatchCost("));
const storyboard = credentialHelpers + script.slice(script.indexOf("const reviewProject ="), script.indexOf("function fmtCloudEta("));
const projectId = "5c5af5a5-878c-466f-b648-4421502771f7", brandId = "chronicles_of_arda";
const episodeId = "623c0fcb-cf7d-5a86-96d1-1334f7cb0656";
const brand = { id:brandId, project_id:projectId };
const episode = { id:episodeId, project_id:projectId, episode_number:97, status:"draft",
  title:"The Silmarillion Illustrated · Trailer · C++ review" };
const base = "projects/" + projectId + "/reviews/silmarillion/0123456789abcdef/";
const image = x => base + "portraits/" + x.repeat(16) + ".jpg";

function fixture() {
  const manifest = {
    format:"movietime-motion-v1", projectId, episodeId, episodeNumber:episode.episode_number, approved:false,
    shots:[9,10].map(n => ({
      id:"shot-" + n, shotNumber:n, title:"<i>Ice</i>", durationSec:4,
      prompt:"Direction", providerPrompt:"<img src=x> Full draft",
      portraits:["Left", "Centre", "Right"].map((role, i) => ({
        name:"Elf " + i, role, sha256:String(i).repeat(64), r2Key:image(String(i)),
      })),
      videoR2Key:base + "videos/shot_" + String(n).padStart(2,"0") + ".mp4",
      keyframeR2Key:base + "frames/" + String(n).padStart(2,"0") + ".jpg",
    })),
  };
  const board = {
    brandId, shots:manifest.shots.map(s => ({
      id:s.id, project_id:projectId, episode_id:manifest.episodeId, episode_number:manifest.episodeNumber,
      status:"motion_review", prompt:s.prompt, shot_number:s.shotNumber,
      video_r2_key:s.videoR2Key, keyframe_r2_key:s.keyframeR2Key,
    })),
  };
  return { manifest, board };
}

function node(tag) {
  return {
    tag, children:[], dataset:{}, classList:{add(){}}, setAttribute(){},
    appendChild(n) { this.children.push(n); }, replaceChildren(){ this.children=[]; },
    set innerHTML(value){ assert.equal(value, "", "Review must use text nodes"); this.replaceChildren(); },
  };
}

function harness({ manifest, board }) {
  const calls = [];
  const controls = { storyboardGrid:node("div"), sbEpisode:{value:"6"}, sbQaFilter:{value:"all"}, sbSummary:{}, sbTrailer:{value:"",hidden:true} };
  const context = {
    brand:brandId, window:{addEventListener(){}},
    document:{ getElementById:id=>controls[id], createElement:node, createDocumentFragment:()=>node("fragment") },
    getActiveBrandId:()=>context.brand,
    async fetch(url, opts) {
      calls.push({url, opts});
      const result = url.startsWith("/api/storyboard?") ? board : manifest;
      return {ok:true, json:async()=>structuredClone(await result)};
    },
  };
  runInNewContext(storyboard, context);
  context.syncReviewEpisode(brand, [episode]);
  controls.sbEpisode.value=controls.sbTrailer.value;
  return { context, calls, controls, cards:()=>controls.storyboardGrid.children[0]?.children || [] };
}
const walk = el => [el, ...el.children.flatMap(walk)];

test("one authenticated manifest for the episode, ordered portraits and inert draft text", async () => {
  new Script(script);
  assert.match(html, /id="sbTrailer" value="" hidden disabled/);
  const { context, calls, cards } = harness(fixture());
  await context.loadStoryboard(true);
  assert.equal(cards().length,2);
  const nodes=walk(cards()[0]);
  assert.equal(nodes.find(el=>el.tag==="video").poster,"/api/r2/object/"+base+"frames/09.jpg");
  assert.deepEqual(nodes.filter(el=>el.tag==="img").map(el=>el.src),["0","1","2"].map(n=>"/api/r2/object/"+image(n)));
  assert.equal(nodes.find(el=>el.tag==="p").textContent,"<img src=x> Full draft");
  assert.equal(nodes.filter(el=>el.tag==="button").length,0);
  assert.ok(nodes.some(el=>el.textContent==="Approval pending"));
  await context.dispatchShotJob(context.window.__sbShots[0],"video");
  assert.deepEqual(calls.map(c=>c.url),["/api/storyboard?brand="+brandId+"&episode=97","/api/r2/object/"+base+"motion.json"]);
  assert.ok(calls.every(c=>c.opts.credentials==="same-origin" && c.opts.cache==="no-store" && !c.opts.method));
});

test("reject stale, cross-project and malformed references without unlocking job controls", async () => {
  for (const change of [
    m=>m.projectId="other", m=>m.episodeId="old", m=>m.episodeNumber=96, m=>m.approved=true,
    m=>m.shots[0].prompt="old", m=>m.shots[0].videoR2Key="stale",
    m=>m.shots[0].portraits[1].r2Key=base+"../other.png",
    m=>m.shots[0].portraits[1].sha256="0".repeat(64),
  ]) {
    const data=fixture();
    change(data.manifest);
    const {context,cards}=harness(data);
    await context.loadStoryboard(true);
    const nodes=walk(cards()[0]);
    assert.ok(nodes.every(el=>!["a","img","button"].includes(el.tag)));
    assert.equal(nodes.find(el=>el.tag==="p").textContent,"Direction");
  }
});

test("the dashboard exposes only this exact draft, following its assigned number", () => {
  const {context,controls}=harness(fixture());
  assert.match(controls.sbTrailer.textContent,/^97 · The Silmarillion/);
  context.syncReviewEpisode(brand,[{...episode,episode_number:133}]);
  assert.equal(controls.sbEpisode.value,"133");
  assert.equal(controls.sbTrailer.hidden,false);
  for (const patch of [{id:"unrelated"}, {project_id:"other"}, {title:"another draft"},
    {status:"published"}, {episode_number:90}, {episode_number:99.1}]) {
    context.syncReviewEpisode(brand,[episode]);
    context.syncReviewEpisode(brand,[{...episode,...patch}]);
    assert.equal(controls.sbTrailer.hidden,true);
    assert.equal(controls.sbEpisode.value,"6");
  }
  context.syncReviewEpisode({...brand,id:"other"},[episode]);
  assert.equal(controls.sbTrailer.hidden,true);
});

test("existing work in episode 90 and unrelated rows in the selected slot are never trailer shots", async () => {
  const data = fixture();
  const original = {...data.board.shots[0],episode_id:"existing",episode_number:90,status:"ready"};
  const unrelated = {...data.board.shots[1],episode_id:"unrelated"};
  const foreign = {...data.board.shots[1],project_id:"other"};
  data.board.shots.push(original,unrelated,foreign);
  const { context,cards } = harness(data);
  for (const row of [original,unrelated,foreign]) {
    assert.equal(context.isMotionReview(row),false);
    assert.equal(context.motionBase(row),null);
  }
  await context.loadStoryboard(true);
  assert.equal(cards().length,2);
});

test("ignore a late manifest after a newer refresh or brand change", async () => {
  const data=fixture();
  const deferred=Promise.withResolvers();
  const { context, controls, cards, calls }=harness({...data,manifest:deferred.promise});
  const first=context.loadStoryboard(true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,2);
  context.brand="other";
  await context.loadStoryboard(true);
  deferred.resolve(data.manifest);
  await first;
  assert.equal(controls.sbEpisode.value,"6");
  assert.equal(calls.length,3);
  assert.equal(cards().length,0);
  assert.equal(context.window.__sbShots.length,0);
});

test("the saved W1 recipe and the provider vault are separate, with no live test", async () => {
  const data = fixture();
  data.manifest.reviewR2Key = base + "review.pdf";
  const {context, calls, controls} = harness(data);
  Object.assign(controls,{sbMotionStatus:{},sbMotionProvider:{},sbReviewPdf:{style:{}}});
  context.window.__providers = [];
  context.window.__wfProfiles = [{ video_provider:"vivix_direct" }];
  await context.loadStoryboard(true);
  assert.match(controls.sbMotionProvider.textContent, /Workflow listed. Provider missing/);
  assert.equal(controls.sbReviewPdf.href, "/api/r2/object/"+base+"review.pdf");
  const provider = {providerId:"vivix_direct", enabled:true, hasKey:false, defaultModel:"vivix-w1.2", lastTestOk:true};
  context.window.__providers.push(provider);
  context.updateMotionProvider();
  assert.match(controls.sbMotionProvider.textContent, /No key saved/);
  provider.hasKey = true;
  provider.enabled = false;
  context.updateMotionProvider();
  assert.match(controls.sbMotionProvider.textContent, /Provider disabled/);
  provider.enabled = true;
  context.updateMotionProvider();
  assert.match(controls.sbMotionProvider.textContent, /No live test/);
  assert.equal(calls.length,2);
});

test("motion capabilities, saved video keys, and default recipes are separate projections", async () => {
  const {context, calls, controls}=harness(fixture());
  controls.sbMotionProvider={};
  context.window.__providers=[
    {providerId:"vivix_direct", enabled:true, hasKey:false, lastTestOk:true, defaultModel:"vivix-w1.2"},
    {providerId:"fal_gateway", category:"gateway", enabled:true, hasKey:true, keyPreview:"redacted"},
    {providerId:"runway", category:"video", enabled:false, hasKey:true},
    {providerId:"kling_direct", category:"video", enabled:true, hasKey:true, hasSecret:false},
    {providerId:"veo_gemini", category:"video", enabled:true, hasKey:false, lastTestOk:true},
    {providerId:"elevenlabs", category:"voice", enabled:true, hasKey:true}
  ];
  context.window.__wfProfiles=[
    {category:"movie", video_provider:"vivix_direct", is_default:1, brand_id:brandId},
    {category:"series", video_provider:"local_gpu", is_default:0, brand_id:"global"},
    {category:"short", video_provider:"fal_veo", is_default:1, brand_id:"other"}
  ];
  await context.loadStoryboard(true);
  context.updateMotionProvider();
  const text=controls.sbMotionProvider.textContent;
  assert.match(text,/Vivix W1.2 supports the 3D motion clip and cast portraits/);
  assert.match(text,/Vivix in API Hub · No key saved. Enabled/);
  assert.match(text,/fal.ai gateway \(Enabled\).*Runway \(Provider disabled\).*Kling Direct .*secret missing/);
  assert.match(text,/Active or default workflows · movie · Vivix\nOther workflow presets · series · Local GPU/);
  assert.doesNotMatch(text,/redacted|Veo|elevenlabs|LIVE VERIFIED/);
  assert.equal(context.providerHasKey("kling_direct"),false);
  assert.equal(context.providerHasKey("fal_kling"),true);
  assert.equal(calls.length,2);
});

test("blank API Hub saves describe server state and suppress stale verification", async () => {
  const messages=[];
  const controls={pk_vivix_direct:{value:"  "},pm_vivix_direct:{value:"vivix-w1.2"}};
  const reply={ok:true,providerId:"vivix_direct",hasKey:false,enabled:true,lastTestOk:true};
  const context={
    document:{getElementById:id=>controls[id]}, showBanner:msg=>messages.push(msg), loadProviders:async()=>{},
    fetch:async(url,opts)=>{
      assert.equal(url,"/api/providers");
      assert.deepEqual(JSON.parse(opts.body),{providerId:"vivix_direct",defaultModel:"vivix-w1.2"});
      return {ok:true,json:async()=>reply};
    }
  };
  runInNewContext(credentialHelpers+script.slice(script.indexOf("async function saveApiProvider("),script.indexOf("async function testApiProvider(")),context);
  await context.saveApiProvider("vivix_direct");
  assert.match(messages[0],/Settings saved.*No key saved/);
  assert.equal(context.providerTestLabel(reply),"");
  reply.hasKey=true;
  reply.enabled=false;
  await context.saveApiProvider("vivix_direct");
  assert.match(messages[1],/Key saved.*Provider disabled/);
  assert.equal(context.providerTestLabel(reply),"");
  assert.equal(context.providerTestLabel({...reply,enabled:true}),"Last test passed");
  assert.doesNotMatch(html,/LIVE VERIFIED|Saved credentials & settings/);
  assert.match(html,/Direct Cinema Video APIs \(Vivix W1.2/);
});

function episodeProvider() {
  return {
    episodeId, episodeNumber:episode.episode_number, scope:"episode", state:"pending_approval",
    providerId:"vivix_direct", model:"vivix-w1.2", hasKey:true, enabled:false, approved:false,
  };
}

test("only the chosen episode shows its saved, untested and locked provider independently of shared keys",async()=>{
  const data=fixture();
  const {context,controls,calls}=harness(data);
  Object.assign(controls,{sbEpisodeProvider:{},sbEpisodeName:{},sbEpisodeModel:{},sbMotionProvider:{}});
  context.window.__providers=[{providerId:"vivix_direct",hasKey:false,enabled:false,defaultModel:"vivix-w1.2"}];
  assert.match(html,/Locked pending approval/);
  assert.match(html,/Episode only. This panel cannot test the key or start a render. Shared API Hub settings are independent/);
  const known=[
    ["vivix_direct","vivix-w1.2","Vivix"],["veo_gemini","veo-3.1","Google Veo"],
    ["minimax_h3","MiniMax-H3","MiniMax H3"],["fal_gateway","fal-ai/example/v2.1","fal.ai gateway"],
    ["kling_direct","kling-v2-1-master","Kling Direct"],["seedance_direct","seedance-2-5-pro","Seedance Direct"],
    ["runway","gen4_turbo","Runway"]
  ];
  for (const [providerId,model,name] of known) {
    data.board.reviewProvider={...episodeProvider(),providerId,model,keyPreview:"private",lastTestOk:true};
    await context.loadStoryboard(true);
    context.updateMotionProvider();
    assert.equal(controls.sbEpisodeProvider.hidden,false);
    assert.match(controls.sbEpisodeName.textContent,/Episode 97 · The Silmarillion Illustrated · Trailer/);
    assert.equal(controls.sbEpisodeModel.textContent,name+" · "+model+" · Credential saved");
    assert.match(controls.sbMotionProvider.textContent,/Vivix in API Hub · No key saved/);
  }
  assert.equal(calls.length,2*known.length);
  assert.ok(calls.every(c=>!c.opts.method && (c.url.startsWith("/api/storyboard?") || c.url.endsWith("/motion.json"))));
  context.resetStoryboard();
  assert.equal(controls.sbEpisodeProvider.hidden,true);
  assert.equal(controls.sbEpisodeModel.textContent,"");
  assert.equal(controls.sbEpisodeName.textContent,"");
});

test("episode provider is cleared on invalid state, stale manifest, null credential, mixed index and brand switch",async()=>{
  const data=fixture();
  const {context,controls}=harness(data);
  Object.assign(controls,{sbEpisodeProvider:{},sbEpisodeName:{},sbEpisodeModel:{}});
  const cleared=()=>{
    assert.equal(controls.sbEpisodeProvider.hidden,true);
    assert.equal(controls.sbEpisodeModel.textContent,"");
    assert.equal(controls.sbEpisodeName.textContent,"");
  };
  data.board.reviewProvider=episodeProvider();
  await context.loadStoryboard(true);
  assert.equal(controls.sbEpisodeProvider.hidden,false);
  for(const patch of [
    {scope:"workspace"}, {state:"active"}, {hasKey:false}, {enabled:true}, {approved:true},
    {episodeId:"another"}, {episodeNumber:91}, {providerId:"unknown"}, {model:"<a>unsafe</a>"},
  ]) {
    data.board.reviewProvider={...episodeProvider(),...patch};
    await context.loadStoryboard(true);
    cleared();
  }
  data.board.reviewProvider=null;
  await context.loadStoryboard(true);
  assert.equal(controls.sbEpisodeModel.textContent,"No episode credential saved.");
  data.board.reviewProvider=episodeProvider();
  data.manifest.episodeNumber=99;
  await context.loadStoryboard(true);
  cleared();
  data.manifest.episodeNumber=episode.episode_number;
  controls.sbEpisode.value="all";
  await context.loadStoryboard(true);
  cleared();
  controls.sbEpisode.value=String(episode.episode_number);
  await context.loadStoryboard(true);
  assert.equal(controls.sbEpisodeProvider.hidden,false);
  context.brand="other";
  await context.loadStoryboard(true);
  cleared();
});
