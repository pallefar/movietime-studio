# MovieTime World Engine 0.2 · The Forge

Episode 91, shots 16–20. Five fixed performances, 480 frames at 24 fps. The renderer evaluates the sets and actors in C++ each frame. Angles modify the authored moving cameras around their aim points. The hammer sparks use ballistic arcs with 9.81 m/s² gravity. The character heads use portrait textures. Body motion is scripted and the metal flow is procedural.

## Review and retake

Open the private Forge.html in a desktop browser. In a build with the integration installed, open World Engine in Companion Overview or Cloud Studio’s episode 91 trailer review and select the same HTML file. The file stays in the browser. Play the take, choose a shot, then adjust the start or end orbit and the lens. The 13 sampled views per shot are fixed-time blocking stills. The next native render evaluates the continuous move. Save camera JSON before leaving. Loading an MP4 changes playback only and keeps the current camera edits.

Use the private kit for rendering. On macOS install Homebrew packages with `brew install llvm libomp embree ffmpeg python` if needed. Open Render Forge.command and choose the saved JSON. On Linux use GCC with OpenMP, Embree 4 headers and library, FFmpeg and Python 3. Run `python3 render.py Forge-cameras.json` in the extracted kit. The local Forge.mp4 is replaced after a successful render. Archive earlier retakes first. Open the MP4 in the review desk for comparison. No cloud writes, video services or provider settings are used.

## Integration

Source lives in companion-gpu-worker/world_engine and studio-cloud/src/world_engine.ts. Run `python3 package_review.py` from the source directory to update the embedded Companion UI after changing the Worker component. The shot manifest in the component must match forge.json. To reproduce the portable review from the source checkout, use a separate private folder containing maps/4.rgb (Celebrimbor), 5.rgb (Annatar), 6.rgb (armored Sauron) and mix.m4a matching assets.json. Run `python3 render.py --assets /absolute/folder`, `bash build.sh /absolute/folder/world`, `python3 angles.py /absolute/folder`, then `python3 package_review.py /absolute/folder`. Keep the private media outside the repository.

## Mac handoff

Extract the private ZIP first. Open MovieTime.command opens the portable review, then looks for an existing Git checkout in ~/world and common project folders. If it finds one on a different version, it fetches the world-engine-0.2 branch into a separate worktree at ~/world/MovieTime-0.2. If no checkout is found, it clones there. It skips existing files. GitHub sign-in may be required. The kit can also be edited and rendered independently without GitHub. Keep the included media and packed .blend private.

## Character animation

Open Forge-cast.blend in Blender 4.3 or later. Select an armature and enter Pose Mode. Frame 1 starts the two-person offer, 193 starts the hammer action, and 385 starts the reaction. Frames 109–192 and 289–384 are the two prop inserts and intentionally have no actors. The file contains the cast and hand props. The C++ renderer owns the environment, cameras, material shaders and dynamics. The Blender rig is a one-way export. Changes in Blender do not automatically update the native preview.

The two unmasked characters have jaw, eyelid, brow and hair bones plus the body and fingers. Sauron wears a solid helmet. The export samples every pose at 24 fps and binds rigid segments plus blended facial regions. Secondary motion in the native render uses pinned guides at 96 Hz with gravity and damping. No full garment collision solver, fluid simulation, facial capture or photoreal digital doubles are included.

To rebuild the rig file from the native source, build the binary as described above, then run these commands from the world_engine directory with your absolute asset folder. Existing Blender exports may be replaced, so save local edits as a separate file first.

```sh
python3 capture.py /absolute/folder
blender -b -t 3 --python-exit-code 1 -P blender_rigs.py -- /absolute/folder
```
