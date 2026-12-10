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
    <div
      className={`flex flex-wrap items-center gap-2 ${
        compact ? "" : "border border-[#2C261D] bg-[#0F0D0A] px-4 py-3"
      }`}
    >
      {!compact && (
        <span className="mr-1.5 inline-flex items-center gap-1.5 font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">
          <Share2 className="h-3.5 w-3.5" />
          Share This Chronicle
        </span>
      )}

      {emojiGrid && (
        <button
          type="button"
          onClick={() => handleCopy(`${emojiGrid}\n${text}\n${getUrl()}`, "Result grid copied!")}
          className="inline-flex items-center gap-1.5 bg-[#C8A15A] px-3 py-1.5 font-serif-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#080706] transition hover:bg-[#E7CA88]"
        >
          {copied === "Result grid copied!" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied === "Result grid copied!" ? "Copied" : "Copy Scorecard"}
        </button>
      )}

      <a
        href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`}
        target="_blank"
        rel="noreferrer"
        className="border border-[#352E22] bg-[#16130F] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
      >
        X
      </a>
      <a
        href={`https://www.reddit.com/submit?url=${shareUrl}&title=${encodeURIComponent(title)}`}
        target="_blank"
        rel="noreferrer"
        className="border border-[#352E22] bg-[#16130F] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
      >
        Reddit
      </a>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${fullShareText} ${getUrl()}`)}`}
        target="_blank"
        rel="noreferrer"
        className="border border-[#352E22] bg-[#16130F] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
      >
        WhatsApp
      </a>
      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex items-center gap-1.5 border border-[#C8A15A]/55 bg-[#1B1711] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#E7CA88] transition hover:bg-[#241F18]"
      >
        {copied && copied !== "Result grid copied!" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        {copied && copied !== "Result grid copied!" ? copied : "Copy Link"}
      </button>
    </div>
  );
}
