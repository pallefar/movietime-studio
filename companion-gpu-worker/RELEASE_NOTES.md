# MovieTime GPU Companion v2.10.21 — Release Notes

- **Fixed LTX-Video 0.9.7 Distilled Character Morphing & Vanishing**:
  - Switched LTX-Video I2V from `LTXImageToVideoPipeline` to `LTXConditionPipeline` + `LTXVideoCondition(image=init_img, frame_index=0)` with `image_cond_noise_scale=0.0` (eliminating the default `0.15` noise injection that dissolved characters into background smoke within 0.5s).
  - Applied the official Lightricks/Diffusers distilled timestep schedule `[1000, 993, 987, 981, 975, 909, 725, 0.03]` along with `decode_timestep=0.05`, `decode_noise_scale=0.025`, `guidance_scale=1.0`, `guidance_rescale=0.7`, `frame_rate`, and VAE tiling.
  - Added strong anti-morphing negative prompt and capped series episode segments to 4.0s (97 frames) with character-preserving cinema motion prompts.
- **Cloud Relay Video Model Override**: Cloud Studio `video`/`t2v` jobs now forward `params.model` / `modelOverride` and `guidanceScale` to `RenderVideoRequest`.
