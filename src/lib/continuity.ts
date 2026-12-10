import type {
  CharacterAsset,
  LocationAsset,
  Project,
  PropAsset,
  Shot,
} from "./types";

export interface CompiledShotSpec {
  compiledPrompt: string;
  referenceImagePaths: string[];
}

/**
 * Compiles the Full Continuity Bible (Global Style Guide + Location DNA +
 * Character Prompt DNA/Wardrobe + Prop DNA + Shot framing/camera move)
 * into a single visual-lock prompt and collects all reference image paths
 * to inject into image/video generation calls.
 */
export function compileShotContinuity(opts: {
  project: Project;
  shot: Shot;
  characters: CharacterAsset[];
  locations: LocationAsset[];
  props: PropAsset[];
}): CompiledShotSpec {
  const { project, shot, characters, locations, props } = opts;
  const refPaths: string[] = [];
  const sections: string[] = [];

  const style = project.visualStyleGuide;
  sections.push(
    `[STYLE GUIDE] Aspect ${project.aspectRatio}. ${style.cinematography}. Palette: ${style.colorPalette}. Lighting: ${style.lightingStyle}. Lens/Film: ${style.lensAndFilm}.`
  );

  // Location DNA
  const loc = locations.find((l) => l.id === shot.locationId);
  if (loc) {
    sections.push(
      `[LOCATION: ${loc.name}] ${loc.promptDna}. Lighting mood: ${loc.lightingMood}.`
    );
    if (loc.referenceImage) refPaths.push(loc.referenceImage);
  }

  // Character DNA + Multi-angle references
  const shotChars = characters.filter((c) => shot.characterIds.includes(c.id));
  for (const ch of shotChars) {
    sections.push(
      `[CHARACTER: ${ch.name}] ${ch.promptDna}. Wardrobe: ${ch.wardrobe}.`
    );
    if (ch.referenceImages.front) refPaths.push(ch.referenceImages.front);
    if (ch.referenceImages.threeQuarter) refPaths.push(ch.referenceImages.threeQuarter);
    if (ch.referenceImages.fullBody) refPaths.push(ch.referenceImages.fullBody);
    if (ch.referenceImages.actionPose) refPaths.push(ch.referenceImages.actionPose);
  }

  // Prop DNA
  const shotProps = props.filter((p) => shot.propIds.includes(p.id));
  for (const pr of shotProps) {
    sections.push(`[PROP: ${pr.name}] ${pr.promptDna}.`);
    if (pr.referenceImage) refPaths.push(pr.referenceImage);
  }

  // Shot framing + action + Motion Control choreography for Video Generation APIs
  const mc = shot.motionControl;
  const motionBlock = mc
    ? ` [MOTION CONTROL] Camera Path: ${mc.cameraPath} | Intensity: ${mc.motionIntensity}/10 | Subject Action: ${mc.subjectAction} | Lens: ${mc.lensFocalMm}mm Anamorphic | FPS: ${mc.fps}fps | Lip-Sync: ${mc.lipSyncMode} | Seed Lock: ${mc.seedLock ? "ON" : "OFF"}.`
    : "";
  sections.push(
    `[SHOT] ${shot.shotType} shot, camera movement: ${shot.cameraMove}, duration ${shot.durationSec}s.${motionBlock} Action: ${shot.actionPrompt}`
  );

  if (shot.storyboardImagePath) {
    refPaths.unshift(shot.storyboardImagePath);
  }

  return {
    compiledPrompt: sections.join("\n"),
    referenceImagePaths: [...new Set(refPaths)],
  };
}
