import fs from "node:fs";
import path from "node:path";
import {
  getTimeline,
  listCharacters,
  listEpisodes,
  listExports,
  listLocations,
  listProps,
  listSceneLayouts,
  listScenes,
  listShotReviews,
  listShots,
} from "./db";
import { DATA_ROOT, resolveMediaPath } from "./paths";
import type { CharacterAsset, Shot, ShotReview } from "./types";

/** "cloud" means cleared from this computer after its upload to Cloud Studio; it downloads again when opened. */
export type MediaPlace = "local" | "cloud" | "missing" | "none";

export type ShotStep = "frame" | "take" | "review" | "retake" | "sound" | "done";

export interface BoardReference {
  id: string;
  kind: "cast" | "set" | "prop";
  name: string;
  image: string | null;
}

export interface BoardShot {
  id: string;
  shotNumber: number;
  shotType: string;
  cameraMove: string;
  durationSec: number;
  action: string;
  layout: string | null;
  frame: string | null;
  take: string | null;
  linesTotal: number;
  linesRecorded: number;
  review: "approved" | "retake" | null;
  /** True when a verdict exists but was given to an earlier take. */
  reviewOutdated: boolean;
  note: string;
  next: ShotStep;
}

export interface BoardScene {
  id: string;
  sceneNumber: number;
  heading: string;
  summary: string;
  layoutFolder: string | null;
  references: BoardReference[];
  shots: BoardShot[];
}

export interface BoardDepartment {
  id: "references" | "layout" | "frames" | "takes" | "dailies" | "sound" | "edit" | "master";
  label: string;
  done: number;
  total: number;
  unit: string;
}

export interface ProductionBoard {
  episodeId: string;
  departments: BoardDepartment[];
  scenes: BoardScene[];
  layoutFolders: string[];
}

type CloudIndex = Record<string, string>;

function readCloudIndex(projectId: string): CloudIndex {
  try {
    const raw = fs.readFileSync(path.join(DATA_ROOT, "projects", projectId, ".cloud_sync_state.json"), "utf-8");
    return (JSON.parse(raw) as { uploaded?: CloudIndex }).uploaded || {};
  } catch {
    return {};
  }
}

function locate(rel: string | undefined, cloud: CloudIndex): { place: MediaPlace; bytes: string } {
  if (!rel) return { place: "none", bytes: "" };
  try {
    const stat = fs.statSync(resolveMediaPath(rel), { throwIfNoEntry: false });
    if (stat?.isFile() && stat.size > 0) return { place: "local", bytes: String(stat.size) };
  } catch {
    return { place: "missing", bytes: "" };
  }
  // The sync log stores "size:modified". An empty upload is no use as media.
  const bytes = (cloud[rel] || "").split(":")[0];
  return Number(bytes) > 0 ? { place: "cloud", bytes } : { place: "missing", bytes: "" };
}

const usable = (rel: string | undefined, cloud: CloudIndex) =>
  ["local", "cloud"].includes(locate(rel, cloud).place);

/** Placeholder drawings are SVG, so only real pictures count as a frame or a reference. */
const pictureOf = (rel: string | undefined, cloud: CloudIndex) =>
  rel && /\.(jpe?g|png|webp)$/i.test(rel) && usable(rel, cloud) ? rel : null;

function takeOf(shot: Shot, cloud: CloudIndex): { path: string; signature: string } | null {
  const master = locate(shot.videoPath, cloud);
  const proxy = locate(shot.proxyPath, cloud);
  // Judge by the master when there is one, so rebuilding a small preview keeps the verdict.
  // The size alone identifies a take: its modified time changes when it comes back from the cloud.
  const signature = master.bytes ? `master:${master.bytes}` : `proxy:${proxy.bytes}`;
  if (shot.proxyPath && proxy.place === "local") return { path: shot.proxyPath, signature };
  if (shot.videoPath && master.bytes) return { path: shot.videoPath, signature };
  if (shot.proxyPath && proxy.bytes) return { path: shot.proxyPath, signature };
  return null;
}

export function getTakeSignature(projectId: string, shot: Shot): string | null {
  return takeOf(shot, readCloudIndex(projectId))?.signature ?? null;
}

const layoutRoot = (projectId: string) => path.join(DATA_ROOT, "projects", projectId, "motion_guides");

export function listLayoutFolders(projectId: string): string[] {
  try {
    return fs
      .readdirSync(layoutRoot(projectId), { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith("_") && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

function layoutClips(projectId: string, folder: string): string[] {
  try {
    return fs.readdirSync(path.join(layoutRoot(projectId), folder)).filter((f) => /\.mp4$/i.test(f));
  } catch {
    return [];
  }
}

/** Finds the grey layout clip for the Nth shot of a scene, named like "Blender_layout_s3.mp4". */
export function layoutClipFor(files: string[], position: number): string | null {
  const numbered = files.filter((f) => new RegExp(`(?:^|[_-])s(?:hot)?_?0*${position}\\.mp4$`, "i").test(f));
  return numbered.find((f) => /layout|guide|previz/i.test(f)) ?? null;
}

function portraitOf(c: CharacterAsset, cloud: CloudIndex): string | null {
  const r = c.referenceImages || {};
  for (const rel of [r.front, r.threeQuarter, r.fullBody, r.profile, r.actionPose, r.expressions]) {
    const picture = pictureOf(rel, cloud);
    if (picture) return picture;
  }
  return null;
}

function nextStep(s: Pick<BoardShot, "frame" | "take" | "review" | "linesTotal" | "linesRecorded">): ShotStep {
  if (s.review === "retake") return "retake";
  if (!s.take) return s.frame ? "take" : "frame";
  if (!s.review) return "review";
  return s.linesRecorded < s.linesTotal ? "sound" : "done";
}

export async function getProductionBoard(
  projectId: string,
  episodeId: string
): Promise<ProductionBoard | null> {
  const episode = (await listEpisodes(projectId)).find((e) => e.id === episodeId);
  if (!episode) return null;
  const [episodeScenes, shots, characters, locations, props, reviews, layouts, timeline, exports] = await Promise.all([
    listScenes(projectId, episodeId),
    listShots(projectId, episodeId),
    listCharacters(projectId),
    listLocations(projectId),
    listProps(projectId),
    listShotReviews(projectId),
    listSceneLayouts(projectId),
    getTimeline(episodeId),
    listExports(projectId),
  ]);
  const cloud = readCloudIndex(projectId);
  const reviewByShot = new Map<string, ShotReview>(reviews.map((r) => [r.shotId, r]));
  const layoutFolders = listLayoutFolders(projectId);

  const refs = new Map<string, BoardReference>();
  for (const c of characters) refs.set(c.id, { id: c.id, kind: "cast", name: c.name, image: portraitOf(c, cloud) });
  for (const l of locations) refs.set(l.id, { id: l.id, kind: "set", name: l.name, image: pictureOf(l.referenceImage, cloud) });
  for (const p of props) refs.set(p.id, { id: p.id, kind: "prop", name: p.name, image: pictureOf(p.referenceImage, cloud) });

  const scenes = episodeScenes.map((scene): BoardScene => {
    const sceneShots = shots.filter((s) => s.sceneId === scene.id).sort((a, b) => a.shotNumber - b.shotNumber);
    const saved = layouts[scene.id];
    const layoutFolder = saved && layoutFolders.includes(saved) ? saved : null;
    const clips = layoutFolder ? layoutClips(projectId, layoutFolder) : [];
    const refIds = new Set<string>();
    for (const s of sceneShots) for (const id of s.characterIds) refIds.add(id);
    if (scene.locationId) refIds.add(scene.locationId);
    for (const s of sceneShots) {
      if (s.locationId) refIds.add(s.locationId);
      for (const id of s.propIds) refIds.add(id);
    }
    return {
      id: scene.id,
      sceneNumber: scene.sceneNumber,
      heading: scene.heading,
      summary: scene.summary,
      layoutFolder,
      references: [...refIds].flatMap((id) => refs.get(id) ?? []),
      shots: sceneShots.map((shot, i): BoardShot => {
        const take = takeOf(shot, cloud);
        const review = reviewByShot.get(shot.id);
        const current = Boolean(review && take && review.takeSignature === take.signature);
        const clip = layoutFolder ? layoutClipFor(clips, i + 1) : null;
        const facts = {
          frame: pictureOf(shot.storyboardImagePath, cloud),
          take: take?.path ?? null,
          review: current ? review!.verdict : null,
          linesTotal: shot.dialogue.length,
          linesRecorded: shot.dialogue.filter((d) => usable(d.audioPath, cloud)).length,
        };
        return {
          id: shot.id,
          shotNumber: shot.shotNumber,
          shotType: shot.shotType,
          cameraMove: shot.cameraMove,
          durationSec: shot.durationSec,
          action: shot.actionPrompt,
          layout: clip ? path.posix.join("projects", projectId, "motion_guides", layoutFolder!, clip) : null,
          ...facts,
          reviewOutdated: Boolean(review && !current),
          note: review?.note || "",
          next: nextStep(facts),
        };
      }),
    };
  });

  const allShots = scenes.flatMap((s) => s.shots);
  const allRefs = new Map(scenes.flatMap((s) => s.references).map((r) => [r.id, r]));
  const count = <T,>(items: T[], test: (item: T) => boolean) => items.filter(test).length;
  const mastered = exports.some(
    (e) => e.episodeId === episodeId && e.status === "completed" && usable(e.outputPath, cloud)
  );
  const lines = allShots.reduce((n, s) => n + s.linesTotal, 0);

  return {
    episodeId,
    layoutFolders,
    scenes,
    departments: [
      { id: "references", label: "Cast & sets", unit: "references", total: allRefs.size, done: count([...allRefs.values()], (r) => Boolean(r.image)) },
      { id: "layout", label: "3D layout", unit: "scenes", total: scenes.length, done: count(scenes, (s) => Boolean(s.layoutFolder)) },
      { id: "frames", label: "Frames", unit: "shots", total: allShots.length, done: count(allShots, (s) => Boolean(s.frame)) },
      { id: "takes", label: "Takes", unit: "shots", total: allShots.length, done: count(allShots, (s) => Boolean(s.take)) },
      { id: "dailies", label: "Approved", unit: "shots", total: allShots.length, done: count(allShots, (s) => s.review === "approved") },
      { id: "sound", label: "Voices", unit: "lines", total: lines, done: allShots.reduce((n, s) => n + s.linesRecorded, 0) },
      { id: "edit", label: "Edit", unit: "timeline", total: 1, done: timeline?.clips?.length ? 1 : 0 },
      { id: "master", label: "Master", unit: "export", total: 1, done: mastered ? 1 : 0 },
    ],
  };
}
