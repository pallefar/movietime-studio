# 3D Studio

Open **Open 3D Studio** on a project card, or choose **3D Studio** from Director & Storyboard. Storyboard and Production cards can open an individual shot. Timeline also links to the source shot when a clip has a shot ID. Finish opens on the shot’s takes. The library card also plays the most recent full-sequence video and links to the timeline.

## From shot list to edit

1. **Write a sequence** creates a new episode. Use one shot per line. A heading beginning with `#` starts a scene, and an optional duration such as `4.5s` sets the shot length. The default is four seconds. Enter up to 100 shots of 1–30 seconds each. Studio matches character names in the project library. A deterministic first pass uses scene headings, shot types and action words to choose a set, a hero prop, an action and a camera path.
2. **Stage** generates an actual 3D hierarchy with the C++ world builder. It has twelve procedural sets and up to six stylized, articulated performers per shot. The observatory includes a moving orrery. The grove has two illuminated trees. The citadel and voyage sets add a coastal stronghold and a sailing fleet. Choose the jewels prop to add three lights on stands. The characters are stand-ins. They do not reconstruct a face or costume from a portrait. The world is Y-up, in meters. Drag to orbit, scroll to zoom, and use the move, rotate and scale controls on models or their parent groups. The inspector uses local coordinates and radians. Drag the playhead to see the action and use Set start and Set end to record camera positions. Reset view returns to the recorded camera. Sharing a set copies its lighting, cast count, prop and object positions across the current scene while preserving each camera and action.
3. **Save** records a revision in PostgreSQL. Reopening pulls the latest version and lists the ten most recent saves per shot. A concurrent edit returns a conflict. Export a JSON plan before refreshing to preserve your changes. The editor keeps up to 50 undo steps in memory. An exported plan belongs to that episode and ordered shot list.
4. **Export** uses current edits. Choose a shot or the sequence. Blender file saves just the editable 3D project. Blender + MP4 produces a quick 12 fps Workbench pass. Cinema MP4 samples the same animation at 24 fps with the C++ ray tracer, metal reflections, depth of field, cast shadows and glow. The long edge is 960 pixels for Cinema and 800 for Workbench. The Blender file opens with Workbench shading. The final Cinema lighting is computed in the native renderer. Both movie exports are silent. Cinema accepts up to two minutes per pass, Workbench up to twenty minutes. Keep Studio running and check Finish for the result.
5. **Generate** opens a shot’s saved C++ motion guide when available. Choose **Camera still only** to work from a camera capture, storyboard or paused frame. Gemini, MiniMax H3 and Vivix W1 use the Studio video settings. Vivix also accepts motion and ordered portraits. Check the direction, provider and charges before confirming one take. Studio appends the result to the take history.
6. **Finish** can trim, grade, adjust brightness and change playback speed. Each revision has its own file. For a shot-level video, pause and choose **Revise from this frame** to return that frame to Generate for a new approval. **Send to timeline bin** places the selected version in Timeline’s media bin. Add it to the desired track and save the timeline to retain that edit. Existing production footage remains available.

## Prompt review

For episodes with saved review materials, select **Review prompts** in the project library or the sequence panel. The numbered strip lets you compare the direction with each clean 3D take and its optional visual reference. The timecode shows minutes, seconds and frames at 24 fps.

Edit the draft and select **Approve prompt** for any wording you accept. **Save review** records the changes and decisions in Studio. Changing the wording clears its approval. Neither action requests a video or contacts a generation provider. Unreviewed shots stay pending.

## Use an existing C++ sequence without Blender

In **Review prompts**, choose **Inspect in Generate** on a saved shot. You can also open **3D Studio → Generate** directly. Use the arrows above the player to step through the sequence. Each of the 28 trailer shots has its own silent MP4 and matching JPEG. No camera capture, Blender installation or re-export is needed. The player shows the clip even when no video provider is configured.

* Check the clip for camera moves, blocking and timing. The numbered images show the shot’s portraits in saved order, then its clean layout frame. Environment shots have just a layout frame. The narrated trailer and finished takes stay out of the motion picker.
* Expand **Full Vivix W1 prompt** to read the image and video instructions together with your direction. Studio checks the combined 2,000-character limit. If Vivix would generate extra footage, Studio shows the trim needed in **Finish**.
* Vivix W1 is currently the only Studio provider that accepts this combination. It supports four portraits plus the layout frame. Studio uses up to 14.5 seconds of motion. All trailer guides fit unchanged. W1 generates whole seconds with a five-second minimum and charges for references. Check the provider and credit cap in **MCP & Models**. Approving a prompt only saves a decision. Submitting one take requires separate consent.
* Studio matches the shot, current review, project and saved take with its numbered MP4/JPEG pair. It checks the clip length and rejects audio on a native guide. Missing or reordered cast entries block submission. Existing single-shot Blender previews remain available for Vivix with a camera frame.

## Optional direction and review

The Codex tab uses a dedicated local Codex CLI thread per episode on a trusted loopback server. Set `STUDIO_ASTRA=1` and sign in to a CLI with access to `gpt-6.3-astra` at medium reasoning effort. Unavailable accounts see a status. No fallback model is selected. Send shares the selected shot, direction, and a compact object list. Review the proposed patch before applying it, then save the scene.

The hosted Codex conversation has a separate manual handoff. **Save note for this workspace** writes the shot context to a git-ignored file in `.director-inbox`. Use **Copy request** and paste it into the hosted conversation in this workspace. The reply is a sibling file with the suffix `.reply.json`. Check for replies, review the proposal and apply the edits. The reply format is `{"text":"Review the lighting","proposal":{"lighting":"sunset"}}`. Only fields in `shotPatch` in `src/lib/director.ts` are accepted. Notes remain on the host. A container needs a shared workspace mount for hosted file exchange.

**Refine with DeepSeek** uses the host’s `DEEPSEEK_MODEL` and `DEEPSEEK_API_KEY` to suggest non-explicit shot direction. The text request requires separate approval. It sends no image or movie. Review or discard the returned draft. Apply direction to shot and save to keep it. The selected video engine handles rendering. The 18+ category is stored per shot. Confirm that everyone depicted is an adult before requesting a rewrite or a take for that category. Text checks cannot establish age or consent.

## Companion and Studio Cloud

* Register a reachable Companion in the Studio Companion menu. Install and select a compatible image-to-video model. The Generate panel reads the worker's health, then checks the exact worker and model again on submission. A busy, paused, unreachable or incompatible worker cannot receive the job.
* For supported Diffusers pipelines install PEFT and safetensors on the worker. Place compatible, trusted single-file adapters directly in `companion-gpu-worker/loras/video/`. The worker advertises eligible `.safetensors` filenames, validates the requested name and unloads the adapter after each job. Matching an adapter to the model architecture remains the operator’s responsibility. MLX and sd-cli do not advertise Diffusers adapters.
* Updated Companions include the video inventory in existing cloud heartbeats. The updated Cloudflare Worker reads this metadata and provider defaults from D1. Its dashboard and authenticated `GET /api/director/catalog` show worker status, reported models and adapter names. Use a matching read-only `DIRECTOR_CATALOG_TOKEN` binding on the Worker and Studio host for **Check cloud models & LoRAs**. The host requests only `https://studio.chroniclesofarda.com/api/director/catalog`. No provider credentials are included in the projection. A cloud listing alone does not connect a worker to Studio or authorize a job. These changes require updated services and a fresh heartbeat.

### Private motion review in Cloud Studio

For the Silmarillion trailer, the paired Companion chooses an unused episode above 90 in Chronicles of Arda. Existing episodes and the series cast stay unchanged. **Storyboard & QA → All Recent Synced Shots** includes the private draft. The updated dashboard also lists the trailer by name and lets you filter to **Awaiting prompt approval**. Each review card shows a silent MP4, its JPEG and the ordered cast. Expand **Full draft prompt** or open the review PDF. The video and JPEG fields in this episode point to preproduction assets.

The sync verifies every file by SHA-256 on readback. The episode stays in draft with zero finished shots. The storyboard stores each saved direction and uses `motion_review` as its status. The authenticated `motion.json` next to the files preserves the full model instructions and portrait order. The dashboard checks the project, episode, shot and paths before joining these references. A missing or mismatched manifest leaves the card read-only. The Cloud queue rejects direct jobs tied to these review records.

### Finding a video provider during review

Open **Chronicles of Arda → Storyboard & QA** and select **91 · The Silmarillion · 3D trailer review**. The status panel separates the following settings.

- **Locked pending approval** shows the video provider and model saved for this episode. A saved credential confirms storage only. Opening the panel never contacts the provider.
- **API Hub** shows which video credentials are saved in the Cloud Studio workspace and whether each provider is enabled. A disabled Vivix form can appear on an older database before anyone saves a key. The W1.2 and A1 workflows share the Vivix entry.
- **Active or default workflows** shows which model the studio selects for a category. **Other workflow presets** lists available choices. Choosing a preset does not save credentials.
- **Local Studio** stores its own video configuration. A key saved there or provided by the Mac's environment is separate from the cloud vault. Pairing a Companion and syncing shots do not copy video credentials.

The authenticated `GET /api/director/review-status` endpoint returns the dashboard version and workspace-level Vivix status flags. It distinguishes a missing database entry from a saved entry without returning a key or contacting a provider. Opening the review does not run a provider test.

The paired Mac can save one video credential directly to the draft with `POST /api/director/review-provider` over HTTPS. The Worker checks the project and episode IDs, all 28 draft shots and their motion references. The `episode_video_providers` table stores an AES-GCM ciphertext bound to this episode, provider and model. Local Studio retains its original key. The shared API Hub and workflow defaults are unchanged, so the shared status can still show **No key saved**. A repeat sync verifies the same key and refuses to replace it with a different one.

The storyboard and `GET /api/director/review-provider` return only the selection and lock status. The render queue and provider test routes have no access to the episode credential. This version has no unlock action. Before rotating the Worker's `SESSION_SECRET`, plan to re-encrypt the episode record or reprovision it from Local Studio. The encryption key is derived from that secret using HKDF.

The existing Cloud one-frame render control cannot send the full reference set. Keep the draft in review until prompt approval and a compatible generation route are both available.

## Host setup

Use a private Studio instance with PostgreSQL and a browser supporting WebGL 2. Install Node, FFmpeg and ffprobe. Use g++ for native stage tools and Blender 4.3 for editable scene exports. Existing C++ guides can be reviewed and used without these builds. The optional Cinema pass targets Linux with Embree 4 and OpenMP. Debian 13 packages include `blender ffmpeg g++ libembree-dev libgl1-mesa-dri`. The Dockerfile includes these dependencies. Studio's general API assumes trusted clients. Keep the host private, especially when keys or local files are available.

```sh
npm ci
npm run build:previz
npm run build:world
npm run build:cinema
npm run dev -- --hostname 127.0.0.1
```

The native tools live in `node_modules/.bin`, so rebuild them after each clean installation. The cloud setup script verifies and extracts matching Embree headers locally. Set `CPLUS_INCLUDE_PATH=/workspace/.studio/tracer/usr/include` when rebuilding Cinema there. Use the existing database and FFmpeg exports from the environment start instructions.

## Offline checks

Run the following from the checkout with Node 24. To exercise the chat test, set `STUDIO_TEST_DATABASE_URL` to a local test database where a temporary schema can be created. The tests use fixtures for provider access.

```sh
npm run typecheck
python scripts/previz/test_world.py
python scripts/previz/test_render.py
python companion-gpu-worker/test_director_video.py
node --test scripts/previz/test-*.mjs studio-cloud/tests/director_catalog.mjs
(cd studio-cloud && npm ci && npm run typecheck)
```

## Quick Preview

Open **Director & Storyboard → Quick Preview** with a storyboarded episode selected. The page uses the episode selector in the Studio header.

1. Choose **Export brief**. The JSON includes the action prompts, timing, shot IDs, allowed choices and the current plan. Review the content before sharing.
2. Give the brief to Codex with a direction such as “Open wide, push toward the second character, and give the last shot a static close-up. Return the plan object as a JSON file.” The exported schema supports framing and movement per shot and one environment, exposure and grade for the episode.
3. Choose **Import plan** and select that file. Studio checks the episode, shot IDs, duplicate overrides and settings. The shot strip shows the proposed settings. Keep Camera on Storyboard to use individual moves. Other camera choices override all moves.
4. Choose **Render episode**. The player shows the selected render until a new one is ready. Click a shot to seek. Previous passes are indexed in this browser for the episode, up to 12 entries. The MP4 and editable Blender scene remain under the project's exports/previz directory.
5. For a new finish, adjust exposure or grade and render again. Studio reuses matching 3D footage. **Send to timeline bin** opens the Media tab. Choose **+ Track** at the desired playhead position, then save the timeline to retain the edit. The preview does not replace production shots.
