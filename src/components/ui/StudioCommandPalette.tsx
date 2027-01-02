"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Aperture,
  BookOpen,
  Bot,
  Box,
  Camera,
  Clapperboard,
  Cpu,
  Film,
  Flame,
  Gauge,
  GitBranch,
  Globe,
  Layers,
  LayoutGrid,
  FlaskConical,
  Plug,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Microscope,
  Palette,
  PersonStanding,
  TrendingUp,
  Trophy,
  Users,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  bundle: ProjectBundle;
  activeStage: StudioStage;
  selectedEpisodeId: string;
  onSelectStage: (stage: StudioStage) => void;
  onSelectEpisode: (episodeId: string) => void;
  onOpenWizard: () => void;
  onOpenAiSidebar: () => void;
  onOpenSettings: () => void;
  onSync: () => void;
}

interface PaletteItem {
  id: string;
  group: "Studio Stages" | "Backend Workflows" | "Episodes / Parts" | "Quick Actions";
  title: string;
  subtitle: string;
  keywords: string;
  active?: boolean;
  icon: typeof BookOpen;
  run: () => void;
}

export function StudioCommandPalette({
  open,
  onClose,
  bundle,
  activeStage,
  selectedEpisodeId,
  onSelectStage,
  onSelectEpisode,
  onOpenWizard,
  onOpenAiSidebar,
  onOpenSettings,
  onSync,
}: Props) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const stages: Array<{
      id: StudioStage;
      group: "Studio Stages" | "Backend Workflows";
      title: string;
      subtitle: string;
      icon: typeof BookOpen;
    }> = [
      { id: "ingest", group: "Studio Stages", title: "Manuscript", subtitle: "Story & Pre-Prod · Book chapters & ingest", icon: BookOpen },
      { id: "bible", group: "Studio Stages", title: "Series Bible", subtitle: "Story & Pre-Prod · Episodes & screenplays", icon: Film },
      { id: "continuity", group: "Studio Stages", title: "Cast & Continuity", subtitle: "Story & Pre-Prod · Characters, locations & props", icon: Users },
      { id: "storyboard", group: "Studio Stages", title: "Storyboard", subtitle: "Story & Pre-Prod · Shots & keyframes", icon: Camera },
      { id: "board", group: "Studio Stages", title: "Production Board", subtitle: "Story & Pre-Prod · Every shot from references to master", icon: LayoutGrid },
      { id: "shot_lab", group: "Studio Stages", title: "Shot Lab", subtitle: "Story & Pre-Prod · 3D layout to painted frame, clip and finished short film", icon: FlaskConical },
      { id: "characters_3d", group: "Studio Stages", title: "3D Characters", subtitle: "Story & Pre-Prod · Picture or description to a 3D character that moves", icon: PersonStanding },
      { id: "help_coach", group: "Studio Stages", title: "Help Coach · Autonomous AI Producer", subtitle: "Direct & Edit · Describe goal -> reuse/download LoRAs -> craft prompt & generate video", icon: Sparkles },
      { id: "production", group: "Studio Stages", title: "Production Queue", subtitle: "Direct & Edit · Batch image/video/TTS rendering", icon: Clapperboard },
      { id: "timeline", group: "Studio Stages", title: "Video Editor", subtitle: "Direct & Edit · CapCut timeline, captions & audio mix", icon: Scissors },
      { id: "cinema_studio", group: "Studio Stages", title: "Cinema Studio & AI Video Decompiler", subtitle: "Direct & Edit · Higgsfield rigs, 31 external APIs & Reverse-Engineer Video", icon: Aperture },
      { id: "trend_lab", group: "Studio Stages", title: "Trend Lab", subtitle: "Direct & Edit · Take an AI video apart and make our own version", icon: Microscope },
      { id: "video_styles", group: "Studio Stages", title: "Video Styles", subtitle: "Direct & Edit · Stickman, whiteboard, paper, pixel art and 200 more looks", icon: Palette },
      { id: "trends", group: "Studio Stages", title: "Viral Trends & 1-Click Style Studio", subtitle: "Direct & Edit · 18 TikTok/Reels/Shorts formats (Toy Box, Anime, Earth-Zoom, VFX)", icon: TrendingUp },
      { id: "explainers", group: "Studio Stages", title: "Explainers & Shorts", subtitle: "Direct & Edit · Vertical 9:16 & YouTube explainers", icon: Flame },
      { id: "showdown", group: "Studio Stages", title: "Showdown Lab", subtitle: "Compare & Launch · Side-by-side 60s Mac vs RTX 3090 vs C++ 3D", icon: Trophy },
      { id: "release", group: "Studio Stages", title: "Release Hub", subtitle: "Compare & Launch · Final 4K export, translations & YouTube upload", icon: Globe },
      { id: "motion_guide", group: "Backend Workflows", title: "C++ 3D Motion Guide", subtitle: "Backend Engine · Metal/D3D11 3D camera blocking & depth pass", icon: Box },
      { id: "comfyui", group: "Backend Workflows", title: "ComfyUI Pro", subtitle: "Backend Engine · Node graph, negative CFG & ControlNet", icon: GitBranch },
      { id: "lora_manager", group: "Backend Workflows", title: "Models & LoRAs Manager", subtitle: "Backend Engine · Civitai, Hugging Face, ComfyUI & 18+ NSFW Filter", icon: Layers },
      { id: "generator", group: "Backend Workflows", title: "Local & Fleet Gen", subtitle: "Backend Engine · Mac MLX & Cloud RTX 3090 job dispatch", icon: Cpu },
    ];

    const stageItems: PaletteItem[] = stages.map((st) => ({
      id: `stage_${st.id}`,
      group: st.group,
      title: st.title,
      subtitle: st.subtitle,
      keywords: `${st.title} ${st.subtitle} ${st.id}`,
      active: activeStage === st.id,
      icon: st.icon,
      run: () => {
        onSelectStage(st.id);
        onClose();
      },
    }));

    const episodeItems: PaletteItem[] = bundle.episodes.map((ep) => ({
      id: `ep_${ep.id}`,
      group: "Episodes / Parts",
      title: `Part ${ep.episodeNumber}: ${ep.title}`,
      subtitle: `${ep.targetDurationSec}s target · ${ep.status}`,
      keywords: `part ${ep.episodeNumber} episode ${ep.title} ${ep.logline}`,
      active: selectedEpisodeId === ep.id,
      icon: Film,
      run: () => {
        onSelectEpisode(ep.id);
        onClose();
      },
    }));

    const actionItems: PaletteItem[] = [
      {
        id: "act_wizard",
        group: "Quick Actions",
        title: "Open Production Wizard & Presets",
        subtitle: "4-step guided scene setup + reusable winning presets",
        keywords: "wizard presets workflow new scene",
        icon: Wand2,
        run: () => {
          onClose();
          onOpenWizard();
        },
      },
      {
        id: "act_ai",
        group: "Quick Actions",
        title: "Open AI Director & Video Vision Sidebar",
        subtitle: "Codex subscription + 6-frame video QA inspector",
        keywords: "ai director codex vision sidebar chat",
        icon: Bot,
        run: () => {
          onClose();
          onOpenAiSidebar();
        },
      },
      {
        id: "act_sync",
        group: "Quick Actions",
        title: "Sync Studio Bundle from PostgreSQL",
        subtitle: "Refresh shots, assets, and exports",
        keywords: "sync refresh reload postgres",
        icon: RefreshCw,
        run: () => {
          onSync();
          onClose();
        },
      },
      {
        id: "act_control_room",
        group: "Quick Actions",
        title: "Control Room (/control-room)",
        subtitle: "Colab units and running GPUs, assistants, render computers and call sheet",
        keywords: "colab status connection gpu units control room call sheet",
        icon: Gauge,
        run: () => {
          onClose();
          window.location.href = "/control-room";
        },
      },
      {
        id: "act_fleet",
        group: "Quick Actions",
        title: "GPU Fleet Assignment Wizard (/fleet)",
        subtitle: "Route CUDA & MLX workloads across Windows RTX 3090 and Mac M5 Max",
        keywords: "gpu fleet wizard rtx 3090 mlx routing",
        icon: Zap,
        run: () => {
          onClose();
          window.location.href = "/fleet";
        },
      },
      {
        id: "act_analyzer",
        group: "Quick Actions",
        title: "YouTube Channel Analyzer (/channel-analyzer)",
        subtitle: "Analyze competitor pacing, hooks & save Style DNA workflow presets",
        keywords: "channel analyzer youtube outlier style dna",
        icon: TrendingUp,
        run: () => {
          onClose();
          window.location.href = "/channel-analyzer";
        },
      },
      {
        id: "act_settings",
        group: "Quick Actions",
        title: "MCP & Model Settings",
        subtitle: "Configure Gemini, MiniMax, local MLX, and MCP servers",
        keywords: "settings mcp models api key",
        icon: Plug,
        run: () => {
          onClose();
          onOpenSettings();
        },
      },
    ];

    return [...stageItems, ...actionItems, ...episodeItems];
  }, [
    bundle.episodes,
    activeStage,
    selectedEpisodeId,
    onSelectStage,
    onSelectEpisode,
    onOpenWizard,
    onOpenAiSidebar,
    onOpenSettings,
    onSync,
    onClose,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        it.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setCursor(0);
    const id = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(id);
  }, [open]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => (filtered.length ? (c + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => (filtered.length ? (c - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === "Enter" && filtered[cursor]) {
        e.preventDefault();
        filtered[cursor].run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, cursor, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-20">
      <button
        type="button"
        aria-label="Close command palette"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Studio Quick Jump Command Palette"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E2DA] bg-white shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-3">
          <Search className="h-4 w-4 text-[#C84B31]" />
          <label htmlFor="studio-cmd-search" className="sr-only">
            Quick jump search
          </label>
          <input
            id="studio-cmd-search"
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to stage, backend workflow, episode, or action..."
            className="flex-1 rounded bg-transparent px-1 py-0.5 text-sm text-[#161614] placeholder:text-[#8A877E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31]"
          />
          <kbd className="rounded border border-[#E5E2DA] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#5E5C55]">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-md p-1 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8A877E]">
              No matching stage, backend workflow, or episode.
            </div>
          ) : (
            filtered.map((it, idx) => {
              const Icon = it.icon;
              const selected = idx === cursor;
              const showGroupHeader = idx === 0 || filtered[idx - 1].group !== it.group;
              return (
                <div key={it.id}>
                  {showGroupHeader && (
                    <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                      {it.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setCursor(idx)}
                    onClick={it.run}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition ${
                      selected ? "bg-[#FAF9F5] ring-1 ring-[#C84B31]/30" : "hover:bg-[#FAF9F5]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          selected || it.active ? "text-[#C84B31]" : "text-[#5E5C55]"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#161614]">
                          {it.title}
                        </div>
                        <div className="truncate text-[11px] text-[#5E5C55]">{it.subtitle}</div>
                      </div>
                    </div>
                    {it.active && (
                      <span className="shrink-0 rounded-full bg-[#EFECE6] px-2 py-0.5 text-[10px] font-semibold text-[#161614]">
                        Active
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
