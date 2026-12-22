"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Flag,
  FolderOpen,
  Globe,
  Grid,
  Hand,
  HelpCircle,
  Lock,
  Magnet,
  MousePointer2,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Scissors,
  ShoppingBag,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { mediaUrl } from "@/lib/media-url";
import {
  createEmptyTimeline,
  getTimelineDuration,
  rippleDeleteClip,
  snapTime,
  splitClipAtTime,
} from "@/lib/timeline-utils";
import type {
  ClipColorGrade,
  ProjectBundle,
  StudioStage,
  TimelineClip,
  TimelineState,
  TransitionType,
} from "@/lib/types";
import { ExportModal } from "../timeline/ExportModal";

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
  onSelectEpisode: (epId: string) => void;
  onSaveTimeline: (state: TimelineState) => Promise<void>;
  onAutoAssemble: () => Promise<void>;
  onBundleUpdate: (b: ProjectBundle) => void;
  onNavigateStage?: (stage: StudioStage) => void;
}

interface ImportedAsset {
  id: string;
  name: string;
  type: "video" | "audio";
  mediaPath: string;
  proxyPath?: string;
  durationSec: number;
}

const COLOR_PRESETS: Record<
  ClipColorGrade["preset"],
  { label: string; grade: ClipColorGrade }
> = {
  none: {
    label: "Neutral",
    grade: { preset: "none", exposure: 0, contrast: 1, saturation: 1, warmth: 0, vignette: false },
  },
  valinor_gold: {
    label: "Valinor Gold",
    grade: { preset: "valinor_gold", exposure: 0.05, contrast: 1.12, saturation: 1.18, warmth: 0.35, vignette: true },
  },
  angband_noir: {
    label: "Angband Noir",
    grade: { preset: "angband_noir", exposure: -0.08, contrast: 1.32, saturation: 0.72, warmth: -0.25, vignette: true },
  },
  kodak_35mm: {
    label: "35mm Kodak",
    grade: { preset: "kodak_35mm", exposure: 0.02, contrast: 1.15, saturation: 1.08, warmth: 0.15, vignette: true },
  },
  teal_amber: {
    label: "Teal & Amber",
    grade: { preset: "teal_amber", exposure: 0, contrast: 1.2, saturation: 1.15, warmth: -0.1, vignette: true },
  },
};

function formatTimecode(sec: number, fps = 24): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const frames = Math.floor((s - Math.floor(s)) * fps);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(
    2,
    "0"
  )}:${String(frames).padStart(2, "0")}`;
}

function buildCssFilter(grade?: ClipColorGrade): string {
  if (!grade) return "none";
  const bright = 1 + (grade.exposure || 0);
  const contrast = grade.contrast ?? 1;
  const sat = grade.saturation ?? 1;
  const sepia = grade.warmth > 0 ? grade.warmth * 0.28 : 0;
  const hue = grade.warmth < 0 ? grade.warmth * 16 : 0;
  return `brightness(${bright}) contrast(${contrast}) saturate(${sat}) sepia(${sepia}) hue-rotate(${hue}deg)`;
}

export function TimelineEditorStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  onSaveTimeline,
  onAutoAssemble,
  onBundleUpdate,
  onNavigateStage,
}: Props) {
  const savedTimeline = bundle.timelines[selectedEpisodeId];
  const [timeline, setTimeline] = useState<TimelineState>(
    () => savedTimeline || createEmptyTimeline(selectedEpisodeId)
  );
  const [undoStack, setUndoStack] = useState<TimelineState[]>([]);
  const [redoStack, setRedoStack] = useState<TimelineState[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [tool, setTool] = useState<"select" | "razor" | "hand">("select");
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(14);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"clip" | "color" | "audio" | "overlays">("clip");
  const [previewCtaNow, setPreviewCtaNow] = useState(false);
  const [binTab, setBinTab] = useState<"shots" | "imports">("shots");
  const [importedAssets, setImportedAssets] = useState<ImportedAsset[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [chaptersCopied, setChaptersCopied] = useState(false);
  const [scrollLeftPx, setScrollLeftPx] = useState(0);
  const [viewportWidthPx, setViewportWidthPx] = useState(900);
  const [isPanning, setIsPanning] = useState(false);
  const [isDraggingSub, setIsDraggingSub] = useState(false);
  const [captionStyle, setCaptionStyle] = useState<
    "cinema" | "viral_yellow" | "tolkien_gold" | "bold_box"
  >("cinema");
  const [shortsSafeZone, setShortsSafeZone] = useState(false);
  const [langTracks, setLangTracks] = useState<
    Array<{
      code: string;
      label: string;
      nativeLabel: string;
      audioPath?: string;
      hasAudio: boolean;
      hasCaptions: boolean;
    }>
  >([
    {
      code: "en-male",
      label: "English — British Male Chronicler",
      nativeLabel: "EN · Male",
      hasAudio: true,
      hasCaptions: true,
    },
  ]);
  const [selectedLang, setSelectedLang] = useState<string>("en-male");
  const [translatedCues, setTranslatedCues] = useState<
    Array<{ startSec: number; endSec: number; text: string }>
  >([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const nextVideoRef = useRef<HTMLVideoElement | null>(null);
  const monitorRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const langAudioRef = useRef<HTMLAudioElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTimeline(
      bundle.timelines[selectedEpisodeId] ||
        createEmptyTimeline(selectedEpisodeId)
    );
    setUndoStack([]);
    setRedoStack([]);
    setSelectedClipId(null);
    setPlayheadSec(0);
    setIsPlaying(false);
    setPlaybackRate(1);
    setDirty(false);
  }, [bundle.timelines, selectedEpisodeId]);

  const episodeShots = useMemo(
    () => bundle.shots.filter((s) => s.episodeId === selectedEpisodeId),
    [bundle.shots, selectedEpisodeId]
  );

  // Compute sorted scene start timestamps from V1 clips mapped to their shot.sceneId
  const sceneStartTimes = useMemo(() => {
    const shotSceneById = new Map(episodeShots.map((s) => [s.id, s.sceneId]));
    const videoClips = timeline.clips
      .filter((c) => c.type === "video")
      .sort((a, b) => a.startSec - b.startSec);
    const starts: number[] = [];
    let lastSceneId: string | undefined;
    for (const c of videoClips) {
      const sid = c.shotId ? shotSceneById.get(c.shotId) : undefined;
      if (starts.length === 0 || (sid && sid !== lastSceneId)) {
        starts.push(Number(c.startSec.toFixed(3)));
        lastSceneId = sid;
      }
    }
    return starts.length > 0 ? starts : [0];
  }, [timeline.clips, episodeShots]);

  const jumpToNextScene = () => {
    const next = sceneStartTimes.find((t) => t > playheadSec + 0.15);
    const target = next !== undefined ? next : totalDuration;
    setPlayheadSec(target);
    if (timelineScrollRef.current) {
      timelineScrollRef.current.scrollLeft = Math.max(0, target * pxPerSec - 120);
    }
  };

  const jumpToPrevScene = () => {
    // If more than 1.5s into current scene, jump to its start; otherwise jump to previous scene
    const prevCandidates = sceneStartTimes.filter((t) => t < playheadSec - 1.5);
    const target =
      prevCandidates.length > 0 ? prevCandidates[prevCandidates.length - 1] : 0;
    setPlayheadSec(target);
    if (timelineScrollRef.current) {
      timelineScrollRef.current.scrollLeft = Math.max(0, target * pxPerSec - 120);
    }
  };

  const totalDuration = useMemo(() => getTimelineDuration(timeline), [timeline]);
  const selectedClip = useMemo(
    () => timeline.clips.find((c) => c.id === selectedClipId) || null,
    [timeline.clips, selectedClipId]
  );

  const mutateTimeline = (
    updater: (prev: TimelineState) => TimelineState,
    recordHistory = true
  ) => {
    setTimeline((prev) => {
      const next = updater(prev);
      if (recordHistory) {
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
      }
      return next;
    });
    setDirty(true);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, timeline]);
    setTimeline(prev);
    setDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, timeline]);
    setTimeline(next);
    setDirty(true);
  };

  const activeVideoClip = useMemo(() => {
    const activeTrackIds = new Set(
      timeline.tracks
        .filter((t) => t.type === "video" && !t.muted)
        .map((t) => t.id)
    );
    return (
      timeline.clips.find(
        (c) =>
          c.type === "video" &&
          activeTrackIds.has(c.trackId) &&
          playheadSec >= c.startSec &&
          playheadSec < c.startSec + c.durationSec
      ) || null
    );
  }, [timeline, playheadSec]);

  const nextVideoClip = useMemo(() => {
    if (!activeVideoClip) return null;
    const activeTrackIds = new Set(
      timeline.tracks
        .filter((t) => t.type === "video" && !t.muted)
        .map((t) => t.id)
    );
    const clipEnd = activeVideoClip.startSec + activeVideoClip.durationSec;
    return (
      timeline.clips
        .filter(
          (c) =>
            c.type === "video" &&
            c.id !== activeVideoClip.id &&
            activeTrackIds.has(c.trackId) &&
            c.startSec >= clipEnd - 0.15
        )
        .sort((a, b) => a.startSec - b.startSec)[0] || null
    );
  }, [timeline, activeVideoClip]);

  const liveTransition = useMemo(() => {
    if (!activeVideoClip) {
      return {
        videoOpacity: 0,
        nextOpacity: 0,
        whiteOverlay: 0,
        audioGain: 1,
      };
    }
    const smoothstep = (x: number) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };
    const inElapsed = Math.max(0, playheadSec - activeVideoClip.startSec);
    const outRemaining = Math.max(
      0,
      activeVideoClip.startSec + activeVideoClip.durationSec - playheadSec
    );
    const fadeIn =
      activeVideoClip.transitionIn === "cut"
        ? 0
        : Math.max(0, activeVideoClip.fadeInSec || 0);
    const fadeOut =
      activeVideoClip.transitionOut === "cut"
        ? 0
        : Math.max(0, activeVideoClip.fadeOutSec || 0);

    let videoOpacity = activeVideoClip.opacity ?? 1;
    let nextOpacity = 0;
    let whiteOverlay = 0;
    let audioGain = 1;

    if (fadeIn > 0 && inElapsed < fadeIn) {
      const t = smoothstep(inElapsed / fadeIn);
      if (activeVideoClip.transitionIn === "dip_white") {
        whiteOverlay = Math.max(whiteOverlay, 1 - t);
      } else {
        videoOpacity *= t;
      }
      audioGain *= Math.max(0.05, t);
    }

    if (fadeOut > 0 && outRemaining < fadeOut) {
      const t = smoothstep(outRemaining / fadeOut); // 1 -> 0
      const outType = activeVideoClip.transitionOut || "cross_dissolve";
      if (outType === "cross_dissolve" && nextVideoClip) {
        nextOpacity = 1 - t;
      } else if (outType === "dip_white") {
        whiteOverlay = Math.max(whiteOverlay, 1 - t);
      } else {
        videoOpacity *= t;
      }
      audioGain *= Math.max(0.05, t);
    }

    return { videoOpacity, nextOpacity, whiteOverlay, audioGain };
  }, [activeVideoClip, nextVideoClip, playheadSec]);

  const activeAudioClip = useMemo(() => {
    const activeTrackIds = new Set(
      timeline.tracks
        .filter((t) => t.type === "audio" && !t.muted)
        .map((t) => t.id)
    );
    return (
      timeline.clips.find(
        (c) =>
          c.type === "audio" &&
          activeTrackIds.has(c.trackId) &&
          playheadSec >= c.startSec &&
          playheadSec < c.startSec + c.durationSec
      ) || null
    );
  }, [timeline, playheadSec]);

  const activeSubtitle = useMemo(() => {
    const activeSubTracks = new Set(
      timeline.tracks
        .filter((t) => t.type === "subtitle" && !t.muted)
        .map((t) => t.id)
    );
    return (
      timeline.clips.find(
        (c) =>
          c.type === "subtitle" &&
          activeSubTracks.has(c.trackId) &&
          playheadSec >= c.startSec &&
          playheadSec < c.startSec + c.durationSec
      ) || null
    );
  }, [timeline, playheadSec]);

  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * playbackRate;
      last = now;
      setPlayheadSec((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return totalDuration;
        }
        return Math.max(0, next);
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, totalDuration]);

  const activeLangTrack = useMemo(
    () => langTracks.find((t) => t.code === selectedLang) || langTracks[0],
    [langTracks, selectedLang]
  );

  // Load available narrator & translated language tracks
  useEffect(() => {
    let alive = true;
    fetch(`/api/projects/${bundle.project.id}/translations`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data?.tracks?.length) {
          setLangTracks(data.tracks);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [bundle.project.id, selectedEpisodeId]);

  // Load translated caption cues when a non-English language is selected
  useEffect(() => {
    if (selectedLang === "en-male" || selectedLang === "en-female") {
      setTranslatedCues([]);
      return;
    }
    let alive = true;
    fetch(
      `/api/projects/${bundle.project.id}/translations?lang=${encodeURIComponent(
        selectedLang
      )}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive) setTranslatedCues(Array.isArray(data?.cues) ? data.cues : []);
      })
      .catch(() => {
        if (alive) setTranslatedCues([]);
      });
    return () => {
      alive = false;
    };
  }, [bundle.project.id, selectedLang]);

  const activeTranslatedText = useMemo(() => {
    if (
      selectedLang === "en-male" ||
      selectedLang === "en-female" ||
      translatedCues.length === 0
    ) {
      return null;
    }
    const cue = translatedCues.find(
      (c) => playheadSec >= c.startSec && playheadSec < c.endSec
    );
    return cue?.text || null;
  }, [selectedLang, translatedCues, playheadSec]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeVideoClip) return;
    const desiredSrc =
      mediaUrl(activeVideoClip.proxyPath || activeVideoClip.mediaPath) || "";
    if (el.dataset.src !== desiredSrc) {
      el.dataset.src = desiredSrc;
      el.src = desiredSrc;
    }
    const targetTime = Math.max(
      0,
      playheadSec - activeVideoClip.startSec + activeVideoClip.trimInSec
    );
    if (Math.abs(el.currentTime - targetTime) > 0.35) {
      try {
        el.currentTime = targetTime;
      } catch {
        // Ignore until metadata loads
      }
    }
    el.playbackRate = Math.max(0.5, Math.min(2, playbackRate * (activeVideoClip.speed || 1)));
    const usingAltAudio = Boolean(activeLangTrack?.audioPath);
    el.muted = usingAltAudio;
    el.volume = usingAltAudio
      ? 0
      : Math.min(1, Math.max(0, activeVideoClip.volume * liveTransition.audioGain));
    if (isPlaying && el.paused) {
      el.play().catch(() => {});
    } else if (!isPlaying && !el.paused) {
      el.pause();
    }
  }, [
    activeVideoClip,
    playheadSec,
    isPlaying,
    playbackRate,
    liveTransition.audioGain,
    activeLangTrack,
  ]);

  // Sync alternate narrator / translated language audio track when selected
  useEffect(() => {
    const el = langAudioRef.current;
    if (!el) return;
    if (!activeLangTrack?.audioPath) {
      if (!el.paused) el.pause();
      return;
    }
    const desiredSrc = mediaUrl(activeLangTrack.audioPath) || "";
    if (el.dataset.src !== desiredSrc) {
      el.dataset.src = desiredSrc;
      el.src = desiredSrc;
    }
    if (Math.abs(el.currentTime - playheadSec) > 0.35) {
      try {
        el.currentTime = Math.max(0, playheadSec);
      } catch {
        // Ignore until metadata loads
      }
    }
    el.playbackRate = Math.max(0.5, Math.min(2, playbackRate));
    el.volume = Math.min(1, Math.max(0, liveTransition.audioGain));
    if (isPlaying && el.paused) {
      el.play().catch(() => {});
    } else if (!isPlaying && !el.paused) {
      el.pause();
    }
  }, [activeLangTrack, playheadSec, isPlaying, playbackRate, liveTransition.audioGain]);

  // Preload upcoming clip into secondary deck for silky optical cross-dissolves
  useEffect(() => {
    const nxt = nextVideoRef.current;
    if (!nxt || !nextVideoClip) return;
    const desiredSrc =
      mediaUrl(nextVideoClip.proxyPath || nextVideoClip.mediaPath) || "";
    if (nxt.dataset.src !== desiredSrc) {
      nxt.dataset.src = desiredSrc;
      nxt.src = desiredSrc;
      nxt.preload = "auto";
      nxt.load();
    }
    if (liveTransition.nextOpacity > 0.01) {
      if (isPlaying && nxt.paused) {
        nxt.currentTime = nextVideoClip.trimInSec || 0;
        nxt.play().catch(() => {});
      } else if (!isPlaying && !nxt.paused) {
        nxt.pause();
      }
    } else if (!nxt.paused) {
      nxt.pause();
      try {
        nxt.currentTime = nextVideoClip.trimInSec || 0;
      } catch {
        // Ignore
      }
    }
  }, [nextVideoClip, liveTransition.nextOpacity, isPlaying]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!activeAudioClip?.mediaPath) {
      if (!el.paused) el.pause();
      return;
    }
    const desiredSrc = mediaUrl(activeAudioClip.mediaPath) || "";
    const targetTime = Math.max(
      0,
      playheadSec - activeAudioClip.startSec + activeAudioClip.trimInSec
    );
    el.muted = false;
    el.volume = Math.min(1, Math.max(0, activeAudioClip.volume ?? 1));

    if (el.dataset.src !== desiredSrc) {
      el.dataset.src = desiredSrc;
      el.src = desiredSrc;
      el.preload = "auto";
      const onReady = () => {
        try {
          if (Math.abs(el.currentTime - targetTime) > 0.25) {
            el.currentTime = targetTime;
          }
        } catch {
          // Ignore
        }
        if (isPlaying) {
          el.play().catch(() => {});
        }
      };
      el.addEventListener("canplay", onReady, { once: true });
      el.load();
      if (isPlaying) {
        el.play().catch(() => {});
      }
      return () => {
        el.removeEventListener("canplay", onReady);
      };
    }

    if (el.readyState >= 2 && Math.abs(el.currentTime - targetTime) > 0.5) {
      try {
        el.currentTime = targetTime;
      } catch {
        // Ignore
      }
    }
    if (isPlaying && el.paused && el.readyState >= 2) {
      el.play().catch(() => {});
    } else if (!isPlaying && !el.paused) {
      el.pause();
    }
  }, [activeAudioClip, playheadSec, isPlaying]);

  // Warn before accidentally leaving unsaved timeline edits
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // Pro NLE Keyboard Shortcuts (Space, J/K/L, Arrows, V, C, S, M, Cmd+Z, Cmd+S)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && shortcutsOpen) {
        setShortcutsOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSave();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === "k") {
        setIsPlaying(false);
        setPlaybackRate(1);
      } else if (e.key.toLowerCase() === "l") {
        setIsPlaying(true);
        setPlaybackRate((r) => (r >= 2 ? 1 : r + 0.5));
      } else if (e.key.toLowerCase() === "j") {
        setIsPlaying(false);
        setPlayheadSec((p) => Math.max(0, p - 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        setPlayheadSec((p) => Math.max(0, Number((p - 1 / 24).toFixed(3))));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        setPlayheadSec((p) =>
          Math.min(totalDuration, Number((p + 1 / 24).toFixed(3)))
        );
      } else if (e.key.toLowerCase() === "v") {
        setTool("select");
      } else if (e.key.toLowerCase() === "c") {
        setTool("razor");
      } else if (e.key.toLowerCase() === "s") {
        setSnapEnabled((s) => !s);
      } else if (e.key.toLowerCase() === "m") {
        addMarkerAtPlayhead();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalDuration, undoStack, redoStack, timeline, playheadSec, shortcutsOpen]);

  const copyYoutubeChapters = () => {
    const markers = [...(timeline.markers || [])].sort((a, b) => a.timeSec - b.timeSec);
    const items =
      markers.length > 0
        ? markers.map((m) => ({ timeSec: m.timeSec, label: m.label }))
        : timeline.clips
            .filter((c) => c.type === "video")
            .sort((a, b) => a.startSec - b.startSec)
            .slice(0, 25)
            .map((c) => ({ timeSec: c.startSec, label: c.name }));
    const fmt = (sec: number) => {
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    };
    const text =
      items.length > 0
        ? items.map((it) => `${fmt(it.timeSec)} ${it.label}`).join("\n")
        : "00:00 Opening";
    navigator.clipboard.writeText(text);
    setChaptersCopied(true);
    setTimeout(() => setChaptersCopied(false), 1800);
  };

  const updateClip = (clipId: string, patch: Partial<TimelineClip>, record = true) => {
    mutateTimeline(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
      }),
      record
    );
  };

  const addMarkerAtPlayhead = () => {
    const label = `Marker ${((timeline.markers || []).length + 1)}`;
    mutateTimeline((prev) => ({
      ...prev,
      markers: [
        ...(prev.markers || []),
        { id: uuidv4(), timeSec: Number(playheadSec.toFixed(2)), label, color: "#c84b31" },
      ],
    }));
  };

  const handleImportMedia = async (file: File) => {
    setUploadingMedia(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/projects/${bundle.project.id}/media-upload`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setImportedAssets((prev) => [
        { id: uuidv4(), ...data.asset },
        ...prev,
      ]);
      setBinTab("imports");
    } finally {
      setUploadingMedia(false);
    }
  };

  const insertClipAtPlayhead = (opts: {
    name: string;
    type: "video" | "audio";
    trackId: string;
    mediaPath: string;
    proxyPath?: string;
    thumbnailPath?: string;
    durationSec: number;
    shotId?: string;
  }) => {
    const newClip: TimelineClip = {
      id: uuidv4(),
      trackId: opts.trackId,
      type: opts.type,
      name: opts.name,
      mediaPath: opts.mediaPath,
      proxyPath: opts.proxyPath || opts.mediaPath,
      thumbnailPath: opts.thumbnailPath,
      shotId: opts.shotId,
      startSec: Number(playheadSec.toFixed(2)),
      durationSec: opts.durationSec,
      trimInSec: 0,
      trimOutSec: opts.durationSec,
      sourceDurationSec: opts.durationSec,
      volume: opts.type === "audio" ? 0.85 : 0.4,
      opacity: 1,
      fadeInSec: 0.25,
      fadeOutSec: 0.25,
      transitionIn: "cross_dissolve",
      transitionOut: "cross_dissolve",
      speed: 1,
    };
    mutateTimeline((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
    setSelectedClipId(newClip.id);
  };

  const handleDuplicateSelected = () => {
    if (!selectedClip) return;
    const copy: TimelineClip = {
      ...selectedClip,
      id: uuidv4(),
      name: `${selectedClip.name} (Copy)`,
      startSec: Number((selectedClip.startSec + selectedClip.durationSec).toFixed(2)),
    };
    mutateTimeline((prev) => ({ ...prev, clips: [...prev.clips, copy] }));
    setSelectedClipId(copy.id);
  };

  const applyGradeToAllVideo = (grade: ClipColorGrade) => {
    mutateTimeline((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.type === "video" ? { ...c, colorGrade: { ...grade } } : c
      ),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveTimeline(timeline);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSplitSelected = () => {
    if (!selectedClipId) return;
    mutateTimeline((prev) => splitClipAtTime(prev, selectedClipId, playheadSec));
  };

  const handleRippleDelete = () => {
    if (!selectedClipId) return;
    mutateTimeline((prev) => rippleDeleteClip(prev, selectedClipId));
    setSelectedClipId(null);
  };

  const handleDeleteSimple = () => {
    if (!selectedClipId) return;
    mutateTimeline((prev) => ({
      ...prev,
      clips: prev.clips.filter((c) => c.id !== selectedClipId),
    }));
    setSelectedClipId(null);
  };

  const handleAddSubtitle = () => {
    const subTrack = timeline.tracks.find((t) => t.type === "subtitle");
    if (!subTrack) return;
    const newClip: TimelineClip = {
      id: uuidv4(),
      trackId: subTrack.id,
      type: "subtitle",
      name: "Subtitle",
      speakerName: "NARRATOR",
      subtitleText: "New subtitle line...",
      startSec: Number(playheadSec.toFixed(2)),
      durationSec: 2.5,
      trimInSec: 0,
      trimOutSec: 2.5,
      sourceDurationSec: 2.5,
      volume: 1,
      opacity: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      speed: 1,
    };
    mutateTimeline((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
    setSelectedClipId(newClip.id);
  };

  const startClipDrag = (
    e: React.MouseEvent,
    clip: TimelineClip,
    mode: "move" | "trim-left" | "trim-right"
  ) => {
    const track = timeline.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    e.stopPropagation();

    if (tool === "razor" && mode === "move") {
      const rect = e.currentTarget.getBoundingClientRect();
      const offsetPx = e.clientX - rect.left;
      const cutSec = clip.startSec + offsetPx / pxPerSec;
      mutateTimeline((prev) => splitClipAtTime(prev, clip.id, cutSec));
      return;
    }

    setSelectedClipId(clip.id);
    setUndoStack((u) => [...u.slice(-29), timeline]);
    setRedoStack([]);
    const startX = e.clientX;
    const origStart = clip.startSec;
    const origDur = clip.durationSec;
    const origTrimIn = clip.trimInSec;

    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (mode === "move") {
        let proposed = Math.max(0, origStart + deltaSec);
        if (snapEnabled) {
          proposed = snapTime(proposed, timeline, clip.id, playheadSec);
        }
        updateClip(clip.id, { startSec: Number(proposed.toFixed(3)) }, false);
      } else if (mode === "trim-right") {
        const nextDur = Math.max(
          0.3,
          Math.min(clip.sourceDurationSec - origTrimIn, origDur + deltaSec)
        );
        updateClip(
          clip.id,
          {
            durationSec: Number(nextDur.toFixed(3)),
            trimOutSec: Number((origTrimIn + nextDur).toFixed(3)),
          },
          false
        );
      } else if (mode === "trim-left") {
        const maxShift = origDur - 0.3;
        const shift = Math.max(-origTrimIn, Math.min(maxShift, deltaSec));
        updateClip(
          clip.id,
          {
            startSec: Math.max(0, Number((origStart + shift).toFixed(3))),
            trimInSec: Math.max(0, Number((origTrimIn + shift).toFixed(3))),
            durationSec: Math.max(0.3, Number((origDur - shift).toFixed(3))),
          },
          false
        );
      }
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleRulerScrub = (e: React.MouseEvent) => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const updateFromClientX = (clientX: number) => {
      const x = Math.max(0, clientX - rect.left);
      setPlayheadSec(Math.min(totalDuration, Number((x / pxPerSec).toFixed(3))));
    };
    updateFromClientX(e.clientX);
    const onMove = (ev: MouseEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const currentEpisode = bundle.episodes.find((e) => e.id === selectedEpisodeId);
  const timelineWidthPx = Math.max(960, Math.ceil((totalDuration + 8) * pxPerSec));
  const currentGrade = selectedClip?.colorGrade || COLOR_PRESETS.none.grade;

  return (
    <div className="space-y-4">
      <audio ref={audioRef} className="hidden" />

      {/* Top NLE Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Film className="h-4 w-4 text-[#C84B31]" />
          <select
            value={selectedEpisodeId}
            onChange={(e) => onSelectEpisode(e.target.value)}
            className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#161614]"
          >
            {bundle.episodes.map((ep) => (
              <option key={ep.id} value={ep.id}>
                Part {ep.episodeNumber}: {ep.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 border-l border-[#ECE9E2] pl-2.5">
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="rounded p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614] disabled:opacity-30"
              title="Undo (Cmd+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="rounded p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614] disabled:opacity-30"
              title="Redo (Cmd+Shift+Z)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="hidden font-mono text-[11px] text-[#8A877E] md:inline">
            {bundle.project.aspectRatio} · 24fps · {timeline.clips.length} clips
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
            title="Show NLE keyboard shortcuts"
          >
            <HelpCircle className="h-3.5 w-3.5" /> Shortcuts
          </button>
          <button
            type="button"
            onClick={copyYoutubeChapters}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#C84B31]"
            title="Copy YouTube chapter timestamps from timeline markers/clips"
          >
            <Copy className="h-3.5 w-3.5 text-[#C84B31]" />
            {chaptersCopied ? "Copied Chapters!" : "Copy YT Chapters"}
          </button>
          <button
            onClick={onAutoAssemble}
            className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
          >
            Auto-Assemble
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !dirty}
            className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : dirty ? "Save*" : "Saved"}
          </button>
          <button
            onClick={async () => {
              if (dirty) await handleSave();
              setExportOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Master MP4
          </button>
        </div>
      </div>

      {/* 3-PANE PRO STUDIO WORKSPACE: Media Bin | Program Monitor | Tabbed Inspector */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* LEFT PANE: Project Media Bin */}
        <aside className="flex h-[430px] flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white lg:col-span-3">
          <div className="flex items-center justify-between border-b border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setBinTab("shots")}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                  binTab === "shots"
                    ? "bg-white text-[#161614] shadow-xs"
                    : "text-[#5E5C55]"
                }`}
              >
                <FolderOpen className="h-3 w-3" />
                Shots ({episodeShots.length})
              </button>
              <button
                onClick={() => setBinTab("imports")}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                  binTab === "imports"
                    ? "bg-white text-[#161614] shadow-xs"
                    : "text-[#5E5C55]"
                }`}
              >
                <Music className="h-3 w-3" />
                Media ({importedAssets.length})
              </button>
            </div>
            <label
              className="flex cursor-pointer items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-semibold text-[#161614] hover:border-[#161614]"
              title="Import local MP4, MP3, WAV, or PNG into Media Bin"
            >
              <Upload className="h-3 w-3 text-[#C84B31]" />
              {uploadingMedia ? "..." : "Import"}
              <input
                type="file"
                accept=".mp4,.mov,.webm,.mp3,.wav,.m4a,.png,.jpg,.jpeg"
                className="hidden"
                disabled={uploadingMedia}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportMedia(f);
                }}
              />
            </label>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
            {binTab === "shots" ? (
              episodeShots.map((sh) => (
                <div
                  key={sh.id}
                  className="flex items-center gap-2 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-1.5"
                >
                  <div className="h-10 w-16 shrink-0 overflow-hidden rounded bg-[#161614]">
                    {sh.storyboardImagePath && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mediaUrl(sh.storyboardImagePath)}
                        alt={`Shot ${sh.shotNumber}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-[#161614]">
                      S{sh.shotNumber} · {sh.shotType}
                    </div>
                    <div className="font-mono text-[10px] text-[#8A877E]">
                      {sh.durationSec}s · {sh.cameraMove}
                    </div>
                  </div>
                  {sh.videoPath && (
                    <button
                      onClick={() =>
                        insertClipAtPlayhead({
                          name: `Shot ${sh.shotNumber} · ${sh.shotType}`,
                          type: "video",
                          trackId: "track_v2",
                          mediaPath: sh.videoPath!,
                          proxyPath: sh.proxyPath,
                          thumbnailPath: sh.storyboardImagePath,
                          durationSec: sh.durationSec,
                          shotId: sh.id,
                        })
                      }
                      className="rounded border border-[#E5E2DA] bg-white p-1 text-[#161614] hover:border-[#161614]"
                      title="Insert onto V2 at Playhead"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))
            ) : importedAssets.length === 0 ? (
              <div className="py-10 text-center text-[11px] text-[#8A877E]">
                Click <strong>Import</strong> to add custom music score (MP3/WAV), SFX, or B-roll clips.
              </div>
            ) : (
              importedAssets.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold text-[#161614]">
                      {a.name}
                    </div>
                    <div className="font-mono text-[10px] text-[#8A877E]">
                      {a.type.toUpperCase()} · {a.durationSec}s
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      insertClipAtPlayhead({
                        name: a.name,
                        type: a.type,
                        trackId: a.type === "audio" ? "track_a3" : "track_v2",
                        mediaPath: a.mediaPath,
                        proxyPath: a.proxyPath,
                        durationSec: a.durationSec,
                      })
                    }
                    className="rounded bg-[#161614] px-2 py-1 text-[10px] font-semibold text-white"
                  >
                    + Track
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* CENTER PANE: Cinema Program Monitor */}
        <section className="flex h-[430px] flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white lg:col-span-5">
          <div
            ref={monitorRef}
            className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#0B0B0C]"
          >
            {activeVideoClip ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  className="h-full w-full object-contain transition-[filter] duration-150"
                  style={{
                    opacity: liveTransition.videoOpacity,
                    filter: buildCssFilter(activeVideoClip.colorGrade),
                  }}
                />
                {/* Secondary preloaded video deck for silky zero-flash optical cross-dissolves */}
                <video
                  ref={nextVideoRef}
                  playsInline
                  muted
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  style={{
                    opacity: liveTransition.nextOpacity,
                    filter: buildCssFilter(nextVideoClip?.colorGrade),
                  }}
                />
                {liveTransition.whiteOverlay > 0.005 && (
                  <div
                    className="pointer-events-none absolute inset-0 bg-white"
                    style={{ opacity: liveTransition.whiteOverlay }}
                  />
                )}
              </>
            ) : (
              <div className="text-center text-xs text-neutral-500">
                {timeline.clips.length === 0
                  ? 'Timeline empty — click "Auto-Assemble" above.'
                  : "Black Frame"}
              </div>
            )}

            {/* Live Vignette Overlay when enabled */}
            {activeVideoClip?.colorGrade?.vignette && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle, rgba(0,0,0,0) 56%, rgba(0,0,0,0.58) 100%)",
                }}
              />
            )}

            {/* Rule-of-Thirds & Safe-Title Guides */}
            {showGuides && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                <div className="absolute inset-[8%] border border-dashed border-amber-400/40" />
              </div>
            )}

            {/* Live Draggable Broadcast TV Subtitle Overlay (default bottom edge: 50%, 93%) */}
            {(activeTranslatedText || activeSubtitle?.subtitleText) && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const mon = monitorRef.current;
                  if (!mon || !activeSubtitle) return;
                  setSelectedClipId(activeSubtitle.id);
                  setIsDraggingSub(true);
                  const rect = mon.getBoundingClientRect();
                  const subId = activeSubtitle.id;
                  const onMove = (ev: PointerEvent) => {
                    const nx = Math.round(
                      Math.max(15, Math.min(85, ((ev.clientX - rect.left) / rect.width) * 100))
                    );
                    const ny = Math.round(
                      Math.max(8, Math.min(96, ((ev.clientY - rect.top) / rect.height) * 100))
                    );
                    updateClip(subId, { subtitleX: nx, subtitleY: ny });
                  };
                  const onUp = () => {
                    setIsDraggingSub(false);
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
                title="Drag subtitle to reposition anywhere on screen"
                className={`group absolute z-10 flex w-[84%] -translate-x-1/2 -translate-y-1/2 select-none justify-center px-3 ${
                  isDraggingSub ? "cursor-grabbing" : "cursor-grab"
                }`}
                style={{
                  left: `${activeSubtitle?.subtitleX ?? 50}%`,
                  top: `${activeSubtitle?.subtitleY ?? 93}%`,
                }}
              >
                <p
                  dir={selectedLang === "ar" ? "rtl" : "ltr"}
                  className={
                    captionStyle === "viral_yellow"
                      ? "line-clamp-2 rounded px-2 py-0.5 text-center font-sans text-[15px] font-black uppercase tracking-wide text-yellow-300 transition sm:text-[18px]"
                      : captionStyle === "tolkien_gold"
                        ? "line-clamp-2 rounded px-2 py-0.5 text-center font-editorial text-[15px] tracking-wider text-amber-200 transition sm:text-[18px]"
                        : captionStyle === "bold_box"
                          ? "line-clamp-2 rounded bg-black/85 px-3 py-1 text-center font-sans text-[13px] font-bold text-white shadow-lg sm:text-[15px]"
                          : "line-clamp-2 rounded px-1.5 py-0.5 text-center font-sans text-[13px] font-semibold leading-snug tracking-[0.015em] text-white transition group-hover:ring-1 group-hover:ring-amber-300/60 sm:text-[15px]"
                  }
                  style={{
                    textShadow:
                      "0 2px 5px rgba(0,0,0,0.98), 0 0 10px rgba(0,0,0,0.9), 1.2px 1.2px 0 #000, -1.2px -1.2px 0 #000, 1.2px -1.2px 0 #000, -1.2px 1.2px 0 #000",
                  }}
                >
                  {!activeTranslatedText &&
                    activeSubtitle?.speakerName &&
                    activeSubtitle.speakerName !== "Narrator" && (
                      <span className="mr-1.5 text-[12px] font-bold uppercase tracking-wider text-amber-300">
                        {activeSubtitle.speakerName}:
                      </span>
                    )}
                  {activeTranslatedText || activeSubtitle?.subtitleText}
                </p>
                {isDraggingSub && activeSubtitle && (
                  <span className="pointer-events-none absolute -top-6 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                    X {activeSubtitle.subtitleX ?? 50}% · Y {activeSubtitle.subtitleY ?? 93}%
                  </span>
                )}
              </div>
            )}

            {/* Live Subscribe & Shop CTA Overlays (for future video exports + live preview) */}
            {(() => {
              const cta = timeline.ctaOverlay;
              if (!cta || (!cta.subscribeEnabled && !cta.shopEnabled)) return null;
              const interval = Math.max(60, cta.intervalSec || 480);
              const inWindow =
                previewCtaNow ||
                (playheadSec >= 90 && playheadSec <= 97) ||
                (playheadSec > 180 && playheadSec % interval < 7);
              if (!inWindow) return null;
              return (
                <div className="pointer-events-none absolute bottom-12 left-3 z-20 flex flex-col gap-1.5">
                  {cta.subscribeEnabled && (
                    <div className="flex items-center gap-2 rounded-full border border-white/20 bg-[#C84B31]/95 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg backdrop-blur-xs">
                      <Bell className="h-3.5 w-3.5" />
                      <span>{cta.subscribeLabel || "Subscribe · Chronicles of Arda"}</span>
                    </div>
                  )}
                  {cta.shopEnabled && (
                    <div className="flex items-center gap-2 rounded-full border border-amber-300/40 bg-[#161614]/90 px-3 py-1.5 text-[11px] font-semibold text-amber-200 shadow-lg backdrop-blur-xs">
                      <ShoppingBag className="h-3.5 w-3.5 text-amber-300" />
                      <span>{cta.shopLabel || "Shop Official Merch"}</span>
                      {cta.shopUrl && (
                        <span className="font-mono text-[10px] text-white/80">
                          · {cta.shopUrl}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* CapCut-Style 9:16 Vertical Shorts Safe-Zone Overlay */}
            {shortsSafeZone && (
              <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[31.6%] -translate-x-1/2 border-x-2 border-dashed border-amber-400/80 bg-amber-400/5">
                <div className="absolute top-1 left-1/2 -translate-x-1/2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                  9:16 SHORTS SAFE
                </div>
              </div>
            )}

            {/* CapCut Creator Quick Bar (Caption Styles, Speed Ramp, 9:16 Safe Zone) */}
            <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-[10px] text-neutral-100 backdrop-blur-xs">
              <select
                value={captionStyle}
                onChange={(e) => setCaptionStyle(e.target.value as typeof captionStyle)}
                title="CapCut Styled Captions"
                className="cursor-pointer bg-transparent text-[10px] font-medium text-amber-200 outline-none"
              >
                <option value="cinema" className="bg-[#161614] text-white">CC: Cinema</option>
                <option value="viral_yellow" className="bg-[#161614] text-yellow-300">CC: Viral Pop</option>
                <option value="tolkien_gold" className="bg-[#161614] text-amber-200">CC: Tolkien Gold</option>
                <option value="bold_box" className="bg-[#161614] text-white">CC: Bold Box</option>
              </select>
              <span className="text-white/30">|</span>
              <select
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                title="Speed Ramp Preview"
                className="cursor-pointer bg-transparent font-mono text-[10px] text-white outline-none"
              >
                <option value={0.5} className="bg-[#161614]">0.5x</option>
                <option value={1} className="bg-[#161614]">1.0x</option>
                <option value={1.25} className="bg-[#161614]">1.25x</option>
                <option value={1.5} className="bg-[#161614]">1.5x</option>
              </select>
              <span className="text-white/30">|</span>
              <button
                onClick={() => setShortsSafeZone((v) => !v)}
                className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                  shortsSafeZone ? "bg-[#C84B31] text-white" : "text-neutral-300 hover:text-white"
                }`}
                title="Toggle 9:16 Shorts / Reels / TikTok Safe-Zone Frame"
              >
                9:16
              </button>
            </div>

            {/* Live Language & Narrator Switcher (Audio + Subtitles) */}
            <div className="absolute left-2.5 top-2.5 z-20 flex items-center gap-1.5 rounded bg-black/70 px-2 py-1 text-[10px] text-neutral-100 backdrop-blur-xs">
              <Globe className="h-3 w-3 text-amber-300" />
              <select
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value)}
                title="Switch live narrator voice & subtitle language"
                className="max-w-[190px] cursor-pointer bg-transparent text-[10px] font-medium text-white outline-none"
              >
                {langTracks.map((tr) => (
                  <option key={tr.code} value={tr.code} className="bg-[#161614] text-white">
                    {tr.label}
                    {tr.hasAudio ? " 🔊" : " CC"}
                  </option>
                ))}
              </select>
            </div>
            <audio ref={langAudioRef} className="hidden" />

            <button
              onClick={() => setShowGuides((g) => !g)}
              className={`absolute right-2.5 top-2.5 rounded px-2 py-1 text-[10px] font-medium ${
                showGuides
                  ? "bg-amber-500 text-black"
                  : "bg-black/60 text-neutral-300 hover:bg-black/80"
              }`}
              title="Toggle Rule-of-Thirds & Title-Safe Guides"
            >
              <Grid className="inline h-3 w-3" /> Guides
            </button>
          </div>

          {/* Pro Transport Bar (Frame Step + J/K/L Shuttle) */}
          <div className="flex items-center justify-between border-t border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2">
            <div className="font-mono text-xs font-semibold text-[#161614]">
              {formatTimecode(playheadSec)}{" "}
              <span className="font-normal text-[#8A877E]">
                / {formatTimecode(totalDuration)}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={jumpToPrevScene}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
                title="Previous scene"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() =>
                  setPlayheadSec((p) => Math.max(0, Number((p - 1 / 24).toFixed(3))))
                }
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
                title="Step back 1 frame (←)"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => {
                  const nextPlaying = !isPlaying;
                  if (nextPlaying && audioRef.current && activeAudioClip?.mediaPath) {
                    const el = audioRef.current;
                    const desiredSrc = mediaUrl(activeAudioClip.mediaPath) || "";
                    if (el.dataset.src !== desiredSrc) {
                      el.dataset.src = desiredSrc;
                      el.src = desiredSrc;
                    }
                    el.muted = false;
                    el.volume = Math.min(1, Math.max(0, activeAudioClip.volume ?? 1));
                    el.play().catch(() => {});
                  }
                  setIsPlaying(nextPlaying);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#161614] text-white hover:bg-[#2E2E2B]"
                title="Play / Pause (Space / K)"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5 pl-0.5" />
                )}
              </button>
              <button
                onClick={() =>
                  setPlayheadSec((p) =>
                    Math.min(totalDuration, Number((p + 1 / 24).toFixed(3)))
                  )
                }
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
                title="Step forward 1 frame (→)"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={jumpToNextScene}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
                title="Next scene"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="font-mono text-[10px] text-[#8A877E]">
              {playbackRate}x · J/K/L
            </span>
          </div>
        </section>

        {/* RIGHT PANE: Tabbed Pro Inspector (Clip · Color · Audio) */}
        <aside className="flex h-[430px] flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white lg:col-span-4">
          <div className="flex items-center gap-1 border-b border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            {(
              [
                ["clip", "Clip & Cut", Sliders],
                ["color", "Color", Palette],
                ["audio", "Audio", Volume2],
                ["overlays", "Overlays", Bell],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setInspectorTab(id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition ${
                  inspectorTab === id
                    ? "bg-white text-[#161614] shadow-xs"
                    : "text-[#5E5C55] hover:text-[#161614]"
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 text-xs">
            {/* CLIP TAB */}
            {inspectorTab === "clip" &&
              (!selectedClip ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-[#8A877E]">
                  Click any clip on the timeline to edit timing, transitions, speed, or subtitles.
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      Clip Name
                    </label>
                    <input
                      type="text"
                      value={selectedClip.name}
                      onChange={(e) =>
                        updateClip(selectedClip.id, { name: e.target.value })
                      }
                      className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[#161614]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] text-[#5E5C55]">
                        Start (s)
                      </label>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        value={selectedClip.startSec}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            startSec: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 font-mono text-[#161614]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-[#5E5C55]">
                        Duration (s)
                      </label>
                      <input
                        type="number"
                        step={0.1}
                        min={0.3}
                        value={selectedClip.durationSec}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            durationSec: Math.max(0.3, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 font-mono text-[#161614]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-[#5E5C55]">
                        Speed
                      </label>
                      <select
                        value={selectedClip.speed || 1}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            speed: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-1.5 py-1 font-mono text-[#161614]"
                      >
                        <option value={0.5}>0.5x</option>
                        <option value={0.75}>0.75x</option>
                        <option value={1}>1.0x</option>
                        <option value={1.25}>1.25x</option>
                        <option value={1.5}>1.5x</option>
                        <option value={2}>2.0x</option>
                      </select>
                    </div>
                  </div>

                  {selectedClip.type === "subtitle" ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={selectedClip.speakerName || ""}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            speakerName: e.target.value,
                          })
                        }
                        placeholder="Speaker"
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[#161614]"
                      />
                      <textarea
                        rows={3}
                        value={selectedClip.subtitleText || ""}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            subtitleText: e.target.value,
                          })
                        }
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-[#161614]"
                      />
                      <div className="space-y-1.5 rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2">
                        <div className="flex items-center justify-between text-[10px] font-medium text-[#5E5C55]">
                          <span>Position (or drag on video)</span>
                          <span className="font-mono text-[#161614]">
                            X {selectedClip.subtitleX ?? 50}% · Y {selectedClip.subtitleY ?? 93}%
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-[10px] text-[#5E5C55]">
                            Horizontal (X)
                            <input
                              type="range"
                              min={15}
                              max={85}
                              value={selectedClip.subtitleX ?? 50}
                              onChange={(e) =>
                                updateClip(selectedClip.id, {
                                  subtitleX: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full accent-[#C84B31]"
                            />
                          </label>
                          <label className="block text-[10px] text-[#5E5C55]">
                            Vertical (Y)
                            <input
                              type="range"
                              min={8}
                              max={96}
                              value={selectedClip.subtitleY ?? 93}
                              onChange={(e) =>
                                updateClip(selectedClip.id, {
                                  subtitleY: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full accent-[#C84B31]"
                            />
                          </label>
                        </div>
                        <div className="flex gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              mutateTimeline((prev) => ({
                                ...prev,
                                clips: prev.clips.map((c) =>
                                  c.type === "subtitle"
                                    ? { ...c, subtitleX: 50, subtitleY: 93 }
                                    : c
                                ),
                              }))
                            }
                            className="flex-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                          >
                            All to Bottom
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const tx = selectedClip.subtitleX ?? 50;
                              const ty = selectedClip.subtitleY ?? 93;
                              mutateTimeline((prev) => ({
                                ...prev,
                                clips: prev.clips.map((c) =>
                                  c.type === "subtitle"
                                    ? { ...c, subtitleX: tx, subtitleY: ty }
                                    : c
                                ),
                              }));
                            }}
                            className="flex-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                          >
                            Apply to All Subs
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-[#5E5C55]">
                          Transition In
                        </label>
                        <select
                          value={selectedClip.transitionIn || "cross_dissolve"}
                          onChange={(e) =>
                            updateClip(selectedClip.id, {
                              transitionIn: e.target.value as TransitionType,
                            })
                          }
                          className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 text-[11px] text-[#161614]"
                        >
                          <option value="cut">Hard Cut</option>
                          <option value="cross_dissolve">Cross Dissolve</option>
                          <option value="fade_black">Fade from Black</option>
                          <option value="dip_white">Dip from White</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-[#5E5C55]">
                          Transition Out
                        </label>
                        <select
                          value={selectedClip.transitionOut || "cross_dissolve"}
                          onChange={(e) =>
                            updateClip(selectedClip.id, {
                              transitionOut: e.target.value as TransitionType,
                            })
                          }
                          className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 text-[11px] text-[#161614]"
                        >
                          <option value="cut">Hard Cut</option>
                          <option value="cross_dissolve">Cross Dissolve</option>
                          <option value="fade_black">Fade to Black</option>
                          <option value="dip_white">Dip to White</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 border-t border-[#F0EEE8] pt-3">
                    <button
                      onClick={handleSplitSelected}
                      className="flex flex-1 items-center justify-center gap-1 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1.5 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                    >
                      <Scissors className="h-3 w-3" />
                      Split
                    </button>
                    <button
                      onClick={handleDuplicateSelected}
                      className="flex items-center gap-1 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1.5 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                    >
                      <Copy className="h-3 w-3" />
                      Dup
                    </button>
                    <button
                      onClick={handleRippleDelete}
                      className="flex items-center gap-1 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1.5 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Ripple
                    </button>
                    <button
                      onClick={handleDeleteSimple}
                      className="rounded border border-[#E7B7AE] bg-[#FDF2F0] px-2 py-1.5 text-[11px] font-medium text-[#9E2A1C]"
                    >
                      Del
                    </button>
                  </div>
                </div>
              ))}

            {/* COLOR GRADE TAB */}
            {inspectorTab === "color" &&
              (!selectedClip || selectedClip.type !== "video" ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-[#8A877E]">
                  Select a video clip on V1 or V2 to apply Film Look LUTs and real-time color grading.
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                      Cinema Film Look LUTs
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(COLOR_PRESETS).map(([key, item]) => (
                        <button
                          key={key}
                          onClick={() =>
                            updateClip(selectedClip.id, {
                              colorGrade: { ...item.grade },
                            })
                          }
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                            currentGrade.preset === key
                              ? "border-[#161614] bg-[#161614] text-white"
                              : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#161614]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(
                    [
                      ["exposure", "Exposure", -0.4, 0.4, 0.02],
                      ["contrast", "Contrast", 0.6, 1.6, 0.04],
                      ["saturation", "Saturation", 0, 1.8, 0.05],
                      ["warmth", "Color Temp (Warmth)", -0.8, 0.8, 0.05],
                    ] as const
                  ).map(([field, label, min, max, step]) => (
                    <div key={field}>
                      <div className="mb-0.5 flex justify-between text-[11px] text-[#5E5C55]">
                        <span>{label}</span>
                        <span className="font-mono">
                          {Number(currentGrade[field]).toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={currentGrade[field]}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            colorGrade: {
                              ...currentGrade,
                              [field]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full accent-[#161614]"
                      />
                    </div>
                  ))}

                  <div className="flex items-center justify-between pt-1">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#161614]">
                      <input
                        type="checkbox"
                        checked={currentGrade.vignette}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            colorGrade: {
                              ...currentGrade,
                              vignette: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#161614]"
                      />
                      35mm Lens Vignette
                    </label>
                    <button
                      onClick={() => applyGradeToAllVideo(currentGrade)}
                      className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#161614]"
                    >
                      Apply to All Clips
                    </button>
                  </div>
                </div>
              ))}

            {/* AUDIO MIXER TAB */}
            {inspectorTab === "audio" && (
              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]">
                  <span>Auto-Duck Music under Dialogue</span>
                  <input
                    type="checkbox"
                    checked={Boolean(timeline.autoDuckMusic)}
                    onChange={(e) =>
                      mutateTimeline((prev) => ({
                        ...prev,
                        autoDuckMusic: e.target.checked,
                      }))
                    }
                    className="accent-[#161614]"
                  />
                </label>

                <div className="space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                    Track Volume Faders
                  </div>
                  {timeline.tracks
                    .filter((t) => t.type !== "subtitle")
                    .map((tr) => (
                      <div key={tr.id} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] text-[#5E5C55]">
                          <span>{tr.name}</span>
                          <span className="font-mono">
                            {Math.round(tr.volume * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={tr.volume}
                          onChange={(e) =>
                            mutateTimeline((prev) => ({
                              ...prev,
                              tracks: prev.tracks.map((t) =>
                                t.id === tr.id
                                  ? { ...t, volume: Number(e.target.value) }
                                  : t
                              ),
                            }))
                          }
                          className="w-full accent-[#161614]"
                        />
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* SUBSCRIBE & SHOP OVERLAYS TAB */}
            {inspectorTab === "overlays" && (() => {
              const cta = timeline.ctaOverlay || {
                subscribeEnabled: true,
                subscribeLabel: "Subscribe · Chronicles of Arda",
                shopEnabled: false,
                shopLabel: "Shop Official Merch & Art",
                shopUrl: "chroniclesofarda.shop",
                intervalSec: 480,
              };
              const setCta = (patch: Partial<typeof cta>) =>
                mutateTimeline((prev) => ({
                  ...prev,
                  ctaOverlay: { ...cta, ...patch },
                }));
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
                    <span className="text-[11px] font-semibold text-[#161614]">
                      Preview Overlays on Monitor
                    </span>
                    <input
                      type="checkbox"
                      checked={previewCtaNow}
                      onChange={(e) => setPreviewCtaNow(e.target.checked)}
                      className="accent-[#C84B31]"
                    />
                  </div>

                  <div className="space-y-2 rounded-lg border border-[#ECE9E2] bg-white p-2.5">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#161614]">
                      <span className="flex items-center gap-1.5">
                        <Bell className="h-3.5 w-3.5 text-[#C84B31]" />
                        Subscribe CTA Pill
                      </span>
                      <input
                        type="checkbox"
                        checked={cta.subscribeEnabled}
                        onChange={(e) => setCta({ subscribeEnabled: e.target.checked })}
                        className="accent-[#C84B31]"
                      />
                    </label>
                    <input
                      type="text"
                      value={cta.subscribeLabel}
                      onChange={(e) => setCta({ subscribeLabel: e.target.value })}
                      placeholder="Subscribe · Chronicles of Arda"
                      className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] text-[#161614]"
                    />
                  </div>

                  <div className="space-y-2 rounded-lg border border-[#ECE9E2] bg-white p-2.5">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#161614]">
                      <span className="flex items-center gap-1.5">
                        <ShoppingBag className="h-3.5 w-3.5 text-amber-600" />
                        Merch & Shop CTA Pill
                      </span>
                      <input
                        type="checkbox"
                        checked={cta.shopEnabled}
                        onChange={(e) => setCta({ shopEnabled: e.target.checked })}
                        className="accent-[#161614]"
                      />
                    </label>
                    <input
                      type="text"
                      value={cta.shopLabel}
                      onChange={(e) => setCta({ shopLabel: e.target.value })}
                      placeholder="Shop Official Merch & Art"
                      className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] text-[#161614]"
                    />
                    <input
                      type="text"
                      value={cta.shopUrl}
                      onChange={(e) => setCta({ shopUrl: e.target.value })}
                      placeholder="chroniclesofarda.shop"
                      className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-[11px] text-[#161614]"
                    />
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11px] text-[#5E5C55]">
                      <span>Repeat Cadence (7s pop-in)</span>
                      <span className="font-mono">Every {Math.round(cta.intervalSec / 60)} min</span>
                    </div>
                    <input
                      type="range"
                      min={180}
                      max={900}
                      step={60}
                      value={cta.intervalSec}
                      onChange={(e) => setCta({ intervalSec: Number(e.target.value) })}
                      className="w-full accent-[#161614]"
                    />
                  </div>
                </div>
              );
            })()}
          </div>
        </aside>
      </div>

      {/* LOWER DECK: Multi-Track Cinema Timeline */}
      <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
        {/* NLE Tool Strip + Chapter Markers Jump Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setTool("select")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                tool === "select"
                  ? "bg-[#161614] text-white"
                  : "border border-[#E5E2DA] bg-white text-[#5E5C55]"
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              Select (V)
            </button>
            <button
              onClick={() => setTool("razor")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                tool === "razor"
                  ? "bg-[#C84B31] text-white"
                  : "border border-[#E5E2DA] bg-white text-[#5E5C55]"
              }`}
            >
              <Scissors className="h-3.5 w-3.5" />
              Razor (C)
            </button>
            <button
              onClick={() => setTool("hand")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                tool === "hand"
                  ? "bg-[#161614] text-white"
                  : "border border-[#E5E2DA] bg-white text-[#5E5C55]"
              }`}
              title="Drag with mouse anywhere on timeline to pan fast (or use Mouse Wheel / Middle-Click Drag)"
            >
              <Hand className="h-3.5 w-3.5" />
              Pan (H)
            </button>
            <button
              onClick={() => setSnapEnabled((s) => !s)}
              className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                snapEnabled
                  ? "border-[#161614] bg-white text-[#161614]"
                  : "border-[#E5E2DA] bg-[#FAF9F6] text-[#8A877E]"
              }`}
            >
              <Magnet className="h-3.5 w-3.5" />
              Snap {snapEnabled ? "ON" : "OFF"}
            </button>
            <button
              onClick={addMarkerAtPlayhead}
              className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:border-[#161614]"
              title="Add Chapter/Scene Marker at Playhead (M)"
            >
              <Flag className="h-3 w-3 text-[#C84B31]" />
              Marker (M)
            </button>
            <button
              onClick={handleAddSubtitle}
              className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <Plus className="h-3.5 w-3.5" />
              Subtitle
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#8A877E]">
            <ZoomOut className="h-3.5 w-3.5" />
            <input
              type="range"
              min={2}
              max={160}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-28 accent-[#161614]"
              title="Zoom timeline (or Cmd/Ctrl + Mouse Wheel)"
            />
            <ZoomIn className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Interactive Minimap Navigator Bar (Click or Drag to jump anywhere fast) */}
        <div className="flex items-center gap-3 border-b border-[#E5E2DA] bg-[#F6F5F1] px-3 py-1.5">
          <span className="w-44 shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
            Navigator · {formatTimecode(totalDuration)}
          </span>
          <div
            ref={minimapRef}
            onMouseDown={(e) => {
              const el = minimapRef.current;
              const scroller = timelineScrollRef.current;
              if (!el || !scroller) return;
              const jumpToClientX = (clientX: number) => {
                const rect = el.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
                const targetScroll = ratio * timelineWidthPx - scroller.clientWidth / 2;
                scroller.scrollLeft = Math.max(0, targetScroll);
                setScrollLeftPx(scroller.scrollLeft);
              };
              jumpToClientX(e.clientX);
              const onMove = (ev: MouseEvent) => jumpToClientX(ev.clientX);
              const onUp = () => {
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("mouseup", onUp);
              };
              window.addEventListener("mousemove", onMove);
              window.addEventListener("mouseup", onUp);
            }}
            className="relative h-5 flex-1 cursor-pointer overflow-hidden rounded border border-[#DDD9CE] bg-white"
            title="Click or drag to jump to any part of the movie instantly"
          >
            {/* Chapter marker ticks */}
            {(timeline.markers || []).map((mk) => (
              <div
                key={mk.id}
                style={{
                  left: `${(mk.timeSec / Math.max(1, totalDuration)) * 100}%`,
                }}
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#C84B31]/65"
              />
            ))}
            {/* Playhead indicator */}
            <div
              style={{
                left: `${(playheadSec / Math.max(1, totalDuration)) * 100}%`,
              }}
              className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-[#161614]"
            />
            {/* Current visible viewport window */}
            <div
              style={{
                left: `${(scrollLeftPx / Math.max(1, timelineWidthPx)) * 100}%`,
                width: `${Math.max(
                  3,
                  Math.min(100, (viewportWidthPx / Math.max(1, timelineWidthPx)) * 100)
                )}%`,
              }}
              className="pointer-events-none absolute inset-y-0 z-10 rounded-xs border border-[#161614]/60 bg-[#161614]/12"
            />
          </div>
          <span className="hidden font-mono text-[10px] text-[#8A877E] xl:inline">
            Drag Pan (H) · Wheel Scroll
          </span>
        </div>

        {/* Tracks + Scrollable Timeline Grid */}
        <div className="flex">
          {/* Track Headers */}
          <div className="w-48 shrink-0 border-r border-[#E5E2DA] bg-[#FAF9F6]">
            <div className="flex h-9 items-center border-b border-[#E5E2DA] px-3 font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
              Tracks ({timeline.tracks.length})
            </div>
            {timeline.tracks.map((tr) => (
              <div
                key={tr.id}
                className="flex h-13 items-center justify-between border-b border-[#ECE9E2] px-3"
              >
                <div className="min-w-0 truncate text-xs font-medium text-[#161614]">
                  {tr.name}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      mutateTimeline((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id === tr.id ? { ...t, muted: !t.muted } : t
                        ),
                      }))
                    }
                    className={`rounded p-1 ${
                      tr.muted
                        ? "bg-[#FDF2F0] text-[#C84B31]"
                        : "text-[#8A877E] hover:bg-[#EFECE6]"
                    }`}
                  >
                    {tr.muted ? (
                      <VolumeX className="h-3 w-3" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                  <button
                    onClick={() =>
                      mutateTimeline((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id === tr.id ? { ...t, solo: !t.solo } : t
                        ),
                      }))
                    }
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      tr.solo
                        ? "bg-[#161614] text-white"
                        : "text-[#8A877E] hover:bg-[#EFECE6]"
                    }`}
                  >
                    S
                  </button>
                  <button
                    onClick={() =>
                      mutateTimeline((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id === tr.id ? { ...t, locked: !t.locked } : t
                        ),
                      }))
                    }
                    className={`rounded p-1 ${
                      tr.locked
                        ? "bg-[#EFECE6] text-[#161614]"
                        : "text-[#8A877E] hover:bg-[#EFECE6]"
                    }`}
                  >
                    {tr.locked ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <Unlock className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Scrollable Clip Lanes (Supports Hand-Pan drag, Middle-Mouse drag, and Mouse-Wheel horizontal scroll) */}
          <div
            ref={timelineScrollRef}
            onScroll={(e) => {
              setScrollLeftPx(e.currentTarget.scrollLeft);
              setViewportWidthPx(e.currentTarget.clientWidth);
            }}
            onWheel={(e) => {
              const el = timelineScrollRef.current;
              if (!el) return;
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setPxPerSec((prev) =>
                  Math.max(2, Math.min(160, Math.round(prev * (e.deltaY < 0 ? 1.15 : 0.87))))
                );
                return;
              }
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.preventDefault();
                el.scrollLeft += e.deltaY * 1.4;
                setScrollLeftPx(el.scrollLeft);
              }
            }}
            onMouseDown={(e) => {
              const el = timelineScrollRef.current;
              if (!el) return;
              // Pan with Hand tool (left click), Middle-mouse button (button===1), or Alt+drag
              if (tool === "hand" || e.button === 1 || e.altKey) {
                e.preventDefault();
                setIsPanning(true);
                const startX = e.clientX;
                const startScroll = el.scrollLeft;
                const onMove = (ev: MouseEvent) => {
                  el.scrollLeft = Math.max(0, startScroll - (ev.clientX - startX));
                  setScrollLeftPx(el.scrollLeft);
                };
                const onUp = () => {
                  setIsPanning(false);
                  window.removeEventListener("mousemove", onMove);
                  window.removeEventListener("mouseup", onUp);
                };
                window.addEventListener("mousemove", onMove);
                window.addEventListener("mouseup", onUp);
              }
            }}
            className={`relative flex-1 overflow-x-auto bg-[#F6F5F1] ${
              isPanning
                ? "cursor-grabbing select-none"
                : tool === "hand"
                ? "cursor-grab"
                : ""
            }`}
          >
            <div style={{ width: `${timelineWidthPx}px` }} className="relative">
              {/* Time Ruler + Interactive Chapter Markers */}
              <div
                ref={rulerRef}
                onMouseDown={handleRulerScrub}
                className="relative h-9 cursor-ew-resize select-none border-b border-[#E5E2DA] bg-[#EFECE6]"
              >
                {(() => {
                  const stepSec =
                    pxPerSec < 5 ? 60 : pxPerSec < 14 ? 30 : pxPerSec < 32 ? 10 : pxPerSec < 60 ? 5 : 1;
                  const count = Math.ceil((totalDuration + 10) / stepSec);
                  return Array.from({ length: count }).map((_, idx) => {
                    const sec = idx * stepSec;
                    const mm = Math.floor(sec / 60);
                    const ss = sec % 60;
                    const label =
                      stepSec >= 60
                        ? `${mm}m`
                        : mm > 0
                        ? `${mm}:${String(ss).padStart(2, "0")}`
                        : `${ss}s`;
                    return (
                      <div
                        key={sec}
                        style={{ left: `${sec * pxPerSec}px` }}
                        className="absolute top-0 flex h-full flex-col justify-between border-l border-[#DCD8CE] pl-1"
                      >
                        <span className="font-mono text-[10px] text-[#8A877E]">
                          {label}
                        </span>
                      </div>
                    );
                  });
                })()}

                {(timeline.markers || []).map((mk) => (
                  <button
                    key={mk.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setPlayheadSec(mk.timeSec);
                    }}
                    style={{ left: `${mk.timeSec * pxPerSec}px` }}
                    className="absolute bottom-0.5 z-10 flex items-center gap-0.5 rounded bg-[#C84B31] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white shadow-xs hover:bg-[#161614]"
                    title={`Jump to ${mk.label} (${mk.timeSec}s)`}
                  >
                    <Flag className="h-2.5 w-2.5" />
                    {mk.label}
                  </button>
                ))}
              </div>

              {/* Track Lanes */}
              {timeline.tracks.map((tr) => {
                const trackClips = timeline.clips.filter(
                  (c) => c.trackId === tr.id
                );
                return (
                  <div
                    key={tr.id}
                    className={`relative h-13 border-b border-[#E5E2DA] ${
                      tr.muted ? "opacity-40" : ""
                    }`}
                  >
                    {trackClips.map((clip) => {
                      const left = clip.startSec * pxPerSec;
                      const width = Math.max(22, clip.durationSec * pxPerSec);
                      const isSel = clip.id === selectedClipId;
                      const bgClass =
                        clip.type === "video"
                          ? clip.color === "#c84b31"
                            ? "bg-[#9E3823] border-[#782616] text-white"
                            : "bg-[#2C5282] border-[#1E3A5F] text-white"
                          : clip.type === "audio"
                            ? "bg-[#2F6F5E] border-[#214F43] text-white"
                            : "bg-[#B7791F] border-[#8A5A16] text-white";
                      return (
                        <div
                          key={clip.id}
                          onMouseDown={(e) => startClipDrag(e, clip, "move")}
                          style={{ left: `${left}px`, width: `${width}px` }}
                          className={`group absolute top-1.5 flex h-10 select-none items-center gap-1.5 overflow-hidden rounded-md border px-2 text-[11px] font-medium ${bgClass} ${
                            isSel ? "ring-2 ring-[#161614] ring-offset-1" : ""
                          } ${
                            tool === "razor"
                              ? "cursor-crosshair"
                              : "cursor-grab active:cursor-grabbing"
                          }`}
                        >
                          {/* Video Thumbnail Strip */}
                          {clip.type === "video" && clip.thumbnailPath && width > 72 && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={mediaUrl(clip.thumbnailPath)}
                              alt=""
                              className="h-7 w-11 shrink-0 rounded-xs object-cover opacity-90"
                            />
                          )}

                          {/* Audio Waveform Visual */}
                          {clip.type === "audio" && (
                            <div className="pointer-events-none absolute inset-x-2 bottom-1 flex h-3 items-end gap-0.5 opacity-35">
                              {Array.from({ length: Math.min(36, Math.floor(width / 6)) }).map(
                                (_, i) => (
                                  <div
                                    key={i}
                                    style={{
                                      height: `${30 + ((i * 37) % 70)}%`,
                                    }}
                                    className="w-1 rounded-xs bg-white"
                                  />
                                )
                              )}
                            </div>
                          )}

                          <div
                            onMouseDown={(e) =>
                              startClipDrag(e, clip, "trim-left")
                            }
                            className="absolute bottom-0 left-0 top-0 w-1.5 cursor-col-resize bg-white/0 hover:bg-white/60"
                          />
                          <span className="relative z-10 truncate">
                            {clip.type === "subtitle"
                              ? clip.subtitleText || clip.name
                              : clip.name}
                          </span>
                          <div
                            onMouseDown={(e) =>
                              startClipDrag(e, clip, "trim-right")
                            }
                            className="absolute bottom-0 right-0 top-0 w-1.5 cursor-col-resize bg-white/0 hover:bg-white/60"
                          />
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Playhead Line */}
              <div
                style={{ left: `${playheadSec * pxPerSec}px` }}
                className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-[#C84B31]"
              >
                <div className="h-3 w-3 -translate-x-[5px] rotate-45 bg-[#C84B31]" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        projectId={bundle.project.id}
        episodeId={selectedEpisodeId}
        episodeTitle={currentEpisode?.title || "Episode"}
        exportsList={bundle.exports}
        onExportComplete={onBundleUpdate}
        onOpenReleaseHub={onNavigateStage ? () => onNavigateStage("release") : undefined}
      />

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Timeline Keyboard Shortcuts"
            className="w-full max-w-md overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-5 py-3.5">
              <div className="text-sm font-semibold text-[#161614]">Pro NLE Keyboard Shortcuts</div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts dialog"
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 p-5 text-xs">
              {[
                ["Space / K", "Play / Pause"],
                ["J / L", "Shuttle Back / 1.5× Forward"],
                ["← / →", "Step 1 Frame (24fps)"],
                ["V / C", "Select / Razor Blade"],
                ["S", "Toggle Timeline Snapping"],
                ["M", "Drop Timeline Marker"],
                ["⌘Z / ⌘⇧Z", "Undo / Redo Edit"],
                ["⌘S", "Save Timeline Now"],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5"
                >
                  <span className="text-[#5E5C55]">{desc}</span>
                  <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#161614] border border-[#E5E2DA]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
