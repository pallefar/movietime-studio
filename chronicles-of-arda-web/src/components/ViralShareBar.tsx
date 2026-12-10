"use client";

import { useState } from "react";
import { Share2, Check, Copy } from "lucide-react";

interface ViralShareBarProps {
  title: string;
  text: string;
  path?: string;
  emojiGrid?: string;
  compact?: boolean;
}

export function ViralShareBar({ title, text, path = "", emojiGrid, compact = false }: ViralShareBarProps) {
  const [copied, setCopied] = useState<string | null>(null);

  const getUrl = () => {
    if (typeof window === "undefined") {
      return `https://chroniclesofarda.com${path}`;
    }
    if (path && path.startsWith("http")) return path;
    return path ? `${window.location.origin}${path}` : window.location.href;
  };

  const fullShareText = emojiGrid ? `${emojiGrid}\n${text}` : text;

  const triggerToast = (label: string) => {
    setCopied(label);
    window.setTimeout(() => setCopied(null), 2400);
  };

  const handleCopy = async (payload: string, label: string) => {
    try {
      await navigator.clipboard.writeText(payload);
      triggerToast(label);
    } catch {
      triggerToast("Ready to paste");
    }
  };

  const handleNativeShare = async () => {
    const url = getUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text: fullShareText, url });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy(`${fullShareText}\n${url}`, "Share card copied!");
  };

  const shareUrl = encodeURIComponent(getUrl());
  const shareText = encodeURIComponent(fullShareText);

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "" : "rounded-xl border border-[#252836] bg-[#101219] px-4 py-3"}`}>
      {!compact && (
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C8A253]">
          <Share2 className="h-3.5 w-3.5" />
          Share This Lore
        </span>
      )}

      {emojiGrid && (
        <button
          type="button"
          onClick={() => handleCopy(`${emojiGrid}\n${text}\n${getUrl()}`, "Result grid copied!")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8A253] px-3 py-1.5 text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
        >
          {copied === "Result grid copied!" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied === "Result grid copied!" ? "Copied!" : "Copy Result Grid"}
        </button>
      )}

      <a
        href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-lg border border-[#2C3042] bg-[#161923] px-3 py-1.5 text-xs font-semibold text-[#F4EFE6] transition hover:border-[#C8A253] hover:text-[#E8C97A]"
      >
        X / Twitter
      </a>
      <a
        href={`https://www.reddit.com/submit?url=${shareUrl}&title=${encodeURIComponent(title)}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-lg border border-[#2C3042] bg-[#161923] px-3 py-1.5 text-xs font-semibold text-[#F4EFE6] transition hover:border-[#C8A253] hover:text-[#E8C97A]"
      >
        Reddit
      </a>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${fullShareText} ${getUrl()}`)}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-lg border border-[#2C3042] bg-[#161923] px-3 py-1.5 text-xs font-semibold text-[#F4EFE6] transition hover:border-[#C8A253] hover:text-[#E8C97A]"
      >
        WhatsApp
      </a>
      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8A253]/50 bg-[#1B1E2A] px-3 py-1.5 text-xs font-semibold text-[#E8C97A] transition hover:bg-[#242838]"
      >
        {copied && copied !== "Result grid copied!" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        {copied && copied !== "Result grid copied!" ? copied : "Copy Link"}
      </button>
    </div>
  );
}
