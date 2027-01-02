"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Aperture,
  BookOpen,
  Box,
  Camera,
  Clapperboard,
  Cpu,
  Film,
  Flame,
  Gauge,
  GitBranch,
  Globe,
  Home,
  LayoutGrid,
  FlaskConical,
  Layers,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Scissors,
  Sparkles,
  Microscope,
  Palette,
  PersonStanding,
  TrendingUp,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { MovieTimeCrest, ThemeToggle } from "@/components/ui/StudioBrand";
import { GenerationQueueBanner } from "@/components/ui/GenerationQueueBanner";
import type { Project, StudioStage } from "@/lib/types";

interface Props {
  activeNav: "home" | "control-room" | "fleet" | "channel-analyzer" | "generations";
  projects?: Project[];
  onOpenSettings?: () => void;
  onNewBlankProject?: () => void;
  children: ReactNode;
}

const DEFAULT_PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";

const STAGE_GROUPS: Array<{
  title: string;
  items: Array<{ id: StudioStage; label: string; icon: typeof BookOpen; badge?: string }>;
}> = [
  {
    title: "Story & Pre-Prod",
    items: [
      { id: "ingest", label: "Manuscript", icon: BookOpen },
      { id: "bible", label: "Series Bible", icon: Film },
      { id: "continuity", label: "Cast & Continuity", icon: Users },
      { id: "storyboard", label: "Storyboard", icon: Camera },
      { id: "board", label: "Production Board", icon: LayoutGrid },
      { id: "shot_lab", label: "Shot Lab", icon: FlaskConical },
      { id: "characters_3d", label: "3D Characters", icon: PersonStanding },
    ],
  },
  {
    title: "Direct & Edit",
    items: [
      { id: "help_coach", label: "Help Coach", icon: Sparkles, badge: "AI" },
      { id: "production", label: "Production", icon: Clapperboard },
      { id: "timeline", label: "Video Editor", icon: Scissors },
      { id: "cinema_studio", label: "Cinema Studio", icon: Aperture, badge: "31" },
      { id: "trend_lab", label: "Trend Lab", icon: Microscope },
      { id: "video_styles", label: "Video Styles", icon: Palette },
      { id: "trends", label: "Viral Trends", icon: TrendingUp, badge: "18" },
      { id: "explainers", label: "Explainers & Shorts", icon: Flame },
    ],
  },
  {
    title: "Compare & Launch",
    items: [
      { id: "showdown", label: "Showdown Lab", icon: Trophy },
      { id: "release", label: "Release Hub", icon: Globe },
    ],
  },
  {
    title: "Backend Workflows",
    items: [
      { id: "motion_guide", label: "C++ 3D Motion", icon: Box },
      { id: "comfyui", label: "ComfyUI Pro", icon: GitBranch },
      { id: "lora_manager", label: "Models & LoRAs", icon: Layers },
      { id: "generator", label: "Local & Fleet Gen", icon: Cpu },
    ],
  },
];

export function StudioAppSidebar({
  activeNav,
  projects,
  onOpenSettings,
  onNewBlankProject,
  children,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resolvedProjectId, setResolvedProjectId] = useState<string>(
    projects?.[0]?.id || DEFAULT_PROJECT_ID
  );

  useEffect(() => {
    try {
      if (localStorage.getItem("movietime_rail_collapsed") === "1") {
        setCollapsed(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (projects?.[0]?.id) {
      setResolvedProjectId(projects[0].id);
      return;
    }
    let cancelled = false;
    fetch("/api/projects", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.projects?.[0]?.id) {
          setResolvedProjectId(d.projects[0].id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projects]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("movietime_rail_collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const renderRailContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col justify-between overflow-y-auto px-2.5 py-3.5">
      <div>
        {/* Brand + Collapse Header */}
        <div
          className={`flex items-center ${
            isCollapsed ? "flex-col gap-2" : "justify-between"
          } border-b border-[#E5E2DA] px-1 pb-3 mb-3`}
        >
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <MovieTimeCrest size={26} />
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="truncate font-editorial text-base leading-tight text-[#161614]">
                  MovieTime Studio
                </div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#A17525]">
                  Local Studio · :3100
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label={isCollapsed ? "Expand sidebar menu" : "Collapse sidebar menu"}
            title={isCollapsed ? "Expand sidebar menu" : "Collapse sidebar menu"}
            className="hidden sm:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E5E2DA] bg-white text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar menu"
            className="sm:hidden inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E5E2DA] bg-white text-[#5E5C55]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="MovieTime Studio Sidebar Menu" className="space-y-3">
          <div>
            {!isCollapsed && (
              <div className="px-2 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                Studio Workspace
              </div>
            )}
            <div className="space-y-0.5">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                title="Studio Home & Books"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                } rounded-lg py-2 text-xs font-medium transition ${
                  activeNav === "home"
                    ? "bg-white text-[#161614] font-semibold border border-[#E5E2DA] shadow-xs"
                    : "text-[#5E5C55] hover:bg-white/70 hover:text-[#161614] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Home className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
                  {!isCollapsed && <span className="truncate">Studio Home &amp; Books</span>}
                </span>
              </Link>
              <Link
                href="/control-room"
                onClick={() => setMobileOpen(false)}
                title="Control Room"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                } rounded-lg py-2 text-xs font-medium transition ${
                  activeNav === "control-room"
                    ? "bg-white text-[#161614] font-semibold border border-[#E5E2DA] shadow-xs"
                    : "text-[#5E5C55] hover:bg-white/70 hover:text-[#161614] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Gauge className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
                  {!isCollapsed && <span className="truncate">Control Room</span>}
                </span>
              </Link>
              <Link
                href="/channel-analyzer"
                onClick={() => setMobileOpen(false)}
                title="Channel Style Analyzer"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                } rounded-lg py-2 text-xs font-medium transition ${
                  activeNav === "channel-analyzer"
                    ? "bg-white text-[#161614] font-semibold border border-[#E5E2DA] shadow-xs"
                    : "text-[#5E5C55] hover:bg-white/70 hover:text-[#161614] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
                  {!isCollapsed && <span className="truncate">Channel Analyzer</span>}
                </span>
              </Link>
              <Link
                href="/fleet"
                onClick={() => setMobileOpen(false)}
                title="Visual GPU Fleet"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                } rounded-lg py-2 text-xs font-medium transition ${
                  activeNav === "fleet"
                    ? "bg-white text-[#161614] font-semibold border border-[#E5E2DA] shadow-xs"
                    : "text-[#5E5C55] hover:bg-white/70 hover:text-[#161614] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Zap className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
                  {!isCollapsed && <span className="truncate">Visual GPU Fleet</span>}
                </span>
              </Link>
              <Link
                href={`/generations?projectId=${encodeURIComponent(resolvedProjectId)}`}
                onClick={() => setMobileOpen(false)}
                title="Generations & Queue"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                } rounded-lg py-2 text-xs font-medium transition ${
                  activeNav === "generations"
                    ? "bg-white text-[#161614] font-semibold border border-[#E5E2DA] shadow-xs"
                    : "text-[#5E5C55] hover:bg-white/70 hover:text-[#161614] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
                  {!isCollapsed && <span className="truncate">Generations &amp; Queue</span>}
                </span>
                {!isCollapsed && (
                  <span className="rounded-full bg-[#C84B31]/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#C84B31]">
                    LIVE
                  </span>
                )}
              </Link>
            </div>
          </div>

          {STAGE_GROUPS.map((grp) => (
            <div key={grp.title}>
              {!isCollapsed && (
                <div className="px-2 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                  {grp.title}
                </div>
              )}
              <div className="space-y-0.5">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.id}
                      href={`/projects/${resolvedProjectId}?stage=${item.id}`}
                      onClick={() => setMobileOpen(false)}
                      title={item.label}
                      className={`flex items-center ${
                        isCollapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                      } rounded-lg border border-transparent py-1.5 text-xs font-medium text-[#5E5C55] transition hover:bg-white/70 hover:text-[#161614]`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!isCollapsed && item.badge && (
                        <span className="rounded-full bg-[#C84B31]/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#C84B31]">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-4 space-y-2 border-t border-[#E5E2DA] pt-3">
        {onNewBlankProject && !isCollapsed && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNewBlankProject();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#C84B31] px-3 py-2 text-xs font-semibold text-white hover:bg-[#AE3D26]"
          >
            <Plus className="h-3.5 w-3.5" /> New Blank Project
          </button>
        )}
        {onOpenSettings && !isCollapsed && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenSettings();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
          >
            <Plug className="h-3.5 w-3.5 text-[#C84B31]" /> Models &amp; API Keys
          </button>
        )}
        {!isCollapsed && (
          <div className="flex items-center justify-between gap-2 px-1">
            <a
              href="https://studio.chroniclesofarda.com"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-semibold text-[#A17525] hover:underline"
            >
              Cloud Studio ↗
            </a>
            <ThemeToggle compact />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F5F1] text-[#161614]">
      {/* Persistent Desktop & Tablet Sidebar (visible 640px+) */}
      <aside
        aria-label="Studio Sidebar Menu"
        className={`hidden sm:block shrink-0 border-r border-[#E5E2DA] bg-[#FAF9F5] transition-[width] duration-200 sticky top-0 h-screen ${
          collapsed ? "w-[60px]" : "w-[238px]"
        }`}
      >
        {renderRailContent(collapsed)}
      </aside>

      {/* Phone Off-Canvas Drawer (< 640px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex sm:hidden">
          <button
            type="button"
            aria-label="Close sidebar menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#E5E2DA] bg-[#FAF9F5] shadow-2xl">
            {renderRailContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="min-w-0 flex-1 flex flex-col">
        <div className="flex sm:hidden items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614]"
          >
            <Menu className="h-4 w-4" /> Menu
          </button>
          <span className="font-editorial text-sm">MovieTime Studio</span>
          <ThemeToggle compact />
        </div>
        <GenerationQueueBanner
          projectId={resolvedProjectId}
          isOnGenerationsPage={activeNav === "generations"}
        />
        {children}
      </div>
    </div>
  );
}
