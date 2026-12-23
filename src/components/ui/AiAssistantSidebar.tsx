"use client";

import { useEffect, useState } from "react";
import {
  Bot,
  Check,
  ChevronRight,
  Copy,
  Eye,
  Film,
  Flame,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  activeStage: StudioStage;
  selectedEpisodeId: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideFloatingTrigger?: boolean;
  initialMediaPath?: string | null;
}

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
  filmstripRelPath?: string | null;
  telemetry?: string | null;
  meta?: string;
}

interface MediaOption {
  label: string;
  relPath: string;
  kind: "video" | "image";
}

export function AiAssistantSidebar({
  bundle,
  activeStage,
  selectedEpisodeId,
  open: controlledOpen,
  onOpenChange,
  hideFloatingTrigger = false,
  initialMediaPath,
}: Props) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [codexAvailable, setCodexAvailable] = useState(false);
  const [provider, setProvider] = useState<
    "codex" | "claude_cli" | "gemini_cli" | "gemini" | "openai" | "deepseek" | "openrouter" | "anthropic" | "ollama"
  >("codex");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [mediaOptions, setMediaOptions] = useState<MediaOption[]>([]);
  const [selectedMedia, setSelectedMedia] = useState<string>("");
  const [filmstripPreview, setFilmstripPreview] = useState<{ src: string; title: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const INITIAL_WELCOME: ChatMsg = {
    id: "welcome",
    role: "assistant",
    text: "I'm your MovieTime AI Director & QA Assistant. I can use your Codex subscription (or any LLM API) and watch your video clips via the Video Vision Plugin to check continuity, camera moves, dialogue pacing, and ComfyUI/C++ settings.",
  };
  const [messages, setMessages] = useState<ChatMsg[]>([INITIAL_WELCOME]);

  useEffect(() => {
    if (initialMediaPath) {
      setSelectedMedia(initialMediaPath);
    }
  }, [initialMediaPath]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("movietime_sidebar_ai_cfg");
      if (saved) {
        const c = JSON.parse(saved);
        if (c.provider) setProvider(c.provider);
        if (c.apiKey) setApiKey(c.apiKey);
        if (c.model) setModel(c.model);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUncontrolledOpen(false);
        onOpenChange?.(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    fetch(`/api/ai-assistant?projectId=${encodeURIComponent(bundle.project.id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setCodexAvailable(Boolean(d.codexAvailable));
          setMediaOptions(d.media || []);
          if (!d.codexAvailable && provider === "codex") {
            setProvider(d.claudeAvailable ? "claude_cli" : d.antigravityAvailable ? "gemini_cli" : "gemini");
          }
        }
      })
      .catch(() => {});
  }, [open, bundle.project.id, provider]);

  /** These run through a signed-in command-line tool, so they need no API key. */
  const usesPlan = provider === "codex" || provider === "claude_cli" || provider === "gemini_cli";

  const sendMessage = async (customText?: string, forceMedia?: string) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;
    const attachMedia = forceMedia !== undefined ? forceMedia : selectedMedia;

    try {
      localStorage.setItem(
        "movietime_sidebar_ai_cfg",
        JSON.stringify({ provider, apiKey, model })
      );
    } catch {}

    const userMsg: ChatMsg = {
      id: `u_${Date.now()}`,
      role: "user",
      text: attachMedia ? `${text}\n[Video Vision attached: ${attachMedia.split("/").pop()}]` : text,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!customText) setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: bundle.project.id,
          activeStage,
          selectedEpisodeId,
          provider,
          apiKey: apiKey || undefined,
          model: model || undefined,
          message: text,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          inspectMediaPath: attachMedia || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Assistant request failed");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data.reply,
          filmstripRelPath: data.filmstripRelPath,
          telemetry: data.telemetry,
          meta: `${data.provider} · ${data.model}`,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "assistant",
          text: `Error: ${e instanceof Error ? e.message : String(e)}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    if (hideFloatingTrigger) return null;
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-[#161614] bg-[#161614] px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:bg-[#C84B31] hover:border-[#C84B31]"
        title="Open AI Director Sidebar (Codex + Video Vision)"
      >
        <Bot className="h-4 w-4" />
        <span>AI Director &amp; Vision</span>
        <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">Codex</span>
      </button>
    );
  }

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[400px] flex-col border-l border-[#E5E2DA] bg-white shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#161614] text-white">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#161614]">
              AI Director &amp; Video Vision
            </div>
            <div className="text-[10px] text-[#8A877E]">
              Stage: {activeStage} · {codexAvailable ? "Codex CLI Ready" : "Multi-LLM Ready"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMessages([INITIAL_WELCOME])}
            title="Clear chat history"
            aria-label="Clear chat history"
            className="rounded-md p-1 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close AI Director sidebar"
            className="rounded-md p-1 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Provider + Video Vision Plugin Bar */}
      <div className="space-y-2 border-b border-[#E5E2DA] bg-[#FAF9F5] px-3.5 py-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <select
            aria-label="AI Director provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value as typeof provider)}
            className="rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-medium text-[#161614]"
          >
            <option value="codex">ChatGPT plan (Codex CLI)</option>
            <option value="claude_cli">Claude plan (CLI)</option>
            <option value="gemini_cli">Google plan (Antigravity CLI)</option>
            <option value="deepseek">DeepSeek AI (Chat / R1)</option>
            <option value="gemini">Google Gemini (Vision)</option>
            <option value="openai">OpenAI GPT-4o (Vision)</option>
            <option value="openrouter">OpenRouter</option>
            <option value="anthropic">Anthropic Claude (Vision)</option>
            <option value="ollama">Local Ollama</option>
          </select>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-label="AI Director model override"
            placeholder={usesPlan ? "Default model" : "Model override"}
            className="rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] text-[#161614]"
          />
        </div>
        {!usesPlan && provider !== "ollama" && (
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            aria-label="Provider API key"
            placeholder="API Key (optional if set in Settings/env)"
            className="w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] text-[#161614]"
          />
        )}

        {/* Video Vision Plugin Selector */}
        <div className="flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
          <select
            value={selectedMedia}
            onChange={(e) => setSelectedMedia(e.target.value)}
            className="flex-1 truncate rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] text-[#161614]"
          >
            <option value="">Video Vision Plugin: Attach clip or image...</option>
            {mediaOptions.map((m) => (
              <option key={m.relPath} value={m.relPath}>
                [{m.kind === "video" ? "VIDEO" : "IMG"}] {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Director Actions */}
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() =>
              sendMessage(
                "Inspect this video frame-by-frame for character continuity, canon accuracy, camera blocking, and pacing. Tell me what to fix and ask 2 clarifying questions."
              )
            }
            disabled={!selectedMedia || sending}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#C84B31] disabled:opacity-40"
          >
            <Film className="h-3 w-3 text-[#C84B31]" /> Watch &amp; QA Video
          </button>
          <button
            onClick={() =>
              sendMessage(
                "Ask me 3 sharp director questions about our current scene so we can make the shots, camera moves, and dialogue unforgettable."
              )
            }
            disabled={sending}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
          >
            <MessageSquare className="h-3 w-3" /> Ask Director Questions
          </button>
          <button
            onClick={() =>
              sendMessage(
                "Audit our current workflow (C++ Motion Guide + ComfyUI + Timeline) and suggest the top 3 tweaks to make the final video look like a $100M film."
              )
            }
            disabled={sending}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
          >
            <Sparkles className="h-3 w-3 text-[#C84B31]" /> QA Audit
          </button>
          <button
            onClick={() =>
              sendMessage(
                "Evaluate this clip/project as a top YouTube growth strategist: critique the first-3-second visual hook, retention pacing, title angle, and pinned comment question."
              )
            }
            disabled={sending}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#C84B31]"
          >
            <Flame className="h-3 w-3 text-[#C84B31]" /> YT Hook Audit
          </button>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg border p-3 text-xs leading-relaxed ${
              m.role === "user"
                ? "ml-6 border-[#161614] bg-[#161614] text-white"
                : "mr-3 border-[#E5E2DA] bg-[#FAF9F5] text-[#161614]"
            }`}
          >
            {m.filmstripRelPath && (
              <div className="mb-2 space-y-1">
                <button
                  type="button"
                  onClick={() =>
                    setFilmstripPreview({
                      src: mediaUrl(m.filmstripRelPath!) || "",
                      title: "6-Frame Video Vision Filmstrip",
                    })
                  }
                  className="block w-full overflow-hidden rounded border border-[#E5E2DA] hover:border-[#C84B31]"
                  title="Expand 6-frame filmstrip"
                >
                  <img
                    src={mediaUrl(m.filmstripRelPath)}
                    alt="6-frame video filmstrip"
                    className="w-full"
                  />
                </button>
                {m.telemetry && (
                  <div className="font-mono text-[10px] text-[#5E5C55]">{m.telemetry}</div>
                )}
              </div>
            )}
            <div className="whitespace-pre-wrap">{m.text}</div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {m.role === "assistant" && m.id !== "welcome" ? (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(m.text);
                    setCopiedId(m.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-1.5 py-0.5 text-[10px] text-[#5E5C55] hover:text-[#161614]"
                >
                  {copiedId === m.id ? <Check className="h-2.5 w-2.5 text-emerald-600" /> : <Copy className="h-2.5 w-2.5" />}
                  {copiedId === m.id ? "Copied" : "Copy"}
                </button>
              ) : (
                <span />
              )}
              {m.meta && (
                <div className="flex items-center gap-1 font-mono text-[10px] text-[#8A877E]">
                  <ChevronRight className="h-2.5 w-2.5" />
                  {m.meta}
                </div>
              )}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex items-center gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 text-xs text-[#5E5C55]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C84B31]" />
            <span>
              {selectedMedia
                ? "Extracting 6-frame video filmstrip & analyzing with AI Vision..."
                : "Thinking with AI Director..."}
            </span>
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2 border-t border-[#E5E2DA] bg-white p-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="Ask AI Director or critique a clip"
          placeholder="Ask AI Director or critique a clip..."
          className="flex-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#161614] text-white hover:bg-[#C84B31] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      <MediaPreviewModal
        open={Boolean(filmstripPreview)}
        src={filmstripPreview?.src}
        title={filmstripPreview?.title}
        kind="image"
        onClose={() => setFilmstripPreview(null)}
      />
    </aside>
  );
}
