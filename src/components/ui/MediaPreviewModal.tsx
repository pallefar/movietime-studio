"use client";

import { useEffect } from "react";
import { ExternalLink, X } from "lucide-react";

interface Props {
  open: boolean;
  src?: string;
  title?: string;
  kind?: "image" | "video";
  onClose: () => void;
}

export function MediaPreviewModal({ open, src, title, kind, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !src) return null;
  const isVideo = kind === "video" || /\.(mp4|mov|webm)(\?|$)/i.test(src);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close media preview"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || "Media Preview"}
        className="relative z-10 w-full max-w-4xl overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-3">
          <div className="truncate text-xs font-semibold text-[#161614]">
            {title || "Media Preview"}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
            >
              Raw <ExternalLink className="h-3 w-3" />
            </a>
            <button
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#C84B31]"
            >
              Close <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="flex max-h-[75vh] items-center justify-center bg-[#0B0C0E] p-3">
          {isVideo ? (
            <video src={src} controls autoPlay className="max-h-[70vh] w-full rounded" />
          ) : (
            <img src={src} alt={title || "Preview"} className="max-h-[70vh] max-w-full rounded object-contain" />
          )}
        </div>
      </div>
    </div>
  );
}
