"use client";

import { useEffect, useState } from "react";
import { ExternalLink, X, ZoomIn } from "lucide-react";

interface LightboxImage {
  src: string;
  alt: string;
}

/**
 * Global studio image lightbox: clicking any substantial studio image (>= 48px)
 * pops open a full-resolution preview modal with caption, ESC close, and Open Original.
 */
export function ImageLightbox() {
  const [image, setImage] = useState<LightboxImage | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== "IMG") return;
      const img = target as HTMLImageElement;
      if (!img.src || img.dataset.noLightbox === "true") return;

      // Skip images inside interactive buttons or links (e.g. angle-navigation thumbnails, cast chips)
      // so clicking a thumbnail selects/navigates cleanly, while clicking the main selected image opens the popup.
      if (img.closest("button, a")) return;

      const rect = img.getBoundingClientRect();
      if (rect.width < 80 && rect.height < 80) return;

      e.preventDefault();
      e.stopPropagation();
      setImage({
        src: img.currentSrc || img.src,
        alt: img.alt || "Studio Reference Image",
      });
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setImage(null);
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!image) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8">
      <button
        type="button"
        aria-label="Close image preview"
        onClick={() => setImage(null)}
        className="fixed inset-0 bg-black/85 backdrop-blur-xs"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={image.alt}
        className="relative z-10 flex max-h-[92vh] max-w-[94vw] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#111113] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-2.5 text-white">
          <div className="flex min-w-0 items-center gap-2 text-xs font-medium">
            <ZoomIn className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
            <span className="truncate">{image.alt}</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={image.src}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded border border-white/20 px-2.5 py-1 text-[11px] font-medium text-neutral-200 hover:bg-white/10"
            >
              <ExternalLink className="h-3 w-3" />
              Full File
            </a>
            <button
              onClick={() => setImage(null)}
              className="rounded border border-white/20 p-1 text-neutral-200 hover:bg-white/10"
              title="Close (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center overflow-auto bg-black p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.src}
            alt={image.alt}
            data-no-lightbox="true"
            className="max-h-[82vh] max-w-[90vw] object-contain"
          />
        </div>
      </div>
    </div>
  );
}
