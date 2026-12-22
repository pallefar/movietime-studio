"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Download, Film, Loader2, Maximize2, Subtitles, X } from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { AspectRatio, ExportJob, ProjectBundle } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  episodeId: string;
  episodeTitle: string;
  exportsList: ExportJob[];
  onExportComplete: (bundle: ProjectBundle) => void;
  onOpenReleaseHub?: () => void;
}

export function ExportModal({
  open,
  onClose,
  projectId,
  episodeId,
  episodeTitle,
  exportsList,
  onExportComplete,
  onOpenReleaseHub,
}: Props) {
  const [resolution, setResolution] = useState<"720p" | "1080p" | "4k">("1080p");
  const [aspectRatioOverride, setAspectRatioOverride] = useState<"" | AspectRatio>("");
  const [burnSubtitles, setBurnSubtitles] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewExport, setPreviewExport] = useState<{ src: string; title: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !previewExport) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, previewExport, onClose]);

  if (!open) return null;

  const epExports = exportsList.filter((e) => e.episodeId === episodeId);

  const handleRender = async () => {
    setRendering(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episodeId,
          resolution,
          aspectRatioOverride: aspectRatioOverride || undefined,
          burnSubtitles,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Export failed");
      if (data.bundle) onExportComplete(data.bundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close export dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Export Episode Master"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Film className="h-4 w-4 text-[#C84B31]" />
            <div>
              <h2 className="text-sm font-semibold text-[#161614]">
                Export Episode Master
              </h2>
              <p className="text-xs text-[#5E5C55]">{episodeTitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenReleaseHub && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReleaseHub();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#161614]"
              >
                Release Hub <ArrowRight className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close export modal"
              className="rounded-md p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {/* Quick Export Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#5E5C55]">Quick Presets:</span>
            <button
              type="button"
              onClick={() => {
                setResolution("1080p");
                setAspectRatioOverride("16:9");
                setBurnSubtitles(true);
              }}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31]"
            >
              YouTube 1080p + Subtitles
            </button>
            <button
              type="button"
              onClick={() => {
                setResolution("1080p");
                setAspectRatioOverride("9:16");
                setBurnSubtitles(true);
              }}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31]"
            >
              9:16 Shorts (1080×1920)
            </button>
            <button
              type="button"
              onClick={() => {
                setResolution("4k");
                setAspectRatioOverride("");
                setBurnSubtitles(true);
              }}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31]"
            >
              YouTube 4K Cinema
            </button>
            <button
              type="button"
              onClick={() => {
                setResolution("720p");
                setAspectRatioOverride("");
                setBurnSubtitles(false);
              }}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31]"
            >
              Fast 720p Review
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5E5C55]">
                Output Resolution
              </label>
              <select
                value={resolution}
                onChange={(e) =>
                  setResolution(e.target.value as "720p" | "1080p" | "4k")
                }
                className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
              >
                <option value="720p">720p HD (Fast)</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K Ultra HD</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5E5C55]">
                Aspect Ratio
              </label>
              <select
                value={aspectRatioOverride}
                onChange={(e) => setAspectRatioOverride(e.target.value as "" | AspectRatio)}
                className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
              >
                <option value="">Project Default</option>
                <option value="16:9">16:9 YouTube Widescreen</option>
                <option value="9:16">9:16 Shorts / Reels Vertical</option>
                <option value="2.39:1">2.39:1 Anamorphic Scope</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]">
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                  className="accent-[#161614]"
                />
                <Subtitles className="h-4 w-4 text-[#C84B31]" />
                SRT &amp; VTT
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] p-3 text-xs text-[#9E2A1C]">
              {error}
            </div>
          )}

          <button
            onClick={handleRender}
            disabled={rendering}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#161614] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
          >
            {rendering ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Rendering H.264 MP4 + Multi-Track Audio...
              </>
            ) : (
              <>
                <Film className="h-4 w-4" />
                Render Final MP4 + Subtitles
              </>
            )}
          </button>

          {/* Completed Exports */}
          <div className="space-y-2.5 border-t border-[#ECE9E2] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8A877E]">
              Recent Renders ({epExports.length})
            </h3>
            {epExports.length === 0 ? (
              <div className="text-xs text-[#8A877E]">
                No exports rendered yet for this episode.
              </div>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {epExports.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <div>
                        <div className="text-xs font-semibold text-[#161614]">
                          Master {job.resolution} · {job.status}
                        </div>
                        <div className="text-[11px] text-[#8A877E]">
                          {new Date(job.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {job.outputPath && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewExport({
                                src: mediaUrl(job.outputPath!) || "",
                                title: `Master ${job.resolution} · ${episodeTitle}`,
                              })
                            }
                            className="flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                          >
                            <Maximize2 className="h-3 w-3" /> Preview
                          </button>
                          <a
                            href={mediaUrl(job.outputPath)}
                            download
                            className="flex items-center gap-1 rounded bg-[#161614] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2E2E2B]"
                          >
                            <Download className="h-3 w-3" />
                            MP4
                          </a>
                        </>
                      )}
                      {job.srtPath && (
                        <a
                          href={mediaUrl(job.srtPath)}
                          download
                          className="rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#161614]"
                        >
                          SRT
                        </a>
                      )}
                      {job.vttPath && (
                        <a
                          href={mediaUrl(job.vttPath)}
                          download
                          className="rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-semibold text-[#5E5C55] hover:border-[#161614]"
                        >
                          VTT
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <MediaPreviewModal
        open={Boolean(previewExport)}
        src={previewExport?.src}
        title={previewExport?.title}
        kind="video"
        onClose={() => setPreviewExport(null)}
      />
    </div>
  );
}
