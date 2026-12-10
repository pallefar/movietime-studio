"use client";

import { useState } from "react";
import { CheckCircle2, Download, Film, Loader2, Subtitles, X } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type { ExportJob, ProjectBundle } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  episodeId: string;
  episodeTitle: string;
  exportsList: ExportJob[];
  onExportComplete: (bundle: ProjectBundle) => void;
}

export function ExportModal({
  open,
  onClose,
  projectId,
  episodeId,
  episodeTitle,
  exportsList,
  onExportComplete,
}: Props) {
  const [resolution, setResolution] = useState<"720p" | "1080p" | "4k">("1080p");
  const [burnSubtitles, setBurnSubtitles] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const epExports = exportsList.filter((e) => e.episodeId === episodeId);

  const handleRender = async () => {
    setRendering(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ episodeId, resolution, burnSubtitles }),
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xl">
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
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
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

            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]">
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                  className="accent-[#161614]"
                />
                <Subtitles className="h-4 w-4 text-[#C84B31]" />
                Include SRT &amp; VTT Sidecars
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
                        <a
                          href={mediaUrl(job.outputPath)}
                          download
                          className="flex items-center gap-1 rounded bg-[#161614] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2E2E2B]"
                        >
                          <Download className="h-3 w-3" />
                          MP4
                        </a>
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
    </div>
  );
}
