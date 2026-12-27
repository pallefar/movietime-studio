import { v4 as uuidv4 } from "uuid";
import type {
  Shot,
  TimelineClip,
  TimelineMarker,
  TimelineState,
  TimelineTrack,
} from "./types";

/** Same track selection and levels in the editor and FFmpeg export. */
export function timelinePlayback({ tracks, clips }: TimelineState) {
  const solo = new Set(tracks.filter((track) => track.solo).map((track) => track.type));
  const active = new Map(
    tracks
      .filter((track) => !track.muted && (!solo.has(track.type) || track.solo))
      .map((track) => [track.id, track])
  );
  const enabled = clips.filter(
    (clip) => clip.mediaPath && active.get(clip.trackId)?.type === clip.type
  );
  const video = enabled.filter((clip) => clip.type === "video");
  const embedded = new Set(video.map((clip) => clip.shotId).filter(Boolean));
  const audio = enabled.filter((clip) => {
    if (clip.type !== "audio") return false;
    // Auto-assembled dlg_ lines already play in the corresponding shot's MP4.
    return !(clip.shotId && embedded.has(clip.shotId) && /(^|\/)dlg_/.test(clip.mediaPath!));
  });
  return { active, video, audio };
}

export function clipSpeed(clip: TimelineClip): number {
  return Math.max(0.5, Math.min(2, clip.speed || 1));
}

export function clipSourceTime(clip: TimelineClip, playheadSec: number): number {
  return Math.max(0, clip.trimInSec + (playheadSec - clip.startSec) * clipSpeed(clip));
}

export function clipVolume(clip: TimelineClip, track?: TimelineTrack): number {
  return Math.max(0, Math.min(2, (clip.volume ?? 1) * (track?.volume ?? 1)));
}

export function audioFades(clip: TimelineClip) {
  return {
    fadeIn: clip.transitionIn === "cut" ? 0 : Math.min(clip.fadeInSec || 0, clip.durationSec),
    fadeOut: clip.transitionOut === "cut" ? 0 : Math.min(clip.fadeOutSec || 0, clip.durationSec),
  };
}

function splitSubtitleChunks(text: string, maxChars = 76): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(" ");
  const chunks: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
      if (cur.length >= Math.floor(maxChars * 0.58) && /[.!?;:]$/.test(w)) {
        chunks.push(cur);
        cur = "";
      }
    } else {
      if (cur) chunks.push(cur);
      cur = w;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function createDefaultTracks(): TimelineTrack[] {
  return [
    {
      id: "track_v1",
      name: "V1 Main Video",
      type: "video",
      role: "main_video",
      muted: false,
      solo: false,
      locked: false,
      volume: 0.35,
    },
    {
      id: "track_v2",
      name: "V2 B-Roll / Overlay",
      type: "video",
      role: "overlay_video",
      muted: false,
      solo: false,
      locked: false,
      volume: 0.25,
    },
    {
      id: "track_a1",
      name: "A1 Dialogue (Embedded in V1)",
      type: "audio",
      role: "dialogue",
      muted: true,
      solo: false,
      locked: false,
      volume: 1.0,
    },
    {
      id: "track_a2",
      name: "A2 SFX",
      type: "audio",
      role: "sfx",
      muted: false,
      solo: false,
      locked: false,
      volume: 0.8,
    },
    {
      id: "track_a3",
      name: "A3 Music Score",
      type: "audio",
      role: "music",
      muted: false,
      solo: false,
      locked: false,
      volume: 0.55,
    },
    {
      id: "track_t1",
      name: "T1 Subtitles",
      type: "subtitle",
      role: "subtitles",
      muted: false,
      solo: false,
      locked: false,
      volume: 1.0,
    },
  ];
}

export function createEmptyTimeline(episodeId: string): TimelineState {
  return {
    episodeId,
    fps: 24,
    tracks: createDefaultTracks(),
    clips: [],
  };
}

/**
 * Auto-assembles all ready/storyboarded shots of an episode into a multi-track timeline
 * (V1 video clips, A1 dialogue audio clips, T1 timed subtitle clips).
 */
export function assembleEpisodeTimeline(
  episodeId: string,
  shots: Shot[]
): TimelineState {
  const tracks = createDefaultTracks();
  const clips: TimelineClip[] = [];
  const markers: TimelineMarker[] = [];
  let cursorSec = 0;

  const sorted = [...shots].sort((a, b) => a.shotNumber - b.shotNumber);

  for (let si = 0; si < sorted.length; si++) {
    const shot = sorted[si];
    const prevShot = si > 0 ? sorted[si - 1] : null;
    const nextShot = si < sorted.length - 1 ? sorted[si + 1] : null;
    const dur = Math.max(1, Number(shot.durationSec) || 5);

    if (shot.videoPath) {
      const isIntro = shot.actionPrompt.startsWith("[THEME INTRO]");
      const isCutOver = shot.actionPrompt.startsWith("[CHAPTER CUT-OVER]");
      const isOutro = shot.actionPrompt.startsWith("[THEME OUTRO]");
      const isPackaging = isIntro || isCutOver || isOutro;
      const isSceneStart = Boolean(prevShot && prevShot.sceneId !== shot.sceneId);
      const isSceneEnd = Boolean(nextShot && nextShot.sceneId !== shot.sceneId);
      const labelPrefix = isIntro
        ? "THEME INTRO"
        : isCutOver
          ? "CHAPTER CUT-OVER"
          : isOutro
            ? "THEME OUTRO"
            : `Shot ${shot.shotNumber} · ${shot.shotType}`;

      if (isPackaging) {
        markers.push({
          id: uuidv4(),
          timeSec: Number(cursorSec.toFixed(2)),
          label: isIntro ? "Intro" : isOutro ? "Outro" : `Ch Cut-Over (S${shot.shotNumber})`,
          color: isCutOver ? "#c84b31" : "#161614",
        });
      }

      clips.push({
        id: uuidv4(),
        trackId: "track_v1",
        type: "video",
        name: labelPrefix,
        mediaPath: shot.videoPath,
        proxyPath: shot.proxyPath || shot.videoPath,
        thumbnailPath: shot.storyboardImagePath,
        shotId: shot.id,
        startSec: Number(cursorSec.toFixed(3)),
        durationSec: dur,
        trimInSec: 0,
        trimOutSec: dur,
        sourceDurationSec: dur,
        volume: 1.0,
        opacity: 1,
        fadeInSec: isPackaging ? 1.1 : isSceneStart ? 0.9 : 0.45,
        fadeOutSec: isPackaging ? 1.1 : isSceneEnd ? 0.9 : 0.45,
        transitionIn: isPackaging ? "fade_black" : "cross_dissolve",
        transitionOut: isPackaging ? "fade_black" : "cross_dissolve",
        speed: 1,
        color: isPackaging ? "#c84b31" : "#2563eb",
      });
    }

    // Place dialogue lines & subtitles across the shot duration
    let dlgCursor = cursorSec + 0.25;
    for (const line of shot.dialogue) {
      const lineDur = Math.min(
        Math.max(1.2, line.durationSec || Math.max(1.8, line.text.split(/\s+/).length * 0.42)),
        Math.max(1.0, cursorSec + dur - dlgCursor)
      );
      if (line.audioPath) {
        clips.push({
          id: uuidv4(),
          trackId: "track_a1",
          type: "audio",
          name: `${line.characterName}: ${line.text.slice(0, 26)}`,
          mediaPath: line.audioPath,
          speakerName: line.characterName,
          shotId: shot.id,
          startSec: Number(dlgCursor.toFixed(3)),
          durationSec: Number(lineDur.toFixed(3)),
          trimInSec: 0,
          trimOutSec: Number(lineDur.toFixed(3)),
          sourceDurationSec: Number(lineDur.toFixed(3)),
          volume: 1.0,
          opacity: 1,
          fadeInSec: 0.05,
          fadeOutSec: 0.05,
          speed: 1,
          color: "#059669",
        });
      }

      // Divide long dialogue/narration into crisp 1-2 line cinema subtitle cues (<= 76 chars)
      // timed proportionally to character count so the screen stays unobstructed
      const subChunks = splitSubtitleChunks(line.text, 76);
      const totalChars = Math.max(
        1,
        subChunks.reduce((acc, s) => acc + s.length, 0)
      );
      let subCursor = dlgCursor;
      for (let ci = 0; ci < subChunks.length; ci++) {
        const chunkText = subChunks[ci];
        const remainingDur = Math.max(0.5, dlgCursor + lineDur - subCursor);
        const chunkDur =
          ci === subChunks.length - 1
            ? remainingDur
            : Math.min(
                remainingDur,
                Math.max(1.2, lineDur * (chunkText.length / totalChars))
              );
        clips.push({
          id: uuidv4(),
          trackId: "track_t1",
          type: "subtitle",
          name: `${line.characterName} (${ci + 1}/${subChunks.length})`,
          subtitleText: chunkText,
          speakerName: ci === 0 || line.characterName !== "Narrator" ? line.characterName : undefined,
          subtitleX: 50,
          subtitleY: 93,
          shotId: shot.id,
          startSec: Number(subCursor.toFixed(3)),
          durationSec: Number(chunkDur.toFixed(3)),
          trimInSec: 0,
          trimOutSec: Number(chunkDur.toFixed(3)),
          sourceDurationSec: Number(chunkDur.toFixed(3)),
          volume: 1,
          opacity: 1,
          fadeInSec: 0,
          fadeOutSec: 0,
          speed: 1,
          color: "#d97706",
        });
        subCursor += chunkDur;
      }

      dlgCursor += lineDur + 0.15;
    }

    cursorSec += dur;
  }

  return {
    episodeId,
    fps: 24,
    tracks,
    clips,
    markers,
    autoDuckMusic: true,
  };
}

/**
 * Razor / Split a clip at a given timeline playhead position (in seconds).
 */
export function splitClipAtTime(
  timeline: TimelineState,
  clipId: string,
  cutTimeSec: number
): TimelineState {
  const target = timeline.clips.find((c) => c.id === clipId);
  if (!target) return timeline;
  const relCut = cutTimeSec - target.startSec;
  if (relCut <= 0.15 || relCut >= target.durationSec - 0.15) {
    return timeline;
  }

  const left: TimelineClip = {
    ...target,
    durationSec: Number(relCut.toFixed(3)),
    trimOutSec: Number((target.trimInSec + relCut * clipSpeed(target)).toFixed(3)),
  };

  const rightDur = target.durationSec - relCut;
  const right: TimelineClip = {
    ...target,
    id: uuidv4(),
    name: `${target.name} (2)`,
    startSec: Number(cutTimeSec.toFixed(3)),
    durationSec: Number(rightDur.toFixed(3)),
    trimInSec: Number((target.trimInSec + relCut * clipSpeed(target)).toFixed(3)),
    trimOutSec: target.trimOutSec,
  };

  return {
    ...timeline,
    clips: timeline.clips.flatMap((c) => (c.id === clipId ? [left, right] : [c])),
  };
}

/**
 * Ripple-delete a clip and shift all subsequent clips on the same track left to close the gap.
 */
export function rippleDeleteClip(
  timeline: TimelineState,
  clipId: string
): TimelineState {
  const target = timeline.clips.find((c) => c.id === clipId);
  if (!target) return timeline;
  const shift = target.durationSec;
  return {
    ...timeline,
    clips: timeline.clips
      .filter((c) => c.id !== clipId)
      .map((c) => {
        if (c.trackId === target.trackId && c.startSec >= target.startSec + target.durationSec - 0.01) {
          return {
            ...c,
            startSec: Math.max(0, Number((c.startSec - shift).toFixed(3))),
          };
        }
        return c;
      }),
  };
}

/**
 * Magnetic snap helper: snaps a proposed time to playhead or nearby clip edges.
 */
export function snapTime(
  proposedSec: number,
  timeline: TimelineState,
  ignoreClipId: string,
  playheadSec: number,
  thresholdSec = 0.35
): number {
  const candidates: number[] = [0, playheadSec];
  for (const c of timeline.clips) {
    if (c.id === ignoreClipId) continue;
    candidates.push(c.startSec, c.startSec + c.durationSec);
  }
  let best = proposedSec;
  let minDiff = thresholdSec;
  for (const cand of candidates) {
    const diff = Math.abs(proposedSec - cand);
    if (diff < minDiff) {
      minDiff = diff;
      best = cand;
    }
  }
  return Math.max(0, Number(best.toFixed(3)));
}

export function getTimelineDuration(timeline: TimelineState): number {
  let maxEnd = 10;
  for (const c of timeline.clips) {
    const end = c.startSec + c.durationSec;
    if (end > maxEnd) maxEnd = end;
  }
  return maxEnd;
}
