// MovieTime Cloud Studio — Full Local Studio Parity UI Sections, Modals & Client Logic
import { STUDIO_PLACES, cloudR2Url } from "./parity_data";

function pPlaceImg(id: string): string {
  const p = STUDIO_PLACES.find((x) => x.id === id) || STUDIO_PLACES[0];
  return cloudR2Url(p.r2Key);
}

function buildParityVisualStrip(
  cards: Array<{ title: string; badge: string; desc: string; placeId: string; motion: string; wipe?: boolean }>
): string {
  return `<div class="atlas-grid" style="margin-bottom:14px">${cards
    .map(
      (c) => `<div class="atlas-card">
        <div class="mt-visual-frame ${c.motion}" style="height:126px">
          <img src="${pPlaceImg(c.placeId)}" loading="lazy" alt="" />
          <div class="mt-visual-vignette"></div>
          ${c.wipe ? '<div class="mt-ab-wipe"></div>' : ""}
          <div style="position:absolute;top:8px;left:8px;z-index:2"><span class="mt-hud-pill">${c.badge}</span></div>
        </div>
        <div style="padding:9px 11px">
          <strong style="display:block;font-size:12.5px;color:var(--ink)">${c.title}</strong>
          <span class="meta" style="font-size:11.2px;display:block;margin-top:2px">${c.desc}</span>
        </div>
      </div>`
    )
    .join("")}</div>`;
}

export const PARITY_TABS_HTML = `
  <!-- PARITY 1: AUTONOMOUS HELP COACH & 10-TOOL MCP SERVER -->
  <section id="tab-help_coach" class="tab">
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:flex-start;margin-bottom:14px">
        <div>
          <span class="tag gold">AUTONOMOUS STUDIO HELP COACH · CLOUD + FLEET ORCHESTRATOR</span>
          <h2 style="margin:8px 0 4px;font-family:var(--font-display);font-size:24px;font-weight:500">Tell Me What You Want to Create — I&apos;ll Plan, Fetch LoRAs &amp; Render It</h2>
          <p class="meta" style="margin:0;max-width:760px">Describe your scene, music video, style, voiceover, or age-verified 18+ goal. Help Coach checks your GPU fleet &amp; LoRA stack, searches Civitai / Hugging Face, crafts trigger-injected prompts via DeepSeek AI / OpenAI, and dispatches renders to your Mac M5 Max, RTX 3090, or Cloud APIs.</p>
        </div>
        <div class="row">
          <button type="button" class="btn ghost sm" onclick="loadCloudHelpCoach(true)">Refresh Fleet</button>
          <button type="button" id="hcAgePillBtn" class="btn ghost sm" onclick="openCloudAgeModal()">18+ Gate: SFW Protected</button>
        </div>
      </div>

      <div id="hcFleetStrip" class="row" style="margin-bottom:14px;gap:8px"></div>

      <label class="fld" for="hcGoalInput">Creative Goal or Production Brief</label>
      <textarea id="hcGoalInput" rows="3" placeholder="e.g. Create a 4s RAVNIR dark Viking battle clip with storm rain, 112 BPM drop cut, and thunder foley..."></textarea>

      <div class="row" style="margin:10px 0 14px;gap:7px">
        <span class="meta" style="font-size:11px;font-family:var(--font-mono);text-transform:uppercase">Quick Missions:</span>
        <button type="button" class="btn ghost sm" onclick="hcSetChip('Create a 4s Viking berserker dark fantasy storm cliff clip in RAVNIR style with tracking camera', false)">RAVNIR Viking Battle (4s)</button>
        <button type="button" class="btn ghost sm" onclick="hcSetChip('Generate a 4s Turin vs Glaurung Nargothrond cinema clip using active cast and C++ 3D blocking', false)">Turin vs Glaurung Scene</button>
        <button type="button" class="btn ghost sm" onclick="hcSetChip('Search Civitai for dark cinema skin realism LoRA and craft a 65mm portrait prompt. Status check only, no heavy video.', false)">Find Detail LoRA + Craft Prompt</button>
        <button type="button" class="btn ghost sm" style="border-color:rgba(200,75,49,0.4);color:var(--accent)" onclick="hcSetChip('Create an 18+ artistic nude boudoir candlelight portrait with fine skin detail Civitai LoRA and DeepSeek uncensored prompting', true)">18+ Artistic Boudoir w/ Civitai LoRA</button>
      </div>

      <div class="grid4" style="margin-bottom:12px">
        <div>
          <label class="fld" for="hcBackendSel">Autonomous Agent Backend</label>
          <select id="hcBackendSel">
            <option value="auto">Auto (DeepSeek API -&gt; Codex -&gt; OpenAI -&gt; Cloud MCP)</option>
            <option value="codex">OpenAI Codex (GPT-4.1 / Codex + 10 Tools)</option>
            <option value="deepseek">DeepSeek V3 / R1 API</option>
            <option value="openai">OpenAI GPT-4o API</option>
            <option value="cloud-mcp">Structured Cloud 10-Tool MCP</option>
          </select>
        </div>
        <div>
          <label class="fld" for="hcDurSel">Duration (Seconds)</label>
          <select id="hcDurSel">
            <option value="4" selected>4 seconds</option>
            <option value="8">8 seconds</option>
            <option value="16">16 seconds</option>
            <option value="32">32 seconds</option>
          </select>
        </div>
        <div style="grid-column:span 2;display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn ghost" onclick="hcBuildPlan()">1. Build Action Plan</button>
          <button type="button" class="btn accent" onclick="hcRunAutonomous('agent_run')">Run Autonomous Tool Agent (10 MCP Tools)</button>
        </div>
      </div>

      <div id="hcPlanBox" class="sub-box" style="display:none;margin-top:12px"></div>
    </div>

    <div class="card" id="hcMissionControl" style="display:none">
      <h2>
        <span id="hcMissionHeading">Live Mission Control</span>
        <span class="tag ok" id="hcMissionStatus">COMPLETED</span>
      </h2>
      <div id="hcTraceList" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px"></div>
      <div id="hcSummaryBox" class="sub-box"></div>
    </div>

    <!-- CLOUD MCP SERVER CARD -->
    <div class="card">
      <h2>
        <span>MovieTime Cloud MCP Server (10 Callable Tools)</span>
        <div class="row">
          <button type="button" class="btn accent sm" onclick="hcTestMcp()">Test MCP Ping &amp; List 10 Tools</button>
          <button type="button" class="btn ghost sm" onclick="hcToggleMcpConfigs()">Show / Hide Client Configs</button>
        </div>
      </h2>
      <p class="meta" style="margin:0 0 10px">Connect Cherry Studio (DeepSeek), Claude Desktop, Cursor, or OpenAI Codex CLI straight to your global Cloudflare Workers MCP endpoint: <code id="hcMcpEndpoint">/api/mcp</code></p>
      <div id="hcMcpResult" class="meta" style="margin-bottom:10px"></div>
      <div id="hcMcpConfigs" class="sub-box" style="display:none">
        <div class="row" style="margin-bottom:10px">
          <button type="button" class="btn ghost sm" onclick="hcShowMcpTab('cherry')">Cherry Studio (DeepSeek)</button>
          <button type="button" class="btn ghost sm" onclick="hcShowMcpTab('claude')">Claude Desktop / Cursor</button>
          <button type="button" class="btn ghost sm" onclick="hcShowMcpTab('codex')">OpenAI Codex CLI (TOML)</button>
          <button type="button" class="btn accent sm" onclick="hcCopyMcpConfig()">Copy Config</button>
        </div>
        <pre id="hcMcpCode" class="cloud-code"></pre>
      </div>
    </div>
  </section>

  <!-- PARITY 2: CINEMA STUDIO (31 MODELS + 24 MOVES + MUSIC VIDEO + REVERSE ENGINEER) -->
  <section id="tab-cinema_studio" class="tab">
    <div class="card">
      <h2>
        <span>Cinema Studio — 31-Model Director, Music Video Engine &amp; Reverse-Engineer</span>
        <div class="row">
          <button type="button" class="btn accent sm" id="csSubBtnDirector" onclick="csSwitchSub('director')">31-Model Hub</button>
          <button type="button" class="btn ghost sm" id="csSubBtnMv" onclick="csSwitchSub('music_video')">Music Videos &amp; Channels</button>
          <button type="button" class="btn ghost sm" id="csSubBtnRev" onclick="csSwitchSub('reverse')">Reverse-Engineer Video</button>
        </div>
      </h2>

      <!-- SUB 1: 31-Model Hub -->
      <div id="csSubDirector">
        <div id="csModPills" class="mod-tabs" role="tablist" aria-label="Filter Models by Modality">
          <button type="button" class="mod-pill" data-mod="all" onclick="csSetModality('all')">All Engines</button>
          <button type="button" class="mod-pill active" data-mod="video" onclick="csSetModality('video')">AI Video (I2V / T2V)</button>
          <button type="button" class="mod-pill" data-mod="image" onclick="csSetModality('image')">Keyframe Images</button>
          <button type="button" class="mod-pill" data-mod="music" onclick="csSetModality('music')">Music &amp; Score</button>
          <button type="button" class="mod-pill" data-mod="voice" onclick="csSetModality('voice')">Neural Voice</button>
          <button type="button" class="mod-pill" data-mod="lipsync" onclick="csSetModality('lipsync')">Lipsync &amp; Avatars</button>
        </div>

        <div id="csModelCardGrid" class="model-card-grid" aria-label="Interactive Engine Selector"></div>

        <div class="grid4" style="margin-bottom:12px">
          <div>
            <label class="fld" for="csModality">Modality</label>
            <select id="csModality" onchange="csSetModality(this.value)">
              <option value="all">All 31 Engines</option>
              <option value="video" selected>AI Video (I2V / T2V)</option>
              <option value="image">Keyframe Images</option>
              <option value="music">Music &amp; Score (Suno / Lyria)</option>
              <option value="voice">Neural Voiceover</option>
              <option value="lipsync">Lipsync &amp; Avatars</option>
            </select>
          </div>
          <div>
            <label class="fld" for="csModelSel">Model Engine (Quick Jump)</label>
            <select id="csModelSel" onchange="csOnModelChange()"></select>
          </div>
          <div>
            <label class="fld" for="csCamMoveSel">Higgsfield Camera Move (24)</label>
            <select id="csCamMoveSel" onchange="csRenderRigSummary()"></select>
          </div>
          <div>
            <label class="fld" for="csRecipeSel">Workflow Recipe Preset (10+)</label>
            <select id="csRecipeSel" onchange="csApplyRecipe(this.value)"></select>
          </div>
        </div>

        <div id="csRecipeChips" class="chip-row" aria-label="One-Click Workflow Recipes"></div>

        <div class="grid4" style="margin-bottom:12px">
          <div><label class="fld" for="csBodySel">Camera Body</label><select id="csBodySel" onchange="csRenderRigSummary()"></select></div>
          <div><label class="fld" for="csLensSel">Anamorphic / Cine Lens</label><select id="csLensSel" onchange="csRenderRigSummary()"></select></div>
          <div><label class="fld" for="csFocalSel">Focal Length</label><select id="csFocalSel" onchange="csRenderRigSummary()"></select></div>
          <div><label class="fld" for="csGradeSel">Color Grade</label><select id="csGradeSel" onchange="csRenderRigSummary()"></select></div>
        </div>

        <div id="csRigSummaryBar" class="rig-preview">
          <span><strong>Active Optical Rig:</strong> <span id="csRigSummaryText">Loading optics &amp; grade...</span></span>
          <span class="tag gold">Live Cinema Compiler</span>
        </div>

        <div id="csVisualPreviewRow" class="grid2" style="margin:12px 0;align-items:center">
          <div id="csMovePreviewCard" class="mt-visual-frame mt-anim-push" style="height:126px;border:1px solid var(--border)">
            <img src="/api/r2/object/projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/nargothrond.jpg" alt="Active Camera Move & Realm" />
            <div class="mt-visual-vignette"></div>
            <div style="position:absolute;inset:8px 10px auto;display:flex;justify-content:space-between;z-index:2">
              <span class="mt-hud-pill" id="csMoveHudBadge">CAMERA MOTION PREVIEW</span>
              <span class="mt-hud-pill" id="csPlaceHudBadge">NARGOTHROND</span>
            </div>
          </div>
          <div>
            <div class="fld" style="margin-bottom:6px">Iconic Place / World Location (Click to Set Backdrop &amp; Optics)</div>
            <div id="csPlacesStrip" class="place-strip" style="margin-bottom:0;grid-template-columns:repeat(auto-fill, minmax(96px, 1fr))"></div>
          </div>
        </div>

        <div class="sub-box" style="margin-bottom:10px;padding:10px 12px">
          <div class="row" style="justify-content:space-between;margin-bottom:6px">
            <span class="fld" style="margin:0">Codex &amp; DeepSeek Prompt Engineer (Auto-Injects Place &amp; LoRAs)</span>
            <span class="meta" id="csLlmNote" style="font-size:11px">Ready</span>
          </div>
          <div class="row" style="gap:8px">
            <select id="csLlmEngineSel" aria-label="Cinema Studio AI Prompt Engine" style="width:auto;min-width:195px">
              <option value="codex">OpenAI Codex (GPT-4.1 / Codex)</option>
              <option value="deepseek">DeepSeek V3 Chat API</option>
              <option value="deepseek_r1">DeepSeek R1 Reasoner</option>
              <option value="auto">Auto (DeepSeek -&gt; Codex -&gt; Architect)</option>
            </select>
            <select id="csLlmModeSel" aria-label="Cinema Studio Prompt Content Mode" style="width:auto">
              <option value="sfw">SFW Cinema</option>
              <option value="nsfw">18+ Uncensored</option>
            </select>
            <button type="button" class="btn accent sm" onclick="csEnhancePrompt()">✨ Craft / Enhance Prompt</button>
          </div>
        </div>

        <label class="fld" for="csPromptInput">Director Scene Prompt (Auto-Injects Active Project LoRA Triggers)</label>
        <textarea id="csPromptInput" rows="3" placeholder="Describe framing, actor action, atmosphere, cloth physics, lighting..."></textarea>

        <div id="csModelParamsBox" class="grid4" style="margin:12px 0"></div>

        <div class="row" style="justify-content:space-between;margin-top:8px">
          <div id="csLoraActiveNote" class="meta">Checking active LoRA stack...</div>
          <div class="row">
            <button type="button" class="btn ghost" onclick="csCompilePayload()">Compile API Payload</button>
            <button type="button" class="btn accent" onclick="csGenerate()">Dispatch / Generate Scene</button>
          </div>
        </div>
        <pre id="csPayloadOut" class="cloud-code" style="display:none;margin-top:12px"></pre>
        <div id="csRecentList" style="margin-top:14px"></div>
      </div>

      <!-- SUB 2: Music Video & Channel Blueprints -->
      <div id="csSubMv" style="display:none">
        <div class="grid4" style="margin-bottom:12px">
          <div><label class="fld" for="mvTitle">Music Video / Track Title</label><input id="mvTitle" value="Oath of the Storm-King (RAVNIR Style)" /></div>
          <div><label class="fld" for="mvStyleSel">Music Video Style Preset</label><select id="mvStyleSel"></select></div>
          <div><label class="fld" for="mvBpm">Tempo (BPM)</label><input id="mvBpm" type="number" value="112" min="60" max="180" /></div>
          <div><label class="fld" for="mvDur">Duration (sec)</label><input id="mvDur" type="number" value="32" min="12" max="180" /></div>
        </div>
        <div class="row" style="margin-bottom:14px">
          <button type="button" class="btn accent" onclick="mvAnalyzePlan()">Build Beat-Synced Shot List &amp; Suno/Lyria Prompts</button>
        </div>
        <div id="mvPlanOutput" style="margin-bottom:16px"></div>
        <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:var(--ink-muted);margin:14px 0 8px">8 Channel Production Archetypes</h3>
        <div id="mvArchetypeGrid" class="grid2"></div>
      </div>

      <!-- SUB 3: Reverse-Engineer Any AI Video -->
      <div id="csSubRev" style="display:none">
        <div class="grid2" style="margin-bottom:12px">
          <div><label class="fld" for="revUrl">Reference Video URL, R2 Key, or Higgsfield/Sora Share</label><input id="revUrl" placeholder="https://youtube.com/watch?v=... or showdowns/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4" /></div>
          <div><label class="fld" for="revTitle">Recipe Title (Optional)</label><input id="revTitle" placeholder="e.g. Nordic Slow-Motion Rain Battle Formula" /></div>
        </div>
        <label class="fld" for="revDesc">Extra Visual Notes (Optional)</label>
        <textarea id="revDesc" rows="2" placeholder="Describe any specific transition, lighting beat, or camera movement you want cloned..."></textarea>
        <div class="row" style="margin-top:12px">
          <button type="button" class="btn accent" onclick="csReverseEngineer(true)">Reverse-Engineer &amp; Save Recipe</button>
          <button type="button" class="btn ghost" onclick="csReverseEngineer(false)">Analyze Only</button>
        </div>
        <div id="revOutput" style="margin-top:14px"></div>
      </div>
    </div>
  </section>

  <!-- PARITY 3: GENERAL LORA MANAGER + DEEPSEEK PROMPT CRAFTER -->
  <section id="tab-lora_manager" class="tab">
    <div class="card">
      <h2>
        <span>Models &amp; LoRAs Hub (Civitai, Hugging Face, ComfyUI-Manager, OpenModelDB)</span>
        <div class="row">
          <button type="button" id="lmAgeBtn" class="btn ghost sm" onclick="openCloudAgeModal()">Verify 18+ Adult Access</button>
        </div>
      </h2>
      <div class="grid4" style="margin-bottom:10px">
        <div>
          <label class="fld" for="lmSource">Hub Source</label>
          <select id="lmSource">
            <option value="civitai">Civitai (LoRAs &amp; Checkpoints)</option>
            <option value="huggingface">Hugging Face Hub</option>
            <option value="comfyui_manager">ComfyUI-Manager Nodes/Models</option>
            <option value="openmodeldb">OpenModelDB (4x/8x Upscalers)</option>
          </select>
        </div>
        <div><label class="fld" for="lmQuery">Search Query</label><input id="lmQuery" value="cinematic skin lighting" placeholder="viking, anime, realism, detailer..." /></div>
        <div>
          <label class="fld" for="lmType">Asset Type</label>
          <select id="lmType">
            <option value="LORA">LoRA</option>
            <option value="Checkpoint">Checkpoint</option>
            <option value="Controlnet">ControlNet</option>
            <option value="ALL">All Types</option>
          </select>
        </div>
        <div>
          <label class="fld" for="lmNsfw">Content Rating Filter</label>
          <select id="lmNsfw" onchange="lmCheckNsfwSelect()">
            <option value="sfw">SFW / PG Only</option>
            <option value="mature">Mature R (18+ Required)</option>
            <option value="all_nsfw">All SFW + 18+ NSFW</option>
            <option value="nsfw_only">18+ NSFW Only</option>
          </select>
        </div>
      </div>
      <div class="row" style="margin-bottom:14px">
        <button type="button" class="btn accent" onclick="lmSearch()">Search Online Model Library</button>
        <button type="button" class="btn ghost" onclick="lmLoadAll()">Reload Repositories &amp; Active Stack</button>
      </div>
      <div id="lmSearchResults" class="grid2" style="margin-bottom:16px"></div>

      <div class="grid2">
        <div class="sub-box">
          <h3 style="margin:0 0 8px;font-size:13px">Active Project LoRA Stack (Injected into Cinema Studio &amp; ComfyUI)</h3>
          <div id="lmActiveStack" class="meta">No active LoRAs stacked yet.</div>
        </div>
        <div class="sub-box">
          <h3 style="margin:0 0 8px;font-size:13px">Codex &amp; DeepSeek AI Prompt Enhancer (SFW &amp; Uncensored 18+)</h3>
          <div class="row" style="margin-bottom:8px">
            <select id="dsKeyProvSel" style="width:auto">
              <option value="deepseek">DeepSeek Key</option>
              <option value="codex">Codex / OpenAI Key</option>
            </select>
            <input id="dsKeyInput" type="password" aria-label="Optional DeepSeek or Codex API key" placeholder="Optional DeepSeek or OpenAI sk-... key (saved in Cloud D1)" style="flex:1" />
            <button type="button" class="btn ghost sm" onclick="dsSaveKey()">Save Key</button>
          </div>
          <textarea id="dsIdeaInput" rows="2" aria-label="Shot idea for Codex or DeepSeek prompt enhancer" placeholder="Describe the shot idea to craft into trigger-enhanced positive/negative prompts..."></textarea>
          <div class="row" style="margin-top:8px">
            <select id="dsEngineSel" style="width:auto">
              <option value="codex">OpenAI Codex</option>
              <option value="deepseek">DeepSeek V3</option>
              <option value="deepseek_r1">DeepSeek R1</option>
              <option value="auto">Auto</option>
            </select>
            <select id="dsModeSel" style="width:auto">
              <option value="sfw">SFW Cinema Prompt</option>
              <option value="nsfw">18+ Uncensored Prompt</option>
            </select>
            <button type="button" class="btn accent sm" onclick="dsCraftPrompt()">Craft Prompt via Codex / DeepSeek</button>
          </div>
          <div id="dsCraftOut" class="meta" style="margin-top:8px"></div>
        </div>
      </div>
    </div>
  </section>

  <!-- PARITY 4: MANUSCRIPT INGEST & SERIES BIBLE -->
  <section id="tab-manuscript" class="tab">
    <div class="card">
      <h2>
        <span>Manuscript Ingestion &amp; Series Bible (Cloud D1)</span>
        <button type="button" class="btn ghost sm" onclick="msLoadSampleChapter()">Load Sample Chapter</button>
      </h2>
      ${buildParityVisualStrip([
        { title: "Chapter Breakdown", badge: "INGEST", desc: "Splits markdown or raw prose into numbered episodic beats & scene headings.", placeId: "gondolin", motion: "mt-anim-crane" },
        { title: "Cast DNA Extraction", badge: "CONTINUITY", desc: "Locks recurring hero & villain silhouettes across all generated shots.", placeId: "doriath", motion: "mt-anim-pan" },
        { title: "Episode Production Arc", badge: "SERIES", desc: "Syncs Parts I-XII directly into Cloud D1 & Local Studio Storyboard.", placeId: "nargothrond", motion: "mt-anim-push" },
      ])}
      <p class="meta" style="margin:0 0 12px">Upload or paste book chapters to split episodes automatically directly into Cloud Studio D1 — ready for storyboard generation across your Mac M5 Max &amp; RTX 3090 fleet.</p>
      <div class="grid2" style="margin-bottom:10px">
        <div><label class="fld" for="msTitle">Book / Film Series Title</label><input id="msTitle" placeholder="e.g. Children of Hurin — Act II" /></div>
        <div><label class="fld" for="msAuthor">Author / Adaptor</label><input id="msAuthor" placeholder="J.R.R. Tolkien / Studio" /></div>
      </div>
      <div style="margin-bottom:10px">
        <label class="fld" for="msText">Chapters Text (Markdown / Chapter headings)</label>
        <textarea id="msText" rows="7" placeholder="# Chapter 1: Return to Dor-lomin&#10;Mist lay heavy upon the fens as Turin rode north...&#10;&#10;# Chapter 2: The Shadow at the Crossing&#10;At dusk the torches flared along the stone bridge..."></textarea>
      </div>
      <div class="row">
        <button type="button" class="btn accent" onclick="msIngestBook()">Analyze Chapters &amp; Create Project in Cloud D1</button>
      </div>
      <div id="msResult" class="meta" style="margin-top:12px"></div>
    </div>
  </section>

  <!-- PARITY 5: VIDEO EDITOR & MULTI-TRACK TIMELINE -->
  <section id="tab-timeline" class="tab">
    <div class="card">
      <h2>
        <span>Multi-Track Video Editor &amp; Master Assembly</span>
        <button type="button" class="btn accent sm" onclick="tlDispatchExport()">Queue Master FFmpeg Export to Fleet</button>
      </h2>
      ${buildParityVisualStrip([
        { title: "2.39:1 / 16:9 Master Cut", badge: "V1 TRACK", desc: "Stitch Cloud R2 shot renders cleanly with frame-accurate transitions.", placeId: "numenor", motion: "mt-anim-pan" },
        { title: "C++ 3D Motion Overlay", badge: "V2 GUIDE", desc: "Verify pacing and framing continuity before final diffusion passes.", placeId: "nargothrond", motion: "mt-anim-push" },
        { title: "-14 LUFS Broadcast Mix", badge: "A1 FOLEY", desc: "Sidechain narration over orchestral score & environmental foley.", placeId: "helcaraxe", motion: "mt-anim-orbit" },
      ])}
      <p class="meta" style="margin:0 0 12px">Assemble rendered Cloud R2 shots, C++ 3D motion guides, neural voice tracks, and music beds into final 2.39:1 / 16:9 masters.</p>
      <div id="tlTracksBox" class="sub-box" style="margin-bottom:14px">Loading timeline tracks from Cloud R2 &amp; storyboard...</div>
      <div id="tlPreviewBox" style="display:none" class="sub-box"></div>
    </div>
  </section>

  <!-- PARITY 6: INTEGRATED SHOWDOWN LAB (SIDE-BY-SIDE A/B DROPDOWN COMPARISON) -->
  <section id="tab-showdown_embed" class="tab">
    <div class="card">
      <h2>
        <span>Side-by-Side Showdown Lab (2-Up A/B · Split Wipe · All Variants)</span>
        <div class="row">
          <select id="sdEmbRunSel" onchange="sdEmbSelectRun(this.value)" style="width:auto;min-width:260px"></select>
          <a href="/showdown" class="btn accent sm">Open Full Showdown Workspace (/showdown) →</a>
        </div>
      </h2>
      ${buildParityVisualStrip([
        { title: "Interactive Split-Wipe A/B", badge: "WIPE SLIDER", desc: "Scrub frame-by-frame across Variant A & B to spot skin or armor drift.", placeId: "nargothrond", motion: "mt-anim-push", wipe: true },
        { title: "Mac M5 Max vs RTX 3090", badge: "DUAL-GPU", desc: "Benchmark Apple MLX Q4 directly against CUDA FP8 & Wan 2.1 outputs.", placeId: "doriath", motion: "mt-anim-orbit" },
        { title: "Crown Winner to Workflows", badge: "PROMOTE", desc: "Save highest-scoring model & lens recipe into global presets.", placeId: "angband", motion: "mt-anim-ember" },
      ])}
      <div id="sdEmbCompareDeck">Loading Cloud Showdown runs (60s Dual-GPU Masters, 20s C++ V2V, RTX 3-Model Bake-Off)...</div>
    </div>
  </section>

  <!-- PARITY 7: C++ 3D MOTION GUIDE ENGINE -->
  <section id="tab-motion_guide" class="tab">
    <div class="card">
      <h2>
        <span>C++ 3D Motion Guide Engine (Mac Metal &amp; Windows Direct3D 11)</span>
        <div class="row">
          <select id="mgLlmSel" style="width:auto">
            <option value="codex">Codex</option>
            <option value="deepseek">DeepSeek V3</option>
            <option value="deepseek_r1">DeepSeek R1</option>
          </select>
          <button type="button" class="btn ghost sm" onclick="mgGenerateScript()">✨ AI Draft C++17 Scene</button>
          <button type="button" class="btn accent sm" onclick="mgDispatchRender()">Dispatch C++ Guide Render to Fleet</button>
        </div>
      </h2>
      ${buildParityVisualStrip([
        { title: "Deterministic C++17 Rig", badge: "METAL / DX11", desc: "Exact camera focal length, push speed & actor blocking keyframes.", placeId: "nargothrond", motion: "mt-anim-push" },
        { title: "16-Bit Z-Depth Conditioning", badge: "DEPTH PASS", desc: "Exports synchronized grayscale depth maps to lock spatial geometry.", placeId: "helcaraxe", motion: "mt-anim-orbit" },
        { title: "V2V Guided Diffusion", badge: "LTX / WAN V2V", desc: "Feeds C++ guide frames + character plates into final cinema models.", placeId: "angband", motion: "mt-anim-ember" },
      ])}
      <div class="grid2" style="margin-bottom:12px">
        <div><label class="fld" for="mgSlug">Scene Slug</label><input id="mgSlug" value="nargothrond-duel-preview" /></div>
        <div>
          <label class="fld" for="mgBackend">Target Render Hardware</label>
          <select id="mgBackend">
            <option value="any">Auto (Mac Metal or RTX Direct3D 11)</option>
            <option value="apple_mlx_mps">MacBook M5 Max (Metal)</option>
            <option value="nvidia_cuda">Windows RTX 3090 (DX11 / Vulkan)</option>
          </select>
        </div>
      </div>
      <label class="fld" for="mgIdea">Scene Action &amp; Camera Blocking Goal (for AI Director)</label>
      <input id="mgIdea" value="20s continuous 28mm push-in across stone bridge as dragon approaches warrior" style="margin-bottom:10px" />
      <label class="fld" for="mgCode">C++17 Motion Guide Source (rigs.hpp / camera blocking)</label>
      <textarea id="mgCode" rows="8" style="font-family:var(--font-mono);font-size:12.5px">// C++17 MovieTime Motion Guide Stub
// Edit blocking keyframes or click "AI Director: Draft C++17 Scene"
int totalFrames = 480; // 20s @ 24fps
float camStartZ = 18.0f, camEndZ = 4.5f;
</textarea>
      <div id="mgStatus" class="meta" style="margin-top:10px"></div>
    </div>
  </section>

  <!-- PARITY 8: COMFYUI PRO NODE GRAPH ENGINE -->
  <section id="tab-comfyui" class="tab">
    <div class="card">
      <h2>
        <span>ComfyUI Pro Node Graph Engine</span>
        <div class="row">
          <select id="cfWfSel" onchange="cfSelectWf(this.value)" style="width:auto;min-width:280px"></select>
          <button type="button" class="btn ghost sm" onclick="cfSaveTweaks()">Save Tweaks to Cloud D1</button>
          <button type="button" class="btn accent sm" onclick="cfQueueRender()">Queue ComfyUI Render</button>
        </div>
      </h2>
      <div id="cfNodeCards" class="grid4" style="margin-bottom:14px"></div>
      <div class="grid4" style="margin-bottom:12px">
        <div><label class="fld" for="cfCfg">CFG Guidance</label><input id="cfCfg" type="number" step="0.5" value="3.5" /></div>
        <div><label class="fld" for="cfSteps">Sampling Steps</label><input id="cfSteps" type="number" value="24" /></div>
        <div><label class="fld" for="cfDenoise">Denoise Strength</label><input id="cfDenoise" type="number" step="0.05" value="0.72" /></div>
        <div><label class="fld" for="cfCtrl">ControlNet Weight</label><input id="cfCtrl" type="number" step="0.05" value="0.70" /></div>
      </div>
      <div class="row" style="justify-content:space-between;margin-bottom:6px">
        <label class="fld" for="cfPrompt" style="margin:0">Positive Cinema Prompt</label>
        <div class="row" style="gap:6px">
          <select id="cfLlmSel" aria-label="ComfyUI Prompt Engine" style="width:auto;padding:4px 8px;font-size:11.5px">
            <option value="codex">Codex</option>
            <option value="deepseek">DeepSeek V3</option>
            <option value="deepseek_r1">DeepSeek R1</option>
          </select>
          <button type="button" class="btn ghost sm" onclick="cfEnhancePrompt()">✨ Generate / Polish Prompt</button>
        </div>
      </div>
      <textarea id="cfPrompt" rows="2" placeholder="Auto-combines with your active Cloud Project LoRA Stack..."></textarea>
      <div id="cfStatus" class="meta" style="margin-top:10px"></div>
    </div>
  </section>

  <!-- PARITY 9: VIRAL TRENDS & 1-CLICK STYLE STUDIO -->
  <section id="tab-trends" class="tab">
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:flex-start;margin-bottom:14px">
        <div>
          <span class="tag gold">VIRAL TRENDS · 1-CLICK IMAGE &amp; VIDEO REMIX ENGINE</span>
          <h2 style="margin:6px 0 4px">Viral Trends &amp; 1-Click Style Studio</h2>
          <p class="meta" style="margin:0;max-width:780px">Pick any trending AI format (Higgsfield VFX, Toy Blister Pack, Painterly Anime, Jumbotron, Earth-Zoom, Y2K Flash), drop in your Cast character or custom subject, and render on Mac M5 Max ($0), RTX 3090 ($0), or Cloud APIs.</p>
        </div>
        <button type="button" class="btn accent sm" onclick="trToggleCloneBox()">+ Clone New Trend from URL</button>
      </div>

      <div id="trCloneBox" class="sub-box" style="display:none;margin-bottom:16px">
        <div class="row" style="justify-content:space-between;margin-bottom:10px">
          <strong style="font-size:14px">Clone Any Trend from TikTok / Reels / Shorts Reference</strong>
          <button type="button" class="btn ghost sm" onclick="trToggleCloneBox()">Cancel</button>
        </div>
        <div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:10px">
          <div><label class="fld" for="trCloneUrl">Reference URL (Optional)</label><input id="trCloneUrl" placeholder="https://tiktok.com/... or https://youtube.com/shorts/..." /></div>
          <div><label class="fld" for="trCloneTitle">Trend Style Name</label><input id="trCloneTitle" placeholder="e.g. Hologram Concert Reveal" /></div>
          <div>
            <label class="fld" for="trCloneMod">Format Type</label>
            <select id="trCloneMod">
              <option value="combo">Both Image + Video</option>
              <option value="video">Video VFX</option>
              <option value="image">Image Style</option>
            </select>
          </div>
        </div>
        <label class="fld" for="trCloneDesc">What Happens Visually in This Trend?</label>
        <textarea id="trCloneDesc" rows="2" placeholder="Describe camera movement, lighting texture, subject reveal, or transition punch..."></textarea>
        <div class="row" style="margin-top:10px">
          <button type="button" class="btn accent sm" onclick="trCloneTrend()">Save Reusable 1-Click Trend</button>
        </div>
      </div>

      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <div id="trCatPills" class="mod-tabs" style="margin-bottom:0" role="tablist" aria-label="Trend Categories"></div>
        <div class="row" style="gap:8px">
          <div class="theme-switch" role="group" aria-label="Filter by Media Type">
            <button type="button" id="trFilterAll" class="active" onclick="trSetModFilter('all')">All</button>
            <button type="button" id="trFilterImg" onclick="trSetModFilter('image')">Image Styles</button>
            <button type="button" id="trFilterVid" onclick="trSetModFilter('video')">Video VFX</button>
          </div>
          <input id="trSearchInput" type="search" aria-label="Search viral trends" placeholder="Search trends..." oninput="trRenderCards()" style="width:210px" />
        </div>
      </div>

      <div class="trends-layout">
        <div>
          <div id="trCardsGrid" class="trend-grid">Loading 18+ trending AI formats...</div>
        </div>

        <aside class="trend-remix-panel" id="trRemixPanel" aria-label="Selected Trend 1-Click Remix Studio">
          <div id="trSelVisualBanner" class="mt-visual-frame mt-anim-push" style="height:140px;margin-bottom:10px;border:1px solid var(--border)">
            <img id="trSelPreviewImg" src="/api/r2/object/projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/t_rin_turambar.jpg" alt="Selected Trend Style" />
            <div class="mt-visual-vignette"></div>
            <div style="position:absolute;inset:8px 10px auto;display:flex;justify-content:space-between;z-index:2">
              <span class="mt-hud-pill" id="trSelVisualHud">LIVE STYLE PREVIEW</span>
              <span class="mt-hud-pill" id="trSelAspectHud">9:16</span>
            </div>
          </div>
          <div class="row" style="justify-content:space-between;margin-bottom:6px">
            <span class="tag gold" id="trSelBadge">SELECT TREND</span>
            <span class="meta" id="trSelPlatforms" style="font-size:11.5px">TikTok · Reels · Shorts</span>
          </div>
          <h3 id="trSelTitle" style="font-family:var(--font-display);font-size:19px;margin:2px 0 6px">Select a Trend Card</h3>
          <div id="trHookRuleBox" class="sub-box meta" style="padding:10px 12px;font-size:12.5px;margin-bottom:12px">Choose any trend on the left to unlock its 1-click remix fields and 2-second hook guide.</div>

          <div style="margin-bottom:10px">
            <label class="fld" for="trCastSel">Optional Cast Character Lock (Chronicles of Arda)</label>
            <select id="trCastSel" onchange="trRefreshPreview()"></select>
          </div>

          <div id="trSlotsBox" style="display:flex;flex-direction:column;gap:10px;margin-bottom:12px"></div>

          <div class="grid2" style="grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
            <div>
              <label class="fld">Generate Mode</label>
              <div class="row" style="gap:6px">
                <button type="button" id="trModeImg" class="btn ghost sm" style="flex:1;justify-content:center" onclick="trSetMode('image')">Viral Image</button>
                <button type="button" id="trModeVid" class="btn accent sm" style="flex:1;justify-content:center" onclick="trSetMode('video')">Viral Video</button>
              </div>
            </div>
            <div>
              <label class="fld" for="trAspectSel">Aspect Ratio</label>
              <select id="trAspectSel" onchange="trRefreshPreview()">
                <option value="9:16">9:16 Vertical (Shorts / Reels)</option>
                <option value="16:9">16:9 Widescreen (YouTube)</option>
                <option value="1:1">1:1 Square Feed</option>
                <option value="2.39:1">2.39:1 Anamorphic Cinema</option>
              </select>
            </div>
          </div>

          <div style="margin-bottom:12px">
            <label class="fld" for="trTargetSel">Render Engine / Computer</label>
            <select id="trTargetSel" onchange="trRefreshPreview()">
              <option value="mac_mlx">MacBook M5 Max ($0 Local · LTX-2.3 MLX / Z-Image)</option>
              <option value="rtx_3090">Windows RTX 3090 ($0 Local · LTX-CUDA / FLUX.1-dev)</option>
              <option value="cloud_pro">Cloud Pro Frontier API (Higgsfield / Veo 3.1 / Imagen 4)</option>
            </select>
          </div>

          <div style="margin-bottom:10px">
            <div class="row" style="justify-content:space-between;margin-bottom:6px">
              <label class="fld" for="trCompiledPrompt" style="margin:0">Compiled Trend Prompt (Editable)</label>
              <div class="row" style="gap:6px">
                <select id="trLlmSel" aria-label="Trend AI Prompt Engine" style="width:auto;padding:4px 8px;font-size:11px">
                  <option value="codex">Codex</option>
                  <option value="deepseek">DeepSeek V3</option>
                  <option value="deepseek_r1">DeepSeek R1</option>
                </select>
                <button type="button" class="btn ghost sm" onclick="trEnhancePrompt()">✨ Polish</button>
              </div>
            </div>
            <textarea id="trCompiledPrompt" rows="4" aria-label="Compiled trend prompt"></textarea>
          </div>

          <div id="trHookPreview" class="sub-box" style="padding:10px 12px;margin-bottom:12px">
            <div class="meta" style="font-size:12px"><strong>Hook Overlay:</strong> <span id="trHookText">—</span></div>
            <div class="meta" style="font-size:11.5px;margin-top:4px;color:var(--gold)" id="trHashText"></div>
          </div>

          <div class="row" style="justify-content:space-between;gap:8px">
            <button type="button" class="btn ghost sm" onclick="trCopyHook()">Copy Hook &amp; Tags</button>
            <button type="button" class="btn ghost sm" onclick="trSendToCinemaStudio()">Open in Cinema Studio →</button>
            <button type="button" class="btn accent" id="trGenBtn" style="flex:1;justify-content:center" onclick="trGenerateNow()">Generate Trend Now</button>
          </div>
          <div id="trActionStatus" class="meta" style="margin-top:8px"></div>
        </aside>
      </div>
    </div>

    <div class="card">
      <h2><span>Recent Trend Creations &amp; Queued Remixes</span></h2>
      <div id="trHistoryList" class="grid2"><div class="meta">No trend renders queued yet — pick a format above and hit Generate Trend Now.</div></div>
    </div>
  </section>
`;

export const PARITY_MODALS_HTML = `
  <!-- GUIDED VIDEO PRODUCTION WIZARD MODAL (INTERACTIVE 4-STEP STEPPER) -->
  <div id="cloudWizardModal" class="cloud-modal-bg" style="z-index:105" onclick="if(event.target===this)closeCloudWizard()">
    <div role="dialog" aria-modal="true" aria-label="Guided Video Production Wizard" class="cloud-modal-panel" style="max-width:820px">
      <div class="row" style="justify-content:space-between;margin-bottom:14px">
        <div>
          <span class="tag gold">4-STEP GUIDED WORKFLOW WIZARD</span>
          <h2 style="margin:6px 0 0;font-family:var(--font-display);font-size:23px;font-weight:500">Create, Inspect QA &amp; Save Winning Video Pipelines</h2>
        </div>
        <button type="button" class="btn ghost sm" onclick="closeCloudWizard()">Close ✕</button>
      </div>

      <div class="wiz-steps" role="tablist" aria-label="Wizard Steps">
        <button type="button" id="wizStepBtn1" class="wiz-step-btn active" onclick="wizSetStep(1)">1. Pipeline Preset</button>
        <button type="button" id="wizStepBtn2" class="wiz-step-btn" onclick="wizSetStep(2)">2. Scene &amp; Brief</button>
        <button type="button" id="wizStepBtn3" class="wiz-step-btn" onclick="wizSetStep(3)">3. Format &amp; Save</button>
        <button type="button" id="wizStepBtn4" class="wiz-step-btn" onclick="wizSetStep(4)">4. Review &amp; Launch</button>
      </div>

      <div id="wizPane1">
        <div class="meta" style="margin-bottom:10px">Choose a battle-tested workflow preset (or customize after):</div>
        <div id="wizPresetGrid" class="grid2" style="margin-bottom:14px"></div>
        <div class="row" style="justify-content:flex-end">
          <button type="button" class="btn accent" onclick="wizSetStep(2)">Next: Scene &amp; Brief →</button>
        </div>
      </div>

      <div id="wizPane2" style="display:none">
        <div style="margin-bottom:10px">
          <div class="fld" style="margin-bottom:6px">1. Choose Visual Realm / Place (Sets Atmosphere &amp; Optics)</div>
          <div id="wizPlacesStrip" class="place-strip"></div>
        </div>
        <div class="sub-box" style="margin-bottom:12px;padding:10px 12px">
          <div class="row" style="justify-content:space-between;margin-bottom:6px">
            <span class="fld" style="margin:0">2. Generate Scene &amp; Prompts with Codex or DeepSeek</span>
            <span class="meta" id="wizLlmStatus" style="font-size:11px">Codex / DeepSeek Ready</span>
          </div>
          <div class="row" style="gap:8px">
            <select id="wizLlmSel" aria-label="Wizard AI Prompt Engine" style="width:auto;min-width:190px">
              <option value="codex">OpenAI Codex (GPT-4.1 / Codex)</option>
              <option value="deepseek">DeepSeek V3 Chat API</option>
              <option value="deepseek_r1">DeepSeek R1 Reasoner</option>
              <option value="auto">Auto (DeepSeek -&gt; Codex -&gt; Architect)</option>
            </select>
            <button type="button" class="btn accent sm" onclick="wizGeneratePrompt('wizard_brief')">✨ Generate Scene &amp; Prompts</button>
            <button type="button" class="btn ghost sm" onclick="wizGeneratePrompt('prompt')">Enhance Brief</button>
          </div>
        </div>
        <div class="chip-row">
          <button type="button" class="recipe-chip" onclick="document.getElementById('wizTitle').value='Bridge of Nargothrond — Hero Cut';document.getElementById('wizBrief').value='20s 65mm anamorphic tracking shot across misty stone arches as Turin faces Glaurung with roaring embers and orchestral tension.'">Turin vs Glaurung Preset Brief</button>
          <button type="button" class="recipe-chip" onclick="document.getElementById('wizTitle').value='RAVNIR — Storm Cliff Anthem';document.getElementById('wizBrief').value='32s 112 BPM beat-synced Viking longship battle sequence in torrential rain with torchlight sparks and choral drops.'">RAVNIR Music Video Brief</button>
        </div>
        <div style="margin-bottom:12px"><label class="fld" for="wizTitle">Scene Title</label><input id="wizTitle" value="Bridge of Nargothrond — Hero Cut" /></div>
        <label class="fld" for="wizBrief">Action, Dialogue &amp; Camera Plan</label>
        <textarea id="wizBrief" rows="3" placeholder="Describe camera path, characters, and voiceover beat..."></textarea>
        <div class="row" style="justify-content:space-between;margin-top:14px">
          <button type="button" class="btn ghost" onclick="wizSetStep(1)">← Back</button>
          <button type="button" class="btn accent" onclick="wizSetStep(3)">Next: Format &amp; Save →</button>
        </div>
      </div>

      <div id="wizPane3" style="display:none">
        <div class="grid2" style="margin-bottom:12px">
          <div><label class="fld" for="wizDur">Duration (sec)</label><input id="wizDur" type="number" value="20" min="4" max="180" /></div>
          <div>
            <label class="fld" for="wizAspect">Aspect Ratio</label>
            <select id="wizAspect">
              <option value="2.39:1">2.39:1 Anamorphic Cinema</option>
              <option value="16:9">16:9 Widescreen 4K</option>
              <option value="9:16">9:16 Vertical Shorts / Reels</option>
            </select>
          </div>
        </div>
        <div style="margin-bottom:12px">
          <label class="fld" for="wizEngine">Execution Target</label>
          <select id="wizEngine">
            <option value="local-mlx-ltx23">Mac M5 Max · LTX-2.3 MLX ($0 Local)</option>
            <option value="rtx3090-comfy-wan">Windows RTX 3090 · ComfyUI Wan 2.1 ($0 Local)</option>
            <option value="higgsfield-cinema-4">Higgsfield Cinema Studio 4.0 (Cloud API)</option>
          </select>
        </div>
        <div class="sub-box row" style="justify-content:space-between;margin-bottom:14px">
          <input id="wizSaveName" aria-label="Custom workflow preset name" placeholder="Save custom preset name..." style="flex:1;min-width:200px" />
          <button type="button" class="btn ghost sm" onclick="wizSaveCustomPreset()">Save Reusable Preset</button>
        </div>
        <div class="row" style="justify-content:space-between">
          <button type="button" class="btn ghost" onclick="wizSetStep(2)">← Back</button>
          <button type="button" class="btn accent" onclick="wizSetStep(4)">Next: Pre-Flight Review →</button>
        </div>
      </div>

      <div id="wizPane4" style="display:none">
        <div id="wizReviewBox" class="sub-box" style="margin-bottom:14px"></div>
        <div class="row" style="justify-content:space-between">
          <button type="button" class="btn ghost" onclick="wizSetStep(3)">← Back</button>
          <button type="button" class="btn accent" onclick="wizLaunchPipeline()">Launch Pipeline on Cloud Fleet</button>
        </div>
      </div>

      <div id="wizStatus" class="meta" style="margin-top:10px"></div>
    </div>
  </div>

  <!-- 18+ AGE VERIFICATION MODAL -->
  <div id="cloudAgeModal" class="cloud-modal-bg" style="z-index:110" onclick="if(event.target===this)closeCloudAgeModal()">
    <div role="dialog" aria-modal="true" aria-label="18+ Age Verification" class="cloud-modal-panel" style="max-width:460px">
      <span class="tag run">18+ ADULT CONTENT VERIFICATION</span>
      <h2 style="margin:10px 0 8px;font-size:20px">Confirm You Are 18+ Years Old</h2>
      <p class="meta" style="line-height:1.55;margin-bottom:16px">Unlocking Mature / 18+ NSFW Civitai LoRAs and DeepSeek uncensored prompting applies strictly to consenting adult depictions. Non-consensual, minor, or illegal content remains hard-blocked server-side.</p>
      <div class="row" style="justify-content:flex-end">
        <button type="button" class="btn ghost" onclick="closeCloudAgeModal()">Keep SFW Only</button>
        <button type="button" class="btn accent" onclick="confirmCloud18Plus()">I Confirm I Am 18+</button>
      </div>
    </div>
  </div>

  <!-- SLIDE-OUT AI DIRECTOR & VISION COPILOT DRAWER -->
  <aside id="cloudAiDrawer" aria-label="AI Director & Vision Assistant" style="display:none;position:fixed;top:0;right:0;bottom:0;width:420px;max-width:94vw;z-index:108;background:var(--rail);border-left:1px solid var(--border-hi);flex-direction:column;justify-content:space-between;padding:18px;box-shadow:-18px 0 48px rgba(0,0,0,0.45)">
    <div style="display:flex;flex-direction:column;height:100%;min-height:0">
      <div class="row" style="justify-content:space-between;padding-bottom:12px;border-bottom:1px solid var(--border)">
        <div>
          <strong style="font-family:var(--font-display);font-size:17px">AI Director &amp; Vision Copilot</strong>
          <div class="meta" style="font-size:12px">Synced across Local Studio, Cloud D1 &amp; Fleet</div>
        </div>
        <button type="button" class="btn ghost sm" onclick="toggleCloudAiDrawer(false)">Close ✕</button>
      </div>
      <div id="drawerAiMessages" style="flex:1;overflow-y:auto;padding:12px 0;display:flex;flex-direction:column;gap:10px">
        <div class="sub-box meta">Ask me to review Showdown renders, inspect C++ blocking, craft prompts, or plan Part VI shots.</div>
      </div>
      <form onsubmit="sendDrawerAiChat(event)" style="border-top:1px solid var(--border);padding-top:12px;display:flex;gap:8px">
        <input id="drawerAiInput" aria-label="Ask AI Director message" placeholder="Ask AI Director anything..." style="flex:1" />
        <button type="submit" class="btn accent sm">Send</button>
      </form>
    </div>
  </aside>
`;

export const PARITY_SCRIPT_JS = `
let CLOUD_AGE_18 = false;
let CS_CATALOG = null;
let LM_DATA = null;
let CF_WORKFLOWS = [];
let WIZ_PRESETS = [];
let WIZ_ACTIVE_ID = '';
let HC_MCP_MANIFEST = null;
let HC_MCP_TAB = 'cherry';
let SD_EMB_RUNS = [];
let SD_EMB_CUR = null;

function showToast(msg, isErr) {
  if (typeof showBanner === 'function') showBanner(msg, !isErr);
}
function syncAgePills() {
  const b1 = document.getElementById('hcAgePillBtn');
  const b2 = document.getElementById('lmAgeBtn');
  if (b1) b1.textContent = CLOUD_AGE_18 ? '18+ Adult Mode Unlocked' : '18+ Gate: SFW Protected';
  if (b2) b2.textContent = CLOUD_AGE_18 ? '18+ NSFW Enabled' : 'Verify 18+ Adult Access';
}
function openCloudAgeModal() {
  const m = document.getElementById('cloudAgeModal');
  if (m) m.style.display = 'flex';
}
function closeCloudAgeModal() {
  const m = document.getElementById('cloudAgeModal');
  if (m) m.style.display = 'none';
}
function confirmCloud18Plus() {
  CLOUD_AGE_18 = true;
  closeCloudAgeModal();
  syncAgePills();
  showToast('18+ Adult Mode unlocked for this Cloud Studio session.');
}

function toggleCloudAiDrawer(open) {
  const d = document.getElementById('cloudAiDrawer');
  if (!d) return;
  const isOpen = d.style.display === 'flex';
  const target = typeof open === 'boolean' ? open : !isOpen;
  d.style.display = target ? 'flex' : 'none';
}
async function sendDrawerAiChat(e) {
  e.preventDefault();
  const inp = document.getElementById('drawerAiInput');
  const box = document.getElementById('drawerAiMessages');
  const msg = (inp?.value || '').trim();
  if (!msg) return;
  inp.value = '';
  box.innerHTML += '<div class="sub-box" style="margin-left:24px;font-size:12px"><strong>You:</strong> ' + esc(msg) + '</div>';
  box.scrollTop = box.scrollHeight;
  try {
    const r = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg }),
    }).then(x => x.json());
    const reply = r.reply || r.error || 'Done.';
    box.innerHTML += '<div class="sub-box" style="margin-right:16px;font-size:12px"><strong>AI Director:</strong><div style="margin-top:4px;white-space:pre-wrap">' + esc(reply) + '</div></div>';
    box.scrollTop = box.scrollHeight;
  } catch (ex) {
    box.innerHTML += '<div class="sub-box" style="color:var(--err);font-size:12px">' + esc(ex) + '</div>';
  }
}

// ===== 1. HELP COACH & MCP =====
async function loadCloudHelpCoach(forceToast) {
  try {
    const d = await fetch('/api/help-coach', { cache: 'no-store' }).then(r => r.json());
    const strip = document.getElementById('hcFleetStrip');
    const st = d.status || {};
    const workers = st.workers || [];
    if (strip) {
      strip.innerHTML = workers.map(w =>
        '<span class="tag ' + (w.busy ? 'run' : 'ok') + '">' + esc(w.name) + ': ' + (w.busy ? esc(w.activeJob || 'Rendering') : 'Ready') + '</span>'
      ).join('') +
      '<span class="tag gold">' + ((st.activeLoraStack || []).length) + ' Active LoRAs</span>' +
      '<span class="tag ' + (st.deepseekConfigured ? 'ok' : 'wait') + '">' + (st.deepseekConfigured ? 'DeepSeek API Ready' : 'DeepSeek Optional') + '</span>';
    }
    if (d.mcpServer?.endpoint) {
      const ep = document.getElementById('hcMcpEndpoint');
      if (ep) ep.textContent = d.mcpServer.endpoint;
    }
    if (forceToast) showToast('Help Coach fleet telemetry refreshed.');
  } catch (e) {}
}
function hcSetChip(text, isNsfw) {
  if (isNsfw && !CLOUD_AGE_18) openCloudAgeModal();
  const el = document.getElementById('hcGoalInput');
  if (el) el.value = text;
}
async function hcBuildPlan() {
  const goal = (document.getElementById('hcGoalInput')?.value || '').trim();
  const dur = Number(document.getElementById('hcDurSel')?.value || 4);
  if (!goal) return showToast('Enter a creative goal first.', true);
  const box = document.getElementById('hcPlanBox');
  box.style.display = 'block';
  box.innerHTML = '<div class="meta">Building action plan &amp; scanning Civitai LoRAs...</div>';
  const r = await fetch('/api/help-coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'plan', userGoal: goal, durationSec: dur, ageVerified18Plus: CLOUD_AGE_18 }),
  });
  const d = await r.json();
  if (!r.ok || !d.ok) {
    box.innerHTML = '<div style="color:var(--err);font-size:12.5px">' + esc(d.error || 'Plan failed') + '</div>';
    if (r.status === 403) openCloudAgeModal();
    return;
  }
  const p = d.plan;
  box.innerHTML = '<strong>Action Plan (' + esc(p.recommendedModelId) + ' · ' + p.durationSec + 's)</strong>' +
    '<div class="meta" style="margin:6px 0"><strong>Crafted Prompt:</strong> ' + esc(p.craftedPrompt) + '</div>' +
    '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">' +
      (p.steps || []).map((s, i) => '<div style="font-size:12px"><b>' + (i + 1) + '. ' + esc(s.title) + ':</b> <span class="meta">' + esc(s.detail) + '</span></div>').join('') +
    '</div>' +
    ((p.recommendedLoras || []).length ? '<div class="meta" style="margin-top:8px"><strong>Matched Civitai LoRAs:</strong> ' + p.recommendedLoras.map(l => esc(l.name)).join(' · ') + '</div>' : '');
}
async function hcRunAutonomous(mode) {
  const goal = (document.getElementById('hcGoalInput')?.value || '').trim();
  const backend = document.getElementById('hcBackendSel')?.value || 'auto';
  const dur = Number(document.getElementById('hcDurSel')?.value || 4);
  if (!goal) return showToast('Enter a creative goal first.', true);
  const mc = document.getElementById('hcMissionControl');
  const st = document.getElementById('hcMissionStatus');
  const tl = document.getElementById('hcTraceList');
  const sb = document.getElementById('hcSummaryBox');
  mc.style.display = 'block';
  st.textContent = 'RUNNING...';
  tl.innerHTML = '<div class="meta">Calling MovieTime Cloud MCP tools...</div>';
  sb.innerHTML = '';
  const r = await fetch('/api/help-coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: mode || 'agent_run', userGoal: goal, backend, durationSec: dur, ageVerified18Plus: CLOUD_AGE_18 }),
  });
  const d = await r.json();
  if (!r.ok || !d.ok) {
    st.textContent = 'BLOCKED / ERROR';
    tl.innerHTML = '<div style="color:var(--err);font-size:12.5px">' + esc(d.error || 'Run failed') + '</div>';
    if (r.status === 403) openCloudAgeModal();
    return;
  }
  const run = d.run;
  st.textContent = 'COMPLETED (' + (run.toolCalls || []).length + ' TOOLS)';
  tl.innerHTML = (run.toolCalls || []).map(c =>
    '<div class="sub-box" style="padding:10px 12px"><div class="row" style="justify-content:space-between"><strong>' + esc(c.tool) + '</strong><span class="tag ok">OK · ' + c.durationMs + 'ms</span></div><div class="meta" style="margin-top:4px;font-family:monospace;font-size:11px">' + esc(c.summary) + '</div></div>'
  ).join('');
  sb.innerHTML = '<strong>Autonomous Producer Summary</strong><div class="meta" style="margin-top:4px;line-height:1.55">' + esc(run.agentReply) + '</div>';
  loadAll();
}
async function hcTestMcp() {
  const out = document.getElementById('hcMcpResult');
  out.textContent = 'Pinging /api/mcp...';
  const manifest = await fetch('/api/mcp').then(r => r.json());
  HC_MCP_MANIFEST = manifest;
  const list = await fetch('/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  }).then(r => r.json());
  const tools = list.result?.tools || [];
  out.innerHTML = '<span class="tag ok">CLOUD MCP LIVE · ' + tools.length + ' TOOLS</span> ' + tools.map(t => '<code>' + esc(t.name) + '</code>').join(' ');
}
async function hcToggleMcpConfigs() {
  const box = document.getElementById('hcMcpConfigs');
  if (box.style.display === 'none') {
    box.style.display = 'block';
    if (!HC_MCP_MANIFEST) HC_MCP_MANIFEST = await fetch('/api/mcp').then(r => r.json());
    hcShowMcpTab(HC_MCP_TAB);
  } else {
    box.style.display = 'none';
  }
}
function hcShowMcpTab(tab) {
  HC_MCP_TAB = tab;
  const el = document.getElementById('hcMcpCode');
  const cfg = HC_MCP_MANIFEST?.clientConfigs || {};
  if (!el) return;
  if (tab === 'cherry') el.textContent = JSON.stringify(cfg.cherryStudioDeepSeek || {}, null, 2);
  else if (tab === 'claude') el.textContent = JSON.stringify(cfg.claudeDesktopOrCursor || {}, null, 2);
  else el.textContent = String(cfg.codexCliToml || '');
}
function hcCopyMcpConfig() {
  const txt = document.getElementById('hcMcpCode')?.textContent || '';
  navigator.clipboard.writeText(txt);
  showToast('Copied Cloud MCP client configuration!');
}

// ===== 2. CINEMA STUDIO (31 MODELS + MUSIC VIDEO + REVERSE ENGINEER) =====
function csSwitchSub(sub) {
  document.getElementById('csSubDirector').style.display = sub === 'director' ? 'block' : 'none';
  document.getElementById('csSubMv').style.display = sub === 'music_video' ? 'block' : 'none';
  document.getElementById('csSubRev').style.display = sub === 'reverse' ? 'block' : 'none';
}
async function loadCloudCinemaStudio() {
  if (!CS_CATALOG) {
    CS_CATALOG = await fetch('/api/cinema-studio', { cache: 'no-store' }).then(r => r.json());
    const mv = await fetch('/api/music-video', { cache: 'no-store' }).then(r => r.json());
    CS_CATALOG.mv = mv;
    const fill = (id, list, fn) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = (list || []).map(fn).join('');
    };
    fill('csCamMoveSel', CS_CATALOG.cameraMoves, m => '<option value="' + esc(m.id) + '">' + esc(m.name || m.label) + (m.category ? ' (' + esc(m.category) + ')' : '') + '</option>');
    fill('csBodySel', CS_CATALOG.cameraBodies, b => '<option value="' + esc(b.id) + '">' + esc(b.label || b.name || b.id) + '</option>');
    fill('csLensSel', CS_CATALOG.lensFamilies, l => '<option value="' + esc(l.id) + '">' + esc(l.label || l.name || l.id) + '</option>');
    fill('csFocalSel', CS_CATALOG.focalLengths, f => '<option value="' + esc(f.id) + '">' + esc(f.label || f.name || f.id) + '</option>');
    fill('csGradeSel', CS_CATALOG.colorGrades, g => '<option value="' + esc(g.id) + '">' + esc(g.label || g.name || g.id) + '</option>');
    fill('csRecipeSel', [{ id: '', name: 'Select 10+ Pro Workflow Recipes...' }].concat(CS_CATALOG.recipes || []), r => '<option value="' + esc(r.id) + '">' + esc(r.name || r.label || r.id) + '</option>');
    fill('mvStyleSel', mv.styles, s => '<option value="' + esc(s.id) + '">' + esc(s.name || s.label) + (s.defaultBpm ? ' (' + s.defaultBpm + ' BPM)' : '') + '</option>');
    const recChips = document.getElementById('csRecipeChips');
    if (recChips) {
      recChips.innerHTML = (CS_CATALOG.recipes || []).slice(0, 6).map(r =>
        '<button type="button" class="recipe-chip" data-recipe="' + esc(r.id) + '" onclick="csApplyRecipe(\\'' + esc(r.id) + '\\')">' + esc(r.name || r.id) + '</button>'
      ).join('');
    }
    const mods = ['all', 'video', 'image', 'music', 'voice', 'lipsync'];
    const labels = { all: 'All Engines', video: 'AI Video', image: 'Images', music: 'Music', voice: 'Voice', lipsync: 'Lipsync' };
    const pillBox = document.getElementById('csModPills');
    if (pillBox) {
      const curMod = document.getElementById('csModality')?.value || 'video';
      pillBox.innerHTML = mods.map(m => {
        const cnt = m === 'all' ? (CS_CATALOG.models || []).length : (CS_CATALOG.models || []).filter(x => x.modality === m).length;
        return '<button type="button" class="mod-pill ' + (curMod === m ? 'active' : '') + '" data-mod="' + m + '" onclick="csSetModality(\\'' + m + '\\')"><span>' + labels[m] + '</span><span class="cnt">' + cnt + '</span></button>';
      }).join('');
    }
    const archGrid = document.getElementById('mvArchetypeGrid');
    if (archGrid) {
      archGrid.innerHTML = (mv.archetypes || []).map(a => {
        const imgUrl = a.previewR2Key ? ('/api/r2/object/' + encodeURI(a.previewR2Key)) : '';
        const vidUrl = a.previewVideoR2Key ? ('/api/r2/object/' + encodeURI(a.previewVideoR2Key)) : '';
        return '<div class="sub-box" style="overflow:hidden;padding:0">' +
          (imgUrl ? '<div class="mt-visual-frame ' + esc(a.motionClass || 'mt-anim-push') + '" style="height:110px;border-radius:0;border-bottom:1px solid var(--border)" onmouseenter="var v=this.querySelector(\\'video\\');if(v)v.play().catch(function(){})" onmouseleave="var v=this.querySelector(\\'video\\');if(v){v.pause();v.style.opacity=\\'0\\'}"><img src="' + imgUrl + '" alt="' + esc(a.name) + '" loading="lazy" />' + (vidUrl ? '<video src="' + vidUrl + '" poster="' + imgUrl + '" muted loop playsinline preload="none" style="position:absolute;inset:0;opacity:0;transition:opacity 0.25s" onplay="this.style.opacity=\\'1\\'"></video>' : '') + '<div class="mt-visual-vignette"></div><div style="position:absolute;inset:7px 8px auto;display:flex;justify-content:space-between;z-index:2"><span class="mt-hud-pill">' + esc(a.category || 'Archetype') + '</span><span class="mt-hud-pill">' + esc(a.aspectRatio) + '</span></div></div>' : '') +
          '<div style="padding:12px"><div class="row" style="justify-content:space-between"><strong>' + esc(a.name) + '</strong><span class="tag gold">' + esc(a.aspectRatio) + '</span></div><div class="meta" style="margin:5px 0">' + esc(a.referenceChannel) + '</div><div class="meta" style="font-size:12px">' + esc(a.tagline) + '</div></div></div>';
      }).join('');
    }
    csRenderPlacesStrip();
    csFilterModels();
    csRenderRigSummary();
  }
  const active = CS_CATALOG.activeLoras || [];
  const note = document.getElementById('csLoraActiveNote');
  if (note) note.textContent = active.length ? ('Active LoRA Stack (' + active.length + '): ' + active.map(l => l.name + ' @ ' + l.weight).join(', ')) : 'No active LoRAs stacked (manage in Models & LoRAs).';
}
function csSetModality(mod) {
  const sel = document.getElementById('csModality');
  if (sel) sel.value = mod;
  document.querySelectorAll('#csModPills .mod-pill').forEach(b => b.classList.toggle('active', b.getAttribute('data-mod') === mod));
  csFilterModels();
}
function csFilterModels() {
  const mod = document.getElementById('csModality')?.value || 'all';
  const sel = document.getElementById('csModelSel');
  if (!sel || !CS_CATALOG) return;
  const list = (CS_CATALOG.models || []).filter(m => mod === 'all' || m.modality === mod);
  sel.innerHTML = list.map(m => '<option value="' + esc(m.id) + '">' + esc(m.name) + ' (' + esc(m.provider) + ')</option>').join('');
  const cards = document.getElementById('csModelCardGrid');
  if (cards) {
    cards.innerHTML = list.map(m =>
      '<button type="button" class="model-pick" data-model="' + esc(m.id) + '" onclick="csPickModel(\\'' + esc(m.id) + '\\')">' +
        '<strong>' + esc(m.name) + '</strong>' +
        '<div class="mp-sub"><span>' + esc(m.vendor || m.provider) + '</span><span>' + esc(m.costEstimate || m.badge || '') + '</span></div>' +
      '</button>'
    ).join('');
  }
  csOnModelChange();
}
function csPickModel(id) {
  const sel = document.getElementById('csModelSel');
  if (sel) sel.value = id;
  csOnModelChange();
}
function csOnModelChange() {
  const mid = document.getElementById('csModelSel')?.value;
  document.querySelectorAll('#csModelCardGrid .model-pick').forEach(b => b.classList.toggle('active', b.getAttribute('data-model') === mid));
  const m = (CS_CATALOG?.models || []).find(x => x.id === mid);
  const box = document.getElementById('csModelParamsBox');
  if (!m || !box) return;
  box.innerHTML = (m.params || []).slice(0, 4).map(p => {
    const defVal = p.default !== undefined ? p.default : (p.defaultValue !== undefined ? p.defaultValue : '');
    let ctrl = '';
    if (p.kind === 'select' && Array.isArray(p.options)) {
      ctrl = '<select data-cs-param="' + esc(p.key) + '">' + p.options.map(o => {
        const optVal = (o && typeof o === 'object') ? String(o.value ?? '') : String(o ?? '');
        const optLbl = (o && typeof o === 'object') ? String(o.label ?? o.name ?? o.value ?? '') : String(o ?? '');
        return '<option value="' + esc(optVal) + '"' + (optVal === String(defVal) ? ' selected' : '') + '>' + esc(optLbl) + '</option>';
      }).join('') + '</select>';
    } else if (p.kind === 'toggle') {
      ctrl = '<select data-cs-param="' + esc(p.key) + '"><option value="true"' + (defVal === true ? ' selected' : '') + '>Enabled</option><option value="false"' + (defVal === false ? ' selected' : '') + '>Disabled</option></select>';
    } else {
      ctrl = '<input data-cs-param="' + esc(p.key) + '" value="' + esc(String(defVal)) + '" />';
    }
    return '<div><label class="fld">' + esc(p.label) + '</label>' + ctrl + '</div>';
  }).join('');
}
function csRenderRigSummary() {
  const txt = document.getElementById('csRigSummaryText');
  if (!txt) return;
  const pickTxt = (id) => { const s = document.getElementById(id); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent : ''; };
  const parts = [pickTxt('csBodySel'), pickTxt('csLensSel'), pickTxt('csFocalSel'), pickTxt('csCamMoveSel'), pickTxt('csGradeSel')].filter(Boolean);
  txt.textContent = parts.join(' · ') || 'Select camera optics & color grade';
  csUpdateMovePreview();
}
let CS_PLACE_ID = 'nargothrond';
function csRenderPlacesStrip() {
  const box = document.getElementById('csPlacesStrip');
  const places = CS_CATALOG?.places || [];
  if (!box || !places.length) return;
  box.innerHTML = places.map(pl =>
    '<button type="button" class="place-chip ' + (pl.id === CS_PLACE_ID ? 'active' : '') + '" onclick="csPickPlace(\\'' + esc(pl.id) + '\\')">' +
      '<div class="mt-visual-frame ' + esc(pl.motionClass || 'mt-anim-push') + '" style="height:44px;border-radius:0"><img src="/api/r2/object/' + encodeURI(pl.r2Key) + '" alt="' + esc(pl.name) + '" loading="lazy" /><div class="mt-visual-vignette"></div></div>' +
      '<div style="padding:3px 6px;font-size:9.5px;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(pl.name.split('—')[0].trim()) + '</div>' +
    '</button>'
  ).join('');
  csUpdateMovePreview();
}
function csPickPlace(pid) {
  CS_PLACE_ID = pid;
  csRenderPlacesStrip();
  const pl = (CS_CATALOG?.places || []).find(x => x.id === pid);
  if (!pl) return;
  const gs = document.getElementById('csGradeSel');
  if (gs && pl.colorGradeId) gs.value = pl.colorGradeId;
  const pEl = document.getElementById('csPromptInput');
  const shortName = pl.name.split('—')[0].trim();
  if (pEl && !pEl.value.includes(shortName)) {
    pEl.value = (pl.atmospherePrompt + ' ' + pEl.value).trim();
  }
  csRenderRigSummary();
}
function csUpdateMovePreview() {
  const card = document.getElementById('csMovePreviewCard');
  if (!card) return;
  const mvId = document.getElementById('csCamMoveSel')?.value || 'dolly_push';
  const animMap = CS_CATALOG?.cameraMoveAnimMap || {};
  const anim = animMap[mvId] || { motionClass: 'mt-anim-push', hudLabel: mvId.toUpperCase() };
  const pl = (CS_CATALOG?.places || []).find(x => x.id === CS_PLACE_ID);
  card.className = 'mt-visual-frame ' + (anim.motionClass || 'mt-anim-push');
  if (pl?.r2Key) {
    const img = card.querySelector('img');
    if (img) img.src = '/api/r2/object/' + encodeURI(pl.r2Key);
  }
  const mh = document.getElementById('csMoveHudBadge');
  const ph = document.getElementById('csPlaceHudBadge');
  if (mh) mh.textContent = anim.hudLabel || mvId.toUpperCase();
  if (ph) ph.textContent = pl ? pl.name.split('—')[0].trim().toUpperCase() : 'CINEMA RIG';
}
async function csEnhancePrompt() {
  const mode = document.getElementById('csLlmModeSel')?.value || 'sfw';
  if (mode === 'nsfw' && !CLOUD_AGE_18) { openCloudAgeModal(); return; }
  const backend = document.getElementById('csLlmEngineSel')?.value || 'codex';
  const pl = (CS_CATALOG?.places || []).find(x => x.id === CS_PLACE_ID);
  const pEl = document.getElementById('csPromptInput');
  const note = document.getElementById('csLlmNote');
  const idea = (pEl?.value || '').trim() || (pl ? pl.atmospherePrompt : 'Epic cinematic confrontation');
  if (note) note.textContent = 'Generating via ' + backend + '...';
  try {
    const d = await fetch('/api/prompt-enhancer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idea,
        mode,
        backend,
        targetArchitecture: document.getElementById('csModelSel')?.value || 'Higgsfield Cinema 4',
        triggerWords: (CS_CATALOG?.activeLoras || []).flatMap(l => l.triggerWords || []),
        placeContext: pl ? { name: pl.name, atmosphere: pl.atmospherePrompt } : undefined,
        ageVerified18Plus: CLOUD_AGE_18,
      }),
    }).then(r => r.json());
    if (!d.ok) throw new Error(d.error || 'Prompt enhance failed');
    if (pEl && d.positivePrompt) pEl.value = d.positivePrompt;
    if (note) note.textContent = d.backendUsed + (d.keyHint ? ' · Architect' : ' · Live');
    showToast('Prompt crafted with ' + d.backendUsed + '!');
  } catch (e) {
    if (note) note.textContent = String(e.message || e);
    showToast(String(e.message || e), true);
  }
}
function csApplyRecipe(rid) {
  const sel = document.getElementById('csRecipeSel');
  if (sel) sel.value = rid;
  document.querySelectorAll('#csRecipeChips .recipe-chip').forEach(b => b.classList.toggle('active', b.getAttribute('data-recipe') === rid));
  const r = (CS_CATALOG?.recipes || []).find(x => x.id === rid);
  if (!r) return;
  const p = document.getElementById('csPromptInput');
  if (p) p.value = r.samplePrompt || r.defaultPrompt || r.tagline || '';
  const setSel = (id, val) => { const el = document.getElementById(id); if (el && val) el.value = val; };
  if (r.videoModelId) csPickModel(r.videoModelId);
  setSel('csBodySel', r.defaultCameraBody);
  setSel('csLensSel', r.defaultLens);
  setSel('csFocalSel', r.defaultFocalMm);
  setSel('csGradeSel', r.defaultGrade);
  setSel('csCamMoveSel', r.defaultMoveId);
  csRenderRigSummary();
  showToast('Applied recipe: ' + r.name);
}
function csCollectParams() {
  const params = {};
  document.querySelectorAll('[data-cs-param]').forEach(el => { params[el.getAttribute('data-cs-param')] = el.value; });
  return {
    modelId: document.getElementById('csModelSel')?.value,
    prompt: document.getElementById('csPromptInput')?.value || '',
    cameraMoveId: document.getElementById('csCamMoveSel')?.value,
    cameraBodyId: document.getElementById('csBodySel')?.value,
    lensId: document.getElementById('csLensSel')?.value,
    focalMm: document.getElementById('csFocalSel')?.value,
    colorGradeId: document.getElementById('csGradeSel')?.value,
    params,
  };
}
async function csCompilePayload() {
  const body = Object.assign({ action: 'compile_payload' }, csCollectParams());
  const d = await fetch('/api/cinema-studio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const pre = document.getElementById('csPayloadOut');
  pre.style.display = 'block';
  pre.textContent = JSON.stringify(d, null, 2);
}
async function csGenerate() {
  const body = Object.assign({ action: 'generate' }, csCollectParams());
  if (!body.prompt.trim()) return showToast('Enter a scene prompt first.', true);
  const d = await fetch('/api/cinema-studio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  if (d.ok) {
    showToast('Dispatched Cinema Studio job ' + d.render?.id + ' to Cloud Fleet!');
    loadAll();
  } else {
    showToast(d.error || 'Dispatch failed', true);
  }
}
async function mvAnalyzePlan() {
  const d = await fetch('/api/music-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('mvTitle')?.value,
      styleId: document.getElementById('mvStyleSel')?.value,
      bpm: Number(document.getElementById('mvBpm')?.value || 112),
      durationSec: Number(document.getElementById('mvDur')?.value || 32),
    }),
  }).then(r => r.json());
  const out = document.getElementById('mvPlanOutput');
  out.innerHTML = '<div class="sub-box"><strong>' + esc(d.title) + ' — ' + d.bpm + ' BPM · ' + d.beatCutCount + ' Beat-Synced Cuts</strong>' +
    '<div class="meta" style="margin:6px 0"><strong>Suno v5 Prompt:</strong> ' + esc(d.sunoPrompt) + '</div>' +
    '<div class="meta" style="margin-bottom:8px"><strong>Google Lyria 3.5:</strong> ' + esc(d.lyriaPrompt) + '</div>' +
    '<div class="grid2">' + (d.shots || []).slice(0, 8).map(s => '<div class="sub-box" style="padding:8px 10px;font-size:11.5px"><b>Shot ' + s.shotNumber + ' (' + s.startSec + 's)</b> · <code>' + esc(s.cameraMoveId) + '</code><div class="meta">' + esc(s.prompt) + '</div></div>').join('') + '</div></div>';
}
async function csReverseEngineer(saveRecipe) {
  const d = await fetch('/api/reverse-engineer-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      videoUrl: document.getElementById('revUrl')?.value,
      title: document.getElementById('revTitle')?.value,
      description: document.getElementById('revDesc')?.value,
      saveRecipe,
    }),
  }).then(r => r.json());
  const out = document.getElementById('revOutput');
  if (!d.ok) { out.innerHTML = '<div style="color:var(--err)">' + esc(d.error) + '</div>'; return; }
  const a = d.analysis;
  out.innerHTML = '<div class="sub-box"><strong>' + esc(a.title) + '</strong><div class="meta" style="margin:4px 0">Rig: ' + esc(a.cameraRig) + '</div><div class="meta" style="margin:4px 0"><strong>Cloned Prompt:</strong> ' + esc(a.positivePrompt) + '</div><div style="margin-top:8px;display:grid;gap:6px">' + (a.beats || []).map(b => '<div style="font-size:12px"><b>Beat ' + b.beat + ' (' + esc(b.timeRange) + ' · ' + esc(b.move) + '):</b> <span class="meta">' + esc(b.description) + '</span></div>').join('') + '</div></div>';
  if (saveRecipe) showToast('Saved reverse-engineered workflow recipe!');
}

// ===== 3. LORA MANAGER & DEEPSEEK PROMPT ENHANCER =====
function lmCheckNsfwSelect() {
  const val = document.getElementById('lmNsfw')?.value || 'sfw';
  if (val !== 'sfw' && !CLOUD_AGE_18) openCloudAgeModal();
}
async function lmLoadAll() {
  LM_DATA = await fetch('/api/lora-manager', { cache: 'no-store' }).then(r => r.json());
  const box = document.getElementById('lmActiveStack');
  const st = LM_DATA.activeStack || [];
  if (box) {
    box.innerHTML = st.length
      ? st.map((l, idx) => '<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border)"><span><b>' + esc(l.name) + '</b> (w=' + l.weight + ')</span><button type="button" class="btn ghost sm" onclick="lmRemoveFromStack(' + idx + ')">Remove</button></div>').join('')
      : 'No active LoRAs stacked yet. Search above and click + Stack.';
  }
}
async function lmSearch() {
  const nsfwVal = document.getElementById('lmNsfw')?.value || 'sfw';
  if (nsfwVal !== 'sfw' && !CLOUD_AGE_18) openCloudAgeModal();
  const box = document.getElementById('lmSearchResults');
  box.innerHTML = '<div class="meta">Querying online hub...</div>';
  const d = await fetch('/api/lora-manager', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'search',
      source: document.getElementById('lmSource')?.value || 'civitai',
      query: document.getElementById('lmQuery')?.value || 'cinematic',
      modelType: document.getElementById('lmType')?.value || 'LORA',
      nsfwFilter: nsfwVal,
      ageVerified18Plus: CLOUD_AGE_18,
      limit: 8,
    }),
  }).then(r => r.json());
  if (!d.ok) { box.innerHTML = '<div style="color:var(--err)">' + esc(d.error) + '</div>'; return; }
  window.__lmLastItems = d.items || [];
  box.innerHTML = (d.items || []).map((it, idx) =>
    '<div class="sub-box" style="display:flex;gap:12px;align-items:flex-start">' +
      (it.previewUrl ? '<img src="' + esc(it.previewUrl) + '" alt="' + esc(it.name) + '" style="width:76px;height:76px;object-fit:cover;border-radius:8px;flex-shrink:0" />' : '') +
      '<div style="flex:1;min-width:0"><div class="row" style="justify-content:space-between"><strong style="font-size:13px">' + esc(it.name) + '</strong><span class="tag ' + (it.nsfw ? 'run' : 'ok') + '">' + esc(it.ratingLabel || 'PG') + '</span></div>' +
      '<div class="meta" style="font-size:11px;margin:3px 0">' + esc(it.baseModel) + ' · ' + esc(it.modelType) + ' · ' + Number(it.downloads || 0).toLocaleString() + ' DL</div>' +
      ((it.trainedWords || []).length ? '<div class="meta" style="font-size:10.5px">Triggers: <code>' + esc(it.trainedWords.slice(0, 3).join(', ')) + '</code></div>' : '') +
      '<div class="row" style="margin-top:7px"><button type="button" class="btn accent sm" onclick="lmAddToStack(' + idx + ')">+ Add to Stack</button><button type="button" class="btn ghost sm" onclick="lmQueueDownload(' + idx + ')">Send to GPU Fleet</button></div></div></div>'
  ).join('') || '<div class="meta">No results returned for that query/filter.</div>';
}
async function lmAddToStack(idx) {
  const it = (window.__lmLastItems || [])[idx];
  if (!it) return;
  const cur = (LM_DATA?.activeStack || []).slice();
  cur.push({ id: it.id, name: it.name, filename: it.fileName, baseModel: it.baseModel, weight: 0.85, triggerWords: it.trainedWords || [], nsfw: Boolean(it.nsfw), remoteUrl: it.downloadUrl });
  await fetch('/api/lora-manager', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set_stack', loras: cur, ageVerified18Plus: CLOUD_AGE_18 }) });
  showToast('Added "' + it.name + '" to Active Project LoRA Stack!');
  lmLoadAll();
}
async function lmRemoveFromStack(idx) {
  const cur = (LM_DATA?.activeStack || []).filter((_, i) => i !== idx);
  await fetch('/api/lora-manager', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set_stack', loras: cur, ageVerified18Plus: CLOUD_AGE_18 }) });
  lmLoadAll();
}
async function lmQueueDownload(idx) {
  const it = (window.__lmLastItems || [])[idx];
  if (!it) return;
  const r = await fetch('/api/lora-manager', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'dispatch_download', name: it.name, downloadUrl: it.downloadUrl, fileName: it.fileName, baseModel: it.baseModel, triggerWords: it.trainedWords || [], nsfw: Boolean(it.nsfw), ageVerified18Plus: CLOUD_AGE_18 }),
  });
  const d = await r.json();
  if (!r.ok || !d.ok) { showToast(d.error || 'Download dispatch failed', true); if (r.status === 403) openCloudAgeModal(); return; }
  showToast('Queued "' + it.fileName + '" download on connected GPU Companions!');
}
async function dsSaveKey() {
  const k = (document.getElementById('dsKeyInput')?.value || '').trim();
  const prov = document.getElementById('dsKeyProvSel')?.value || 'deepseek';
  if (!k) return showToast('Enter an API key first.', true);
  const body = prov === 'codex'
    ? { action: 'save_key', provider: 'codex', codexApiKey: k }
    : { action: 'save_key', provider: 'deepseek', deepseekApiKey: k };
  await fetch('/api/prompt-enhancer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  showToast((prov === 'codex' ? 'Codex / OpenAI' : 'DeepSeek') + ' API key saved in Cloud D1!');
}
async function dsCraftPrompt() {
  const mode = document.getElementById('dsModeSel')?.value || 'sfw';
  const backend = document.getElementById('dsEngineSel')?.value || 'codex';
  if (mode === 'nsfw' && !CLOUD_AGE_18) { openCloudAgeModal(); return; }
  const r = await fetch('/api/prompt-enhancer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idea: document.getElementById('dsIdeaInput')?.value || 'Nargothrond sunset vista',
      mode,
      backend,
      targetArchitecture: 'FLUX.1-dev / LTX-2.3',
      triggerWords: (LM_DATA?.activeStack || []).flatMap(l => l.triggerWords || []),
      ageVerified18Plus: CLOUD_AGE_18,
    }),
  });
  const d = await r.json();
  const out = document.getElementById('dsCraftOut');
  if (!r.ok || !d.ok) { out.innerHTML = '<span style="color:var(--err)">' + esc(d.error) + '</span>'; return; }
  out.innerHTML = '<div style="margin-top:6px"><b>[' + esc(d.backendUsed) + '] Positive:</b> ' + esc(d.positivePrompt) + '<div style="margin-top:4px"><b>Negative:</b> ' + esc(d.negativePrompt) + '</div></div>';
}

// ===== 4. MANUSCRIPT & TIMELINE =====
function msLoadSampleChapter() {
  const t = document.getElementById('msTitle');
  const a = document.getElementById('msAuthor');
  const tx = document.getElementById('msText');
  if (t && !t.value.trim()) t.value = 'Children of Hurin — Bridge of Nargothrond';
  if (a && !a.value.trim()) a.value = 'J.R.R. Tolkien / Chronicles of Arda';
  if (tx) tx.value = '# Chapter 1: The Broken Bridge\\nSmoke rolled black from the shattered doors of Felagund as Turin Haldan stood alone upon the narrow arch over Narog.\\n\\n# Chapter 2: Eyes of the Dragon\\nOut of the furnace-reek came Glaurung, Father of Dragons, fixing Turin with golden serpent gaze while waters boiled below.';
  showToast('Loaded sample chapter ready to analyze into Cloud D1!');
}
async function msIngestBook() {
  const d = await fetch('/api/projects/ingest-book', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('msTitle')?.value,
      author: document.getElementById('msAuthor')?.value,
      text: document.getElementById('msText')?.value,
    }),
  }).then(r => r.json());
  const out = document.getElementById('msResult');
  if (!d.ok) { out.innerHTML = '<span style="color:var(--err)">' + esc(d.error) + '</span>'; return; }
  out.innerHTML = '<span class="tag ok">CREATED IN CLOUD D1</span> Project <b>' + esc(d.title) + '</b> (' + d.episodesCreated + ' chapter episodes synced).';
  loadAll();
}
async function loadCloudTimeline() {
  const d = await fetch('/api/dashboard', { cache: 'no-store' }).then(r => r.json()).catch(() => ({}));
  const vids = (d.media || []).filter(m => m.kind === 'video').slice(0, 12);
  const box = document.getElementById('tlTracksBox');
  if (!box) return;
  box.innerHTML = '<strong>Video Track V1 (' + vids.length + ' R2 Clips Ready for Assembly)</strong>' +
    '<div style="display:flex;gap:8px;overflow-x:auto;padding:10px 0">' +
      (vids.map((m, i) => '<button type="button" class="sub-box" style="min-width:190px;text-align:left;cursor:pointer" onclick="tlPreviewClip(\\'' + esc(m.r2_key) + '\\',\\'' + esc(m.title) + '\\')"><div class="tag gold">CLIP ' + (i + 1) + '</div><div style="font-size:12px;font-weight:600;margin-top:5px">' + esc(m.title) + '</div></button>').join('') || '<span class="meta">No R2 video clips synced yet.</span>') +
    '</div>';
}
function tlPreviewClip(key, title) {
  const box = document.getElementById('tlPreviewBox');
  box.style.display = 'block';
  const cleanKey = String(key || '').replace(/^\\/+/, '');
  box.innerHTML = '<strong>' + esc(title) + '</strong><video controls autoplay playsinline src="/api/r2/object/' + encodeURI(cleanKey) + '" style="width:100%;max-height:360px;margin-top:8px;border-radius:10px;background:#000"></video>';
}
async function tlDispatchExport() {
  const d = await fetch('/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'media_mux_audio', arguments: { videoRelPath: 'active_timeline', audioRelPath: 'active_audio', outputName: 'cloud_timeline_master.mp4' } } }),
  }).then(r => r.json());
  showToast('Master FFmpeg assembly job queued on GPU fleet!');
}

// ===== 5. INTEGRATED A/B SHOWDOWN TAB =====
let SD_EMB_MODE = '2up';
let SD_EMB_SPEED = 1;
let SD_EMB_WIPE = 50;

function sdEmbResolveUrl(raw) {
  const u = String(raw || '').trim();
  if (!u) return '';
  if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/')) return u;
  return '/api/r2/object/' + encodeURI(u.replace(/^\\/+/, ''));
}
async function loadCloudEmbeddedShowdown() {
  const d = await fetch('/api/showdowns', { cache: 'no-store' }).then(r => r.json());
  SD_EMB_RUNS = d.runs || [];
  const sel = document.getElementById('sdEmbRunSel');
  if (sel) {
    sel.innerHTML = SD_EMB_RUNS.map(r => '<option value="' + esc(r.id) + '">' + esc(r.title) + '</option>').join('') || '<option>No showdown runs yet</option>';
  }
  if (SD_EMB_RUNS.length) sdEmbSelectRun(SD_EMB_RUNS[0].id);
}
function sdEmbListVariants(run) {
  if (!run) return [];
  if (Array.isArray(run.engines?.variants) && run.engines.variants.length) return run.engines.variants;
  if (Array.isArray(run.keyframes?.variants) && run.keyframes.variants.length) return run.keyframes.variants;
  return Object.entries(run.engines || {}).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v)).map(([k, v]) => ({ id: k, label: v.label || k, model: v.model || k, url: v.outputUrl || '' }));
}
function sdEmbSetMode(mode) {
  SD_EMB_MODE = mode || '2up';
  if (SD_EMB_CUR) sdEmbSelectRun(SD_EMB_CUR.id);
}
function sdEmbSetSpeed(spd) {
  SD_EMB_SPEED = Number(spd || 1);
  document.querySelectorAll('#sdEmbCompareDeck video').forEach(v => { v.playbackRate = SD_EMB_SPEED; });
  document.querySelectorAll('[data-sdemspeed]').forEach(b => {
    const on = Number(b.getAttribute('data-sdemspeed')) === SD_EMB_SPEED;
    b.className = 'btn sm ' + (on ? 'accent' : 'ghost');
  });
}
function sdEmbUpdateWipe(pct) {
  SD_EMB_WIPE = Math.max(2, Math.min(98, Number(pct || 50)));
  const b = document.getElementById('sdEmbWipeB');
  const d = document.getElementById('sdEmbWipeDiv');
  if (b) b.style.clipPath = 'inset(0 0 0 ' + SD_EMB_WIPE + '%)';
  if (d) d.style.left = SD_EMB_WIPE + '%';
}
function sdEmbScrub(sec) {
  const t = Number(sec || 0);
  document.querySelectorAll('#sdEmbCompareDeck video').forEach(v => { if (isFinite(v.duration)) v.currentTime = Math.min(v.duration, t); });
}
function sdEmbSelectRun(id) {
  SD_EMB_CUR = SD_EMB_RUNS.find(r => r.id === id) || SD_EMB_RUNS[0];
  const vars = sdEmbListVariants(SD_EMB_CUR);
  const deck = document.getElementById('sdEmbCompareDeck');
  if (!deck) return;
  if (!vars.length) { deck.innerHTML = '<div class="meta">No variants in this Showdown run yet.</div>'; return; }
  const opts = vars.map((v, i) => '<option value="' + i + '">' + esc(v.label) + '</option>').join('');
  const topBar = '<div class="row" style="justify-content:space-between;margin-bottom:12px">' +
    '<div class="mod-tabs" style="margin-bottom:0">' +
      '<button type="button" class="mod-pill ' + (SD_EMB_MODE === '2up' ? 'active' : '') + '" onclick="sdEmbSetMode(\\'2up\\')">2-Up A/B</button>' +
      '<button type="button" class="mod-pill ' + (SD_EMB_MODE === 'wipe' ? 'active' : '') + '" onclick="sdEmbSetMode(\\'wipe\\')">Split Wipe</button>' +
      '<button type="button" class="mod-pill ' + (SD_EMB_MODE === 'grid' ? 'active' : '') + '" onclick="sdEmbSetMode(\\'grid\\')">All Variants Grid</button>' +
    '</div>' +
    '<div class="row">' +
      '<button type="button" class="btn accent sm" onclick="sdEmbPlayBoth()">▶ Play Synced</button>' +
      '<button type="button" class="btn ghost sm" onclick="sdEmbPauseBoth()">⏸ Pause</button>' +
      '<button type="button" class="btn ' + (SD_EMB_SPEED === 0.5 ? 'accent' : 'ghost') + ' sm" data-sdemspeed="0.5" onclick="sdEmbSetSpeed(0.5)">0.5×</button>' +
      '<button type="button" class="btn ' + (SD_EMB_SPEED === 1 ? 'accent' : 'ghost') + ' sm" data-sdemspeed="1" onclick="sdEmbSetSpeed(1)">1×</button>' +
      '<button type="button" class="btn ' + (SD_EMB_SPEED === 1.5 ? 'accent' : 'ghost') + ' sm" data-sdemspeed="1.5" onclick="sdEmbSetSpeed(1.5)">1.5×</button>' +
      '<button type="button" class="btn ghost sm" onclick="sdEmbAudio(\\'a\\')">Audio A</button>' +
      '<button type="button" class="btn ghost sm" onclick="sdEmbAudio(\\'b\\')">Audio B</button>' +
    '</div>' +
  '</div>';

  if (SD_EMB_MODE === 'grid') {
    deck.innerHTML = topBar + '<div class="grid2">' + vars.map(v => {
      const src = sdEmbResolveUrl(v.outputUrl || v.url || v.videoPath || '');
      return '<div class="sub-box"><strong style="display:block;margin-bottom:4px">' + esc(v.label) + '</strong><div class="meta" style="margin-bottom:8px"><code>' + esc(v.engine || v.model || v.id) + '</code></div>' +
        (src ? '<video controls playsinline preload="metadata" src="' + esc(src) + '" style="width:100%;aspect-ratio:16/9;background:#000;border-radius:9px"></video>' : '<div class="meta">Pending R2 upload</div>') +
      '</div>';
    }).join('') + '</div>';
    return;
  }

  if (SD_EMB_MODE === 'wipe') {
    deck.innerHTML = topBar +
      '<div class="grid2" style="margin-bottom:10px">' +
        '<div><label class="fld" for="sdEmbSelA">Left (A)</label><select id="sdEmbSelA" onchange="sdEmbSwapVideo(\\'a\\', this.value)">' + opts + '</select></div>' +
        '<div><label class="fld" for="sdEmbSelB">Right (B)</label><select id="sdEmbSelB" onchange="sdEmbSwapVideo(\\'b\\', this.value)">' + opts + '</select></div>' +
      '</div>' +
      '<div style="position:relative;width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000;border:1px solid var(--border)">' +
        '<video id="sdEmbVidA" playsinline preload="metadata" loop style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>' +
        '<video id="sdEmbVidB" playsinline preload="metadata" loop muted style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;clip-path:inset(0 0 0 ' + SD_EMB_WIPE + '%)"></video>' +
        '<div id="sdEmbWipeDiv" style="position:absolute;top:0;bottom:0;left:' + SD_EMB_WIPE + '%;width:2px;background:#FFF;box-shadow:0 0 10px rgba(0,0,0,0.8);pointer-events:none;z-index:3"></div>' +
      '</div>' +
      '<div class="row" style="margin-top:10px"><span class="meta">Split Curtain:</span><input type="range" aria-label="Embedded Split Wipe Slider" min="2" max="98" value="' + SD_EMB_WIPE + '" style="flex:1;accent-color:var(--accent)" oninput="sdEmbUpdateWipe(this.value)" /></div>';
    if (vars.length > 1) document.getElementById('sdEmbSelB').value = '1';
    sdEmbSwapVideo('a', 0);
    sdEmbSwapVideo('b', vars.length > 1 ? 1 : 0);
    return;
  }

  deck.innerHTML = topBar +
  '<div class="grid2">' +
    '<div class="sub-box"><label class="fld" for="sdEmbSelA">Variant A</label><select id="sdEmbSelA" onchange="sdEmbSwapVideo(\\'a\\', this.value)" style="margin-bottom:8px">' + opts + '</select><video id="sdEmbVidA" controls playsinline preload="metadata" style="width:100%;aspect-ratio:16/9;background:#000;border-radius:9px"></video></div>' +
    '<div class="sub-box"><label class="fld" for="sdEmbSelB">Variant B</label><select id="sdEmbSelB" onchange="sdEmbSwapVideo(\\'b\\', this.value)" style="margin-bottom:8px">' + opts + '</select><video id="sdEmbVidB" controls playsinline preload="metadata" muted style="width:100%;aspect-ratio:16/9;background:#000;border-radius:9px"></video></div>' +
  '</div>' +
  '<div class="row" style="margin-top:10px"><span class="meta">Sync Scrub:</span><input type="range" aria-label="Embedded Synced Scrub" min="0" max="60" step="0.5" value="0" style="flex:1;accent-color:var(--accent)" oninput="sdEmbScrub(this.value)" /></div>';
  if (vars.length > 1) document.getElementById('sdEmbSelB').value = '1';
  sdEmbSwapVideo('a', 0);
  sdEmbSwapVideo('b', vars.length > 1 ? 1 : 0);
}
function sdEmbSwapVideo(side, idx) {
  const vars = sdEmbListVariants(SD_EMB_CUR);
  const v = vars[Number(idx)];
  const el = document.getElementById(side === 'a' ? 'sdEmbVidA' : 'sdEmbVidB');
  if (!el || !v) return;
  const resolved = sdEmbResolveUrl(v.outputUrl || v.url || v.videoPath || '');
  if (resolved) {
    el.src = resolved;
    el.playbackRate = SD_EMB_SPEED;
  }
}
function sdEmbPlayBoth() {
  const vids = Array.from(document.querySelectorAll('#sdEmbCompareDeck video'));
  vids.forEach((v, i) => { v.playbackRate = SD_EMB_SPEED; v.currentTime = 0; v.muted = (i !== 0); v.play().catch(()=>{}); });
}
function sdEmbPauseBoth() {
  document.getElementById('sdEmbVidA')?.pause();
  document.getElementById('sdEmbVidB')?.pause();
}
function sdEmbAudio(which) {
  const a = document.getElementById('sdEmbVidA'), b = document.getElementById('sdEmbVidB');
  if (a) a.muted = which !== 'a';
  if (b) b.muted = which !== 'b';
}

// ===== 6. C++ 3D MOTION GUIDE & COMFYUI PRO =====
async function mgGenerateScript() {
  const st = document.getElementById('mgStatus');
  const idea = document.getElementById('mgIdea')?.value || 'Hero push-in shot across Nargothrond bridge';
  const slug = document.getElementById('mgSlug')?.value || 'scene';
  const backend = document.getElementById('mgLlmSel')?.value || 'codex';
  st.textContent = 'Generating C++17 blocking & camera keyframes via ' + backend + '...';
  try {
    const d = await fetch('/api/prompt-enhancer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea: slug + ': ' + idea, backend, task: 'cpp_scene', targetArchitecture: 'C++17 Motion Guide / LTX-2.3' }),
    }).then(r => r.json());
    if (d.ok && d.positivePrompt) {
      document.getElementById('mgCode').value = d.positivePrompt;
      st.textContent = 'Drafted C++17 Motion Guide via ' + d.backendUsed + '. Click Dispatch to render MP4 + Depth Pass to R2.';
      return;
    }
  } catch {}
  document.getElementById('mgCode').value = '// Generated MovieTime C++17 3D Motion Guide: ' + slug + '\\n// Goal: ' + idea + '\\nint fps = 24, totalFrames = 480;\\nCameraKey k0{0, {0.0f, 1.7f, 16.0f}, 28.0f};\\nCameraKey k1{480, {0.4f, 1.8f, 4.2f}, 35.0f};';
  st.textContent = 'Drafted C++17 Motion Guide blocking for "' + slug + '".';
}
async function mgDispatchRender() {
  const d = await fetch('/api/motion-guide/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      slug: document.getElementById('mgSlug')?.value || 'nargothrond-preview',
      cppCode: document.getElementById('mgCode')?.value || '',
      targetBackend: document.getElementById('mgBackend')?.value || 'any',
      includeWireframe: true,
    }),
  }).then(r => r.json());
  document.getElementById('mgStatus').textContent = d.ok ? ('Queued C++ render job ' + d.jobId + ': ' + d.note) : (d.error || 'Failed');
  if (d.ok) showToast('Dispatched C++ Motion Guide render to GPU fleet!');
}
async function loadCloudComfyUi() {
  const d = await fetch('/api/comfyui', { cache: 'no-store' }).then(r => r.json());
  CF_WORKFLOWS = d.workflows || [];
  const sel = document.getElementById('cfWfSel');
  if (sel) {
    sel.innerHTML = CF_WORKFLOWS.map(w => '<option value="' + esc(w.id) + '">' + esc(w.name) + '</option>').join('');
    if (CF_WORKFLOWS.length) cfSelectWf(CF_WORKFLOWS[0].id);
  }
}
function cfSelectWf(id) {
  const w = CF_WORKFLOWS.find(x => x.id === id) || CF_WORKFLOWS[0];
  if (!w) return;
  document.getElementById('cfCfg').value = w.params.cfg;
  document.getElementById('cfSteps').value = w.params.steps;
  document.getElementById('cfDenoise').value = w.params.denoise;
  document.getElementById('cfCtrl').value = w.params.controlNetWeight;
  document.getElementById('cfNodeCards').innerHTML = (w.nodes || []).map(n =>
    '<div class="sub-box"><span class="tag gold">NODE ' + esc(n.id) + '</span><div style="font-size:12.5px;font-weight:700;margin-top:6px">' + esc(n.title) + '</div><div class="meta" style="font-size:11px">' + esc(n.classType) + ' · ' + esc(n.role) + '</div></div>'
  ).join('');
}
async function cfSaveTweaks() {
  const id = document.getElementById('cfWfSel')?.value;
  await fetch('/api/comfyui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'save_tweaks', workflowId: id, params: { cfg: Number(document.getElementById('cfCfg').value), steps: Number(document.getElementById('cfSteps').value), denoise: Number(document.getElementById('cfDenoise').value), controlNetWeight: Number(document.getElementById('cfCtrl').value) } }),
  });
  showToast('Saved ComfyUI Pro tweaks to Cloud D1!');
}
async function cfEnhancePrompt() {
  const backend = document.getElementById('cfLlmSel')?.value || 'codex';
  const prEl = document.getElementById('cfPrompt');
  const idea = (prEl?.value || '').trim() || 'Dark fantasy stone archway under torchlight with volumetric smoke and ControlNet depth lock';
  const st = document.getElementById('cfStatus');
  if (st) st.textContent = 'Generating ComfyUI prompt via ' + backend + '...';
  try {
    const d = await fetch('/api/prompt-enhancer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea, backend, mode: 'sfw', targetArchitecture: 'ComfyUI FLUX.1-dev + Depth ControlNet' }),
    }).then(r => r.json());
    if (!d.ok) throw new Error(d.error || 'Prompt enhance failed');
    if (prEl && d.positivePrompt) prEl.value = d.positivePrompt;
    if (st) st.textContent = 'Prompt polished via ' + (d.backendUsed || backend) + '!';
    showToast('ComfyUI prompt ready!');
  } catch (e) {
    if (st) st.textContent = String(e.message || e);
  }
}
async function cfQueueRender() {
  const id = document.getElementById('cfWfSel')?.value;
  const d = await fetch('/api/comfyui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'queue_render', workflowId: id, prompt: document.getElementById('cfPrompt')?.value || '', params: { cfg: Number(document.getElementById('cfCfg').value), steps: Number(document.getElementById('cfSteps').value) } }),
  }).then(r => r.json());
  document.getElementById('cfStatus').textContent = d.ok ? ('Queued ComfyUI job ' + d.jobId + ' for RTX 3090 / Mac Companion!') : (d.error || 'Error');
  if (d.ok) showToast('ComfyUI Pro job queued on Cloud Fleet!');
}

// ===== 7. GUIDED WORKFLOW WIZARD MODAL (4-STEP STEPPER) =====
let WIZ_CUR_STEP = 1;
function wizSetStep(step) {
  WIZ_CUR_STEP = Number(step) || 1;
  [1, 2, 3, 4].forEach(n => {
    const pane = document.getElementById('wizPane' + n);
    const btn = document.getElementById('wizStepBtn' + n);
    if (pane) pane.style.display = n === WIZ_CUR_STEP ? 'block' : 'none';
    if (btn) btn.classList.toggle('active', n === WIZ_CUR_STEP);
  });
  if (WIZ_CUR_STEP === 4) {
    const rev = document.getElementById('wizReviewBox');
    const activeP = WIZ_PRESETS.find(p => p.id === WIZ_ACTIVE_ID) || WIZ_PRESETS[0];
    const title = document.getElementById('wizTitle')?.value || 'Untitled Scene';
    const dur = document.getElementById('wizDur')?.value || '20';
    const aspect = document.getElementById('wizAspect')?.value || '2.39:1';
    const eng = document.getElementById('wizEngine')?.value || 'local-mlx-ltx23';
    const brief = document.getElementById('wizBrief')?.value || '(Auto-generated from preset)';
    if (rev) {
      rev.innerHTML = '<div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>' + esc(title) + '</strong><span class="tag gold">' + esc(aspect) + ' · ' + esc(dur) + 's</span></div>' +
        '<div class="meta" style="margin-bottom:6px"><strong>Preset:</strong> ' + esc(activeP?.name || WIZ_ACTIVE_ID || 'Default') + ' · <strong>Engine:</strong> <code>' + esc(eng) + '</code></div>' +
        '<div class="meta"><strong>Brief:</strong> ' + esc(brief) + '</div>';
    }
  }
}
let WIZ_PLACES = [];
let WIZ_PRESET_VIS = {};
let WIZ_PLACE_ID = 'nargothrond';
async function openCloudWizard(preferredPlaceId) {
  if (preferredPlaceId) WIZ_PLACE_ID = preferredPlaceId;
  document.getElementById('cloudWizardModal').style.display = 'flex';
  wizSetStep(preferredPlaceId ? 2 : 1);
  const d = await fetch('/api/workflow-presets', { cache: 'no-store' }).then(r => r.json());
  WIZ_PRESETS = d.presets || [];
  WIZ_ACTIVE_ID = d.activePresetId || (WIZ_PRESETS[0]?.id || '');
  WIZ_PLACES = d.places || [];
  WIZ_PRESET_VIS = d.presetVisuals || {};
  renderWizPresets();
  renderWizPlaces();
}
function openCloudWizardWithPlace(placeId) {
  openCloudWizard(placeId);
}
function closeCloudWizard() {
  document.getElementById('cloudWizardModal').style.display = 'none';
}
function renderWizPresets() {
  const grid = document.getElementById('wizPresetGrid');
  if (!grid) return;
  grid.innerHTML = WIZ_PRESETS.map(p => {
    const vis = WIZ_PRESET_VIS[p.id] || {};
    const rk = p.previewR2Key || vis.r2Key || '';
    const vk = p.previewVideoR2Key || vis.videoR2Key || '';
    const mc = p.motionClass || vis.motionClass || 'mt-anim-push';
    const imgHtml = rk
      ? '<div class="mt-visual-frame ' + esc(mc) + '" style="height:86px;border-radius:0;border-bottom:1px solid var(--border)" onmouseenter="var v=this.querySelector(\\'video\\');if(v)v.play().catch(function(){})" onmouseleave="var v=this.querySelector(\\'video\\');if(v){v.pause();v.style.opacity=\\'0\\'}"><img src="/api/r2/object/' + encodeURI(rk) + '" alt="' + esc(p.name) + '" loading="lazy" />' +
        (vk ? '<video src="/api/r2/object/' + encodeURI(vk) + '" poster="/api/r2/object/' + encodeURI(rk) + '" muted loop playsinline preload="none" style="position:absolute;inset:0;opacity:0;transition:opacity 0.25s" onplay="this.style.opacity=\\'1\\'"></video>' : '') +
        '<div class="mt-visual-vignette"></div><span class="mt-hud-pill" style="position:absolute;top:6px;left:6px">' + esc(vis.hudLabel || p.productionFormat || 'WORKFLOW') + '</span></div>'
      : '';
    return '<button type="button" onclick="wizPickPreset(\\'' + esc(p.id) + '\\')" class="sub-box" style="overflow:hidden;padding:0;text-align:left;cursor:pointer;border-width:1.5px;border-color:' + (WIZ_ACTIVE_ID === p.id ? 'var(--accent)' : 'var(--border)') + '">' + imgHtml + '<div style="padding:10px 12px"><div class="row" style="justify-content:space-between"><strong>' + esc(p.name) + '</strong><span class="tag ' + (WIZ_ACTIVE_ID === p.id ? 'ok' : 'wait') + '">' + p.defaultDurationSec + 's</span></div><div class="meta" style="margin-top:4px;font-size:12px">' + esc(p.tagline) + '</div></div></button>';
  }).join('');
}
function renderWizPlaces() {
  const strip = document.getElementById('wizPlacesStrip');
  if (!strip) return;
  strip.innerHTML = (WIZ_PLACES || []).slice(0, 6).map(pl =>
    '<button type="button" class="place-chip ' + (pl.id === WIZ_PLACE_ID ? 'active' : '') + '" onclick="wizPickPlace(\\'' + esc(pl.id) + '\\')">' +
      '<div class="mt-visual-frame ' + esc(pl.motionClass || 'mt-anim-push') + '" style="height:50px;border-radius:0"><img src="/api/r2/object/' + encodeURI(pl.r2Key) + '" alt="' + esc(pl.name) + '" loading="lazy" /><div class="mt-visual-vignette"></div></div>' +
      '<div style="padding:4px 6px;background:var(--panel-soft);font-size:10px;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(pl.name.split('—')[0].trim()) + '</div>' +
    '</button>'
  ).join('');
}
function wizPickPlace(pid) {
  WIZ_PLACE_ID = pid;
  renderWizPlaces();
  const pl = (WIZ_PLACES || []).find(x => x.id === pid);
  if (!pl) return;
  const t = document.getElementById('wizTitle');
  const b = document.getElementById('wizBrief');
  if (t && (t.value === 'Bridge of Nargothrond — Hero Cut' || !t.value.trim())) {
    t.value = pl.name.split('—')[0].trim() + ' — Hero Scene';
  }
  if (b && !b.value.trim()) {
    b.value = pl.atmospherePrompt;
  }
}
async function wizGeneratePrompt(taskMode) {
  const backend = document.getElementById('wizLlmSel')?.value || 'codex';
  const pl = (WIZ_PLACES || []).find(x => x.id === WIZ_PLACE_ID);
  const stEl = document.getElementById('wizLlmStatus');
  const tEl = document.getElementById('wizTitle');
  const bEl = document.getElementById('wizBrief');
  const idea = (bEl?.value || '').trim() || (tEl?.value || '').trim() || (pl ? pl.atmospherePrompt : 'Hero confrontation across Nargothrond bridge');
  if (stEl) stEl.textContent = 'Generating via ' + backend + '...';
  try {
    const d = await fetch('/api/prompt-enhancer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idea,
        mode: 'sfw',
        backend,
        task: taskMode || 'wizard_brief',
        targetArchitecture: document.getElementById('wizEngine')?.value || 'LTX-2.3 / FLUX.1-dev',
        placeContext: pl ? { name: pl.name, atmosphere: pl.atmospherePrompt } : undefined,
      }),
    }).then(r => r.json());
    if (!d.ok) throw new Error(d.error || 'Wizard generation failed');
    if (d.sceneTitle && tEl && taskMode === 'wizard_brief') tEl.value = d.sceneTitle;
    const combined = d.dialogueBeat ? (d.positivePrompt + '\\n\\nDialogue Beat: ' + d.dialogueBeat) : d.positivePrompt;
    if (bEl && combined) bEl.value = combined;
    if (stEl) stEl.textContent = 'Crafted with ' + d.backendUsed + (d.keyHint ? ' (Built-In Architect)' : '');
    showToast('Wizard prompt generated with ' + d.backendUsed + '!');
  } catch (e) {
    if (stEl) stEl.textContent = String(e.message || e);
    showToast(String(e.message || e), true);
  }
}
async function wizPickPreset(id) {
  WIZ_ACTIVE_ID = id;
  renderWizPresets();
  const p = WIZ_PRESETS.find(x => x.id === id);
  const durEl = document.getElementById('wizDur');
  if (p && durEl) durEl.value = String(p.defaultDurationSec || 20);
  await fetch('/api/workflow-presets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'activate', presetId: id }) });
}
async function wizSaveCustomPreset() {
  const name = (document.getElementById('wizSaveName')?.value || '').trim();
  if (!name) return showToast('Enter a preset name.', true);
  await fetch('/api/workflow-presets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'save', preset: { name, tagline: document.getElementById('wizBrief')?.value || 'Custom Cloud Workflow', defaultDurationSec: Number(document.getElementById('wizDur')?.value || 20), useCppMotionGuide: true, useComfyUiPro: true } }),
  });
  showToast('Saved custom preset "' + name + '"!');
  openCloudWizard();
}
async function wizLaunchPipeline() {
  const brief = (document.getElementById('wizBrief')?.value || '').trim() || (document.getElementById('wizTitle')?.value || 'Cinema Pipeline');
  const modelId = document.getElementById('wizEngine')?.value || 'local-mlx-ltx23';
  const d = await fetch('/api/cinema-studio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'generate', modelId, prompt: brief, durationSec: Number(document.getElementById('wizDur')?.value || 20) }),
  }).then(r => r.json());
  document.getElementById('wizStatus').textContent = d.ok ? ('Pipeline launched! Queued job ' + d.render?.id) : (d.error || 'Failed');
  if (d.ok) showToast('Wizard pipeline queued on Cloud Fleet!');
}

// ===== 8. VIRAL TRENDS & 1-CLICK STYLE STUDIO =====
let TR_DATA = null;
let TR_CAT = 'all';
let TR_MOD = 'all';
let TR_SEL_ID = '';
let TR_MODE = 'video';

async function loadCloudTrends(force) {
  if (!TR_DATA || force) {
    TR_DATA = await fetch('/api/trends', { cache: 'no-store' }).then(r => r.json());
    const castSel = document.getElementById('trCastSel');
    if (castSel) {
      const cast = TR_DATA.castCharacters || [];
      castSel.innerHTML = '<option value="">Custom Subject (Use Trend Fields Below)</option>' +
        cast.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + (c.role ? ' (' + esc(c.role) + ')' : '') + '</option>').join('');
    }
    trRenderCategories();
    trRenderCards();
    trRenderHistory();
    const list = TR_DATA.trends || [];
    if (list.length && (!TR_SEL_ID || !list.some(t => t.id === TR_SEL_ID))) {
      trSelectTrend(list[0].id);
    }
  }
}

function trRenderCategories() {
  const box = document.getElementById('trCatPills');
  if (!box || !TR_DATA) return;
  const trends = TR_DATA.trends || [];
  box.innerHTML = (TR_DATA.categories || []).map(c => {
    const cnt = c.id === 'all' ? trends.length
      : c.id === 'peaking' ? trends.filter(t => t.lifecycle === 'peaking').length
      : c.id === 'custom' ? trends.filter(t => t.isCustom).length
      : trends.filter(t => t.category === c.id).length;
    return '<button type="button" class="mod-pill ' + (TR_CAT === c.id ? 'active' : '') + '" onclick="trSetCategory(\\'' + esc(c.id) + '\\')"><span>' + esc(c.label) + '</span><span class="cnt">' + cnt + '</span></button>';
  }).join('');
}

function trSetCategory(cat) {
  TR_CAT = cat;
  trRenderCategories();
  trRenderCards();
}

function trSetModFilter(mod) {
  TR_MOD = mod;
  const a = document.getElementById('trFilterAll');
  const i = document.getElementById('trFilterImg');
  const v = document.getElementById('trFilterVid');
  if (a) a.className = mod === 'all' ? 'active' : '';
  if (i) i.className = mod === 'image' ? 'active' : '';
  if (v) v.className = mod === 'video' ? 'active' : '';
  trRenderCards();
}

function trRenderCards() {
  const grid = document.getElementById('trCardsGrid');
  if (!grid || !TR_DATA) return;
  const q = (document.getElementById('trSearchInput')?.value || '').trim().toLowerCase();
  const list = (TR_DATA.trends || []).filter(t => {
    if (TR_CAT === 'peaking' && t.lifecycle !== 'peaking') return false;
    else if (TR_CAT === 'custom' && !t.isCustom) return false;
    else if (TR_CAT !== 'all' && TR_CAT !== 'peaking' && TR_CAT !== 'custom' && t.category !== TR_CAT) return false;
    if (TR_MOD === 'image' && t.modality === 'video') return false;
    if (TR_MOD === 'video' && t.modality === 'image') return false;
    if (q && !(t.id + ' ' + t.name + ' ' + t.tagline + ' ' + t.badge + ' ' + (t.hashtags || []).join(' ')).toLowerCase().includes(q)) return false;
    return true;
  });
  if (!list.length) {
    grid.innerHTML = '<div class="sub-box meta" style="grid-column:1/-1">No matching viral trends. Try another filter or clone a custom trend above.</div>';
    return;
  }
  grid.innerHTML = list.map(t => {
    const isAct = t.id === TR_SEL_ID;
    const modLbl = t.modality === 'image' ? 'Image' : t.modality === 'video' ? 'Video VFX' : 'Image + Video';
    const imgUrl = t.previewR2Key ? ('/api/r2/object/' + encodeURI(t.previewR2Key)) : '';
    const vidUrl = t.previewVideoR2Key ? ('/api/r2/object/' + encodeURI(t.previewVideoR2Key)) : '';
    const visHtml = imgUrl
      ? '<div class="mt-visual-frame ' + esc(t.motionClass || 'mt-anim-push') + '" style="width:100%;height:108px;margin-bottom:6px;border-bottom:2px solid ' + esc(t.accentHex || 'var(--accent)') + '" onmouseenter="var v=this.querySelector(\\'video\\');if(v)v.play().catch(function(){})" onmouseleave="var v=this.querySelector(\\'video\\');if(v){v.pause();v.style.opacity=\\'0\\'}">' +
          '<img src="' + imgUrl + '" alt="' + esc(t.name) + '" loading="lazy" />' +
          (vidUrl ? '<video src="' + vidUrl + '" poster="' + imgUrl + '" muted loop playsinline preload="none" style="position:absolute;inset:0;opacity:0;transition:opacity 0.25s" onplay="this.style.opacity=\\'1\\'"></video>' : '') +
          '<div class="mt-visual-vignette"></div>' +
          '<div style="position:absolute;inset:7px 8px auto;display:flex;justify-content:space-between;gap:6px;z-index:2">' +
            '<span class="mt-hud-pill">' + esc(t.badge) + '</span>' +
            '<span class="mt-hud-pill">' + esc(t.defaultAspect) + '</span>' +
          '</div>' +
        '</div>'
      : '<div class="trend-accent" style="background:' + esc(t.accentHex || 'var(--accent)') + '"></div><div class="row" style="justify-content:space-between;width:100%"><span class="tag ' + (t.lifecycle === 'peaking' ? 'run' : 'gold') + '">' + esc(t.badge) + '</span><span class="pill" style="font-size:10px">' + esc(t.defaultAspect) + '</span></div>';
    return '<button type="button" class="trend-card ' + (isAct ? 'active' : '') + '" data-trend="' + esc(t.id) + '" onclick="trSelectTrend(\\'' + esc(t.id) + '\\')">' +
      visHtml +
      '<div class="trend-card-title">' + esc(t.name) + '</div>' +
      '<div class="meta" style="font-size:12px">' + esc(t.tagline) + '</div>' +
      '<div class="row" style="justify-content:space-between;width:100%;margin-top:auto;padding-top:4px"><span class="meta" style="font-size:11px">' + modLbl + '</span><span class="meta" style="font-size:11px">' + esc((t.platforms || []).slice(0, 3).join(' · ')) + '</span></div>' +
    '</button>';
  }).join('');
}

function trGetSelected() {
  return (TR_DATA?.trends || []).find(t => t.id === TR_SEL_ID) || (TR_DATA?.trends || [])[0] || null;
}

function trSelectTrend(id) {
  TR_SEL_ID = id;
  trRenderCards();
  const t = trGetSelected();
  if (!t) return;
  const vb = document.getElementById('trSelVisualBanner');
  const vImg = document.getElementById('trSelPreviewImg');
  const vHud = document.getElementById('trSelVisualHud');
  const aHud = document.getElementById('trSelAspectHud');
  if (vb) vb.className = 'mt-visual-frame ' + (t.motionClass || 'mt-anim-push');
  if (vImg && t.previewR2Key) vImg.src = '/api/r2/object/' + encodeURI(t.previewR2Key);
  if (vHud) vHud.textContent = t.badge || 'LIVE STYLE';
  if (aHud) aHud.textContent = t.defaultAspect || '9:16';
  document.getElementById('trSelBadge').textContent = t.badge || t.category;
  document.getElementById('trSelPlatforms').textContent = (t.platforms || []).join(' · ');
  document.getElementById('trSelTitle').textContent = t.name;
  document.getElementById('trHookRuleBox').innerHTML = '<strong>2-Second Hook Rule:</strong> ' + esc(t.hookRule2Sec || t.tagline);
  const asp = document.getElementById('trAspectSel');
  if (asp && t.defaultAspect) asp.value = t.defaultAspect;
  trSetMode(t.modality === 'image' ? 'image' : 'video');
  const slotsBox = document.getElementById('trSlotsBox');
  if (slotsBox) {
    slotsBox.innerHTML = (t.slots || []).map(s =>
      '<div><label class="fld" for="trSlot_' + esc(s.key) + '">' + esc(s.label) + '</label>' +
      '<input id="trSlot_' + esc(s.key) + '" data-tr-slot="' + esc(s.key) + '" value="' + esc(s.defaultValue || '') + '" placeholder="' + esc(s.placeholder || '') + '" oninput="trRefreshPreview()" /></div>'
    ).join('');
  }
  trRefreshPreview();
}
async function trEnhancePrompt() {
  const t = trGetSelected();
  const prEl = document.getElementById('trCompiledPrompt');
  const backend = document.getElementById('trLlmSel')?.value || 'codex';
  const idea = (prEl?.value || '').trim() || t?.tagline || '';
  if (!idea) return;
  try {
    const d = await fetch('/api/prompt-enhancer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idea,
        mode: 'sfw',
        backend,
        targetArchitecture: TR_MODE === 'image' ? (t?.recommendedImageModel || 'FLUX') : (t?.recommendedVideoModel || 'LTX-2.3'),
      }),
    }).then(r => r.json());
    if (!d.ok) throw new Error(d.error || 'Enhance failed');
    if (prEl && d.positivePrompt) prEl.value = d.positivePrompt;
    showToast('Trend prompt polished via ' + d.backendUsed + '!');
  } catch (e) {
    showToast(String(e.message || e), true);
  }
}

function trSetMode(mode) {
  TR_MODE = mode === 'image' ? 'image' : 'video';
  const bi = document.getElementById('trModeImg');
  const bv = document.getElementById('trModeVid');
  if (bi) bi.className = TR_MODE === 'image' ? 'btn accent sm' : 'btn ghost sm';
  if (bv) bv.className = TR_MODE === 'video' ? 'btn accent sm' : 'btn ghost sm';
  trRefreshPreview();
}

function trCollectSlotValues() {
  const vals = {};
  document.querySelectorAll('[data-tr-slot]').forEach(el => {
    vals[el.getAttribute('data-tr-slot')] = el.value;
  });
  return vals;
}

function trRefreshPreview() {
  const t = trGetSelected();
  if (!t) return;
  const slots = trCollectSlotValues();
  let prompt = (t.promptTemplate || '').replace(/\\{([a-zA-Z0-9_]+)\\}/g, (_, k) => (slots[k] || '').trim() || ((t.slots || []).find(s => s.key === k)?.defaultValue || ''));
  const castId = document.getElementById('trCastSel')?.value || '';
  const cast = (TR_DATA?.castCharacters || []).find(c => c.id === castId);
  if (cast) {
    prompt = 'Featuring recurring character likeness: ' + cast.name + (cast.promptDna ? ' (' + cast.promptDna + ')' : '') + '. ' + prompt;
  }
  if (TR_MODE === 'video' && t.motionPromptAddon) {
    prompt += ' Camera & Motion: ' + t.motionPromptAddon;
  }
  const prEl = document.getElementById('trCompiledPrompt');
  if (prEl) prEl.value = prompt;
  const hook = (t.hookOverlayTemplate || t.name).replace(/\\{([a-zA-Z0-9_]+)\\}/g, (_, k) => (slots[k] || '').trim() || ((t.slots || []).find(s => s.key === k)?.defaultValue || ''));
  const ht = document.getElementById('trHookText');
  const hh = document.getElementById('trHashText');
  if (ht) ht.textContent = hook;
  if (hh) hh.textContent = (t.hashtags || []).join(' ');
}

function trCopyHook() {
  const hook = document.getElementById('trHookText')?.textContent || '';
  const tags = document.getElementById('trHashText')?.textContent || '';
  navigator.clipboard.writeText((hook + '\\n\\n' + tags).trim());
  showToast('Copied 2-second hook & hashtags!');
}

async function trSendToCinemaStudio() {
  const t = trGetSelected();
  if (!t) return;
  const prompt = document.getElementById('trCompiledPrompt')?.value || '';
  jumpTab('cinema_studio');
  if (typeof loadCloudCinemaStudio === 'function') await loadCloudCinemaStudio();
  if (typeof csSetModality === 'function') csSetModality(TR_MODE);
  const pEl = document.getElementById('csPromptInput');
  if (pEl) pEl.value = prompt;
  const setSel = (id, val) => { const el = document.getElementById(id); if (el && val) el.value = val; };
  const recModel = TR_MODE === 'image' ? t.recommendedImageModel : t.recommendedVideoModel;
  if (recModel && typeof csPickModel === 'function') csPickModel(recModel);
  setSel('csBodySel', t.cameraBodyId);
  setSel('csLensSel', t.lensId);
  setSel('csFocalSel', t.focalMm);
  setSel('csGradeSel', t.colorGradeId);
  setSel('csCamMoveSel', t.cameraMoveId);
  if (typeof csRenderRigSummary === 'function') csRenderRigSummary();
  showToast('Loaded "' + t.name + '" into Cinema Studio!');
}

async function trGenerateNow() {
  const t = trGetSelected();
  if (!t) return;
  const btn = document.getElementById('trGenBtn');
  const st = document.getElementById('trActionStatus');
  if (btn) { btn.disabled = true; btn.textContent = 'Queueing Trend...'; }
  try {
    const castId = document.getElementById('trCastSel')?.value || '';
    const cast = (TR_DATA?.castCharacters || []).find(c => c.id === castId);
    const d = await fetch('/api/trends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'generate',
        trendId: t.id,
        slotValues: trCollectSlotValues(),
        outputMode: TR_MODE,
        aspectRatio: document.getElementById('trAspectSel')?.value || t.defaultAspect,
        renderTarget: document.getElementById('trTargetSel')?.value || 'mac_mlx',
        characterName: cast?.name || '',
        characterCue: cast?.promptDna || '',
        characterR2Key: cast?.r2Key || '',
        promptOverride: document.getElementById('trCompiledPrompt')?.value || '',
      }),
    }).then(r => r.json());
    if (!d.ok) throw new Error(d.error || 'Queue failed');
    if (st) st.innerHTML = 'Queued <strong>' + esc(d.job?.label || t.name) + '</strong> -> <code>' + esc(d.job?.modelId || '') + '</code>';
    showToast('Trend queued for generation!');
    await loadCloudTrends(true);
  } catch (e) {
    if (st) st.textContent = String(e.message || e);
    showToast(String(e.message || e), true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Generate Trend Now'; }
  }
}

function trToggleCloneBox() {
  const b = document.getElementById('trCloneBox');
  if (b) b.style.display = b.style.display === 'none' ? 'block' : 'none';
}

async function trCloneTrend() {
  const desc = (document.getElementById('trCloneDesc')?.value || '').trim();
  if (!desc) return showToast('Describe the visual trend first.', true);
  const d = await fetch('/api/trends', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'clone_trend',
      referenceUrl: document.getElementById('trCloneUrl')?.value || '',
      title: document.getElementById('trCloneTitle')?.value || 'Custom Cloned Viral Trend',
      modality: document.getElementById('trCloneMod')?.value || 'combo',
      description: desc,
    }),
  }).then(r => r.json());
  if (!d.ok) return showToast(d.error || 'Clone failed', true);
  trToggleCloneBox();
  showToast('Saved custom 1-click trend "' + (d.trend?.name || '') + '"!');
  TR_SEL_ID = d.trend?.id || '';
  await loadCloudTrends(true);
}

function trRenderHistory() {
  const box = document.getElementById('trHistoryList');
  if (!box || !TR_DATA) return;
  const hist = TR_DATA.recentGenerations || [];
  if (!hist.length) {
    box.innerHTML = '<div class="meta">No trend renders queued yet — pick a format above and hit Generate Trend Now.</div>';
    return;
  }
  box.innerHTML = hist.slice(0, 12).map(h =>
    '<div class="sub-box"><div class="row" style="justify-content:space-between;margin-bottom:4px"><strong>' + esc(h.trendName) + '</strong><span class="tag gold">' + esc(h.outputMode) + ' · ' + esc(h.aspectRatio) + '</span></div>' +
    '<div class="meta" style="font-size:12px">Engine: <code>' + esc(h.modelId) + '</code> · ' + esc(h.targetBackend) + '</div>' +
    '<div class="meta" style="font-size:12px;margin-top:4px">' + esc(h.prompt || '') + '</div></div>'
  ).join('');
}
`;
