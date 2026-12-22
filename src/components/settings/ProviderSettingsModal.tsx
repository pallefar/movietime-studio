"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Plug,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  X,
} from "lucide-react";
import type { ExternalApiSettings, McpServerConfig, ProviderTarget, StudioSettings } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ProviderSettingsModal({ open, onClose }: Props) {
  const [settings, setSettings] = useState<StudioSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [discoveringId, setDiscoveringId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<{
    mfluxReady?: boolean;
    ltxReady?: boolean;
    codexAvailable?: boolean;
    comfyRunning?: boolean;
    onlineGpus?: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => setSettings(d.settings))
      .catch(() => setErrorMsg("Failed to load provider settings."));
    Promise.all([
      fetch("/api/local-engines/status").then((r) => r.json()).catch(() => null),
      fetch("/api/ai-assistant").then((r) => r.json()).catch(() => null),
      fetch("/api/comfyui").then((r) => r.json()).catch(() => null),
      fetch("/api/workers").then((r) => r.json()).catch(() => null),
    ]).then(([le, ai, cf, wk]) => {
      setHealth({
        mfluxReady: Boolean(le?.mfluxReady),
        ltxReady: Boolean(le?.ltxWeightsReady),
        codexAvailable: Boolean(ai?.codexAvailable),
        comfyRunning: Boolean(cf?.status?.running),
        onlineGpus: 1 + ((wk?.workers || []).filter((w: { online?: boolean }) => w.online).length || 0),
      });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const updateCapability = (
    cap: keyof StudioSettings["capabilityMap"],
    patch: Partial<ProviderTarget>
  ) => {
    if (!settings) return;
    setSettings({
      ...settings,
      capabilityMap: {
        ...settings.capabilityMap,
        [cap]: { ...(settings.capabilityMap[cap] || { provider: "mock" }), ...patch },
      },
    });
  };

  const addMcpServer = () => {
    if (!settings) return;
    const newServer: McpServerConfig = {
      id: `mcp_${Date.now()}`,
      name: "Custom MCP Server",
      transport: "stdio",
      command: "npx",
      args: ["-y", "your-mcp-server"],
      enabled: true,
      discoveredTools: [],
    };
    setSettings({
      ...settings,
      mcpServers: [...settings.mcpServers, newServer],
    });
  };

  const updateServer = (id: string, patch: Partial<McpServerConfig>) => {
    if (!settings) return;
    setSettings({
      ...settings,
      mcpServers: settings.mcpServers.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    });
  };

  const removeServer = (id: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      mcpServers: settings.mcpServers.filter((s) => s.id !== id),
    });
  };

  const handleDiscover = async (server: McpServerConfig) => {
    setDiscoveringId(server.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discover_mcp", server }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Discovery failed");
      updateServer(server.id, { discoveredTools: data.tools || [] });
      setStatusMsg(
        `Connected to "${server.name}" — discovered ${(data.tools || []).length} tool(s).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Discovery failed");
    } finally {
      setDiscoveringId(null);
    }
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setSettings(data.settings);
      setStatusMsg("Settings saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close provider settings"
        onClick={onClose}
        className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="MCP and Model Routing Settings"
        className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Plug className="h-4 w-4 text-[#C84B31]" />
            <div>
              <h2 className="text-sm font-semibold text-[#161614]">
                MCP &amp; Model Routing
              </h2>
              <p className="text-xs text-[#5E5C55]">
                Route each generation capability to Antigravity MCP, Gemini/Veo API, external MCP servers, or local FFmpeg Mock.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {!settings ? (
            <div className="py-10 text-center text-xs text-[#8A877E]">
              Loading settings...
            </div>
          ) : (
            <>
              {statusMsg && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {statusMsg}
                </div>
              )}
              {errorMsg && (
                <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-3.5 py-2.5 text-xs text-[#9E2A1C]">
                  {errorMsg}
                </div>
              )}

              {health && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-[11px]">
                  <span className="font-semibold text-[#161614]">System Diagnostics:</span>
                  {[
                    ["Z-Image MLX", health.mfluxReady],
                    ["LTX-2.3 MLX", health.ltxReady],
                    ["Codex CLI", health.codexAvailable],
                    ["ComfyUI :8188", health.comfyRunning],
                  ].map(([lbl, ok]) => (
                    <span
                      key={String(lbl)}
                      className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        ok
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-[#E5E2DA] bg-white text-[#8A877E]"
                      }`}
                    >
                      {lbl}: {ok ? "READY" : "IDLE"}
                    </span>
                  ))}
                  <span className="rounded-full border border-[#E5E2DA] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#161614]">
                    GPU Nodes: {health.onlineGpus} live
                  </span>
                </div>
              )}

              {/* Capability Routing Matrix */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                    <Cpu className="h-3.5 w-3.5" />
                    Capability Routing
                  </h3>
                  <button
                    onClick={() =>
                      setSettings({
                        ...settings,
                        capabilityMap: {
                          text: { provider: "antigravity" },
                          image: { provider: "antigravity" },
                          video: { provider: "antigravity" },
                          tts: { provider: "antigravity" },
                          music: { provider: "antigravity" },
                        },
                      })
                    }
                    className="rounded-md border border-[#E5C9C2] bg-[#FDF6F4] px-3 py-1 text-[11px] font-semibold text-[#C84B31] hover:bg-[#FAECE8]"
                  >
                    Route All Stages to Antigravity MCP
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {(
                    [
                      ["text", "Screenplay, Bible & Storyboard"],
                      ["image", "Character Sheets & Keyframes"],
                      ["video", "Video Generation (Veo / Kling / LTX)"],
                      ["tts", "Character Voices (TTS / ElevenLabs)"],
                      ["music", "Music Score & Sound Effects (Lyria / Suno)"],
                    ] as const
                  ).map(([cap, label]) => {
                    const target = settings.capabilityMap[cap] || { provider: "mock" };
                    const selectedServer = settings.mcpServers.find(
                      (s) => s.id === target.mcpServerId
                    );
                    return (
                      <div
                        key={cap}
                        className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3.5"
                      >
                        <div className="mb-2 text-xs font-medium text-[#161614]">
                          {label}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <select
                            aria-label={`${label} provider`}
                            value={target.provider}
                            onChange={(e) =>
                              updateCapability(cap, {
                                provider: e.target.value as ProviderTarget["provider"],
                              })
                            }
                            className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                          >
                            <option value="antigravity">
                              Antigravity MCP Queue (Generate in Antigravity)
                            </option>
                            <option value="mock">Studio Mock (Local FFmpeg / Edge-TTS)</option>
                            <option value="fal">fal.ai Unified Queue (Veo 3.1 / Kling / Seedance / Lyria)</option>
                            <option value="replicate">Replicate Cloud (50k+ Models)</option>
                            <option value="openai">OpenAI (GPT Image 1 / Sora 2 / GPT-4o TTS)</option>
                            {cap === "image" && (
                              <option value="local_mlx">
                                Local Apple Silicon MLX (Z-Image-Turbo · $0/img)
                              </option>
                            )}
                            {cap === "video" && (
                              <>
                                <option value="local_ltx">
                                  Local LTX-2.3 4-bit MLX (Video + Audio · $0/s)
                                </option>
                                <option value="higgsfield">Higgsfield Cinema Studio 4.0</option>
                                <option value="kling">Direct Kling AI API</option>
                                <option value="runway">Runway Gen-4.5 / Gen-4 Turbo API</option>
                                <option value="luma">Luma Ray 3 Dream Machine API</option>
                                <option value="minimax_h3">
                                  MiniMax H3 Cloud API ($0.08/s · Native Audio)
                                </option>
                                <option value="local_h3">
                                  Local MiniMax H3 Metal (h3-metal · $0/s)
                                </option>
                              </>
                            )}
                            {(cap === "tts" || cap === "music") && (
                              <option value="elevenlabs">ElevenLabs v3 Voice & Cinema SFX</option>
                            )}
                            {cap === "music" && (
                              <option value="suno">Suno v5 Music & Choir</option>
                            )}
                            <option value="gemini">Direct Gemini / Veo API</option>
                            <option value="mcp">External MCP Server Tool</option>
                          </select>

                          {target.provider === "mcp" && (
                            <div className="flex w-full gap-2">
                              <select
                                value={target.mcpServerId || ""}
                                onChange={(e) =>
                                  updateCapability(cap, {
                                    mcpServerId: e.target.value,
                                    mcpToolName: "",
                                  })
                                }
                                className="flex-1 rounded-md border border-[#DDD9CE] bg-white px-2 py-1.5 text-xs text-[#161614]"
                              >
                                <option value="">Select server...</option>
                                {settings.mcpServers.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                aria-label={`MCP tool name for ${cap}`}
                                list={`tools-${cap}`}
                                placeholder="Tool name"
                                value={target.mcpToolName || ""}
                                onChange={(e) =>
                                  updateCapability(cap, {
                                    mcpToolName: e.target.value,
                                  })
                                }
                                className="flex-1 rounded-md border border-[#DDD9CE] bg-white px-2 py-1.5 text-xs text-[#161614]"
                              />
                              <datalist id={`tools-${cap}`}>
                                {(selectedServer?.discoveredTools || []).map((t) => (
                                  <option key={t.name} value={t.name} />
                                ))}
                              </datalist>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Direct Gemini / Veo Settings */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  Direct Gemini / Imagen / Veo Adapter
                </h3>
                <div className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      Gemini API Key
                    </label>
                    <input
                      type="password"
                      value={settings.gemini.apiKey}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          gemini: { ...settings.gemini, apiKey: e.target.value },
                        })
                      }
                      placeholder="AIza... (optional when using Antigravity MCP)"
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-3 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
                    />
                  </div>
                  {(
                    [
                      ["textModel", "Text / Script Model"],
                      ["videoModel", "Video Model (Veo / Gemini 4 Neon)"],
                      ["imageModel", "Image Model"],
                      ["ttsModel", "TTS Model"],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                        {label}
                      </label>
                      <input
                        type="text"
                        value={settings.gemini[field]}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            gemini: {
                              ...settings.gemini,
                              [field]: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* External AI Model APIs (Video, Image, Music & Voice) */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                    External AI Model APIs (Video, Image, Music &amp; Voice)
                  </h3>
                  <span className="rounded-full border border-[#E5C9C2] bg-[#FDF6F4] px-2.5 py-0.5 text-[10px] font-semibold text-[#C84B31]">
                    1 fal.ai Key Unlocks 20+ Models (Kling · Veo 3.1 · Seedance · FLUX Kontext · Lyria)
                  </span>
                </div>
                <div className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-4 md:grid-cols-2">
                  {(
                    [
                      ["falApiKey", "fal.ai API Key (Unified Gateway)", "Key ... (FAL_KEY)", true],
                      ["replicateApiToken", "Replicate API Token", "r8_... (REPLICATE_API_TOKEN)", true],
                      ["elevenlabsApiKey", "ElevenLabs API Key (v3 Voice & SFX)", "sk_... (ELEVENLABS_API_KEY)", true],
                      ["openaiApiKey", "OpenAI API Key (Sora 2 · GPT Image · TTS)", "sk-... (OPENAI_API_KEY)", true],
                      ["runwayApiKey", "Runway API Secret (Gen-4.5 / Aleph)", "key_... (RUNWAYML_API_SECRET)", true],
                      ["lumaApiKey", "Luma Ray 3 API Key", "luma-... (LUMAAI_API_KEY)", true],
                      ["higgsfieldApiKey", "Higgsfield API Key (Cinema 4 / Soul ID)", "hf_... (HIGGSFIELD_API_KEY)", true],
                      ["higgsfieldApiSecret", "Higgsfield API Secret", "secret (HIGGSFIELD_API_SECRET)", true],
                      ["klingAccessKey", "Kling Access Key (Direct)", "ak_... (KLING_ACCESS_KEY)", true],
                      ["klingSecretKey", "Kling Secret Key (Direct)", "sk_... (KLING_SECRET_KEY)", true],
                      ["sunoApiKey", "Suno API Key (Choir & Song)", "suno_... (SUNO_API_KEY)", true],
                      ["sunoBaseUrl", "Suno Gateway Base URL", "https://api.sunoapi.org", false],
                      ["civitaiApiKey", "Civitai API Key (Gated & 18+ LoRA/Model Downloads)", "civitai_... (CIVITAI_API_KEY)", true],
                      ["hfToken", "Hugging Face Token (Gated Flux / LTX / Wan Weights)", "hf_... (HF_TOKEN)", true],
                      ["deepseekApiKey", "DeepSeek API Key (Uncensored 18+ & Cinema Prompting)", "sk-... (DEEPSEEK_API_KEY)", true],
                      ["deepseekBaseUrl", "DeepSeek Base URL (API / OpenRouter / Local)", "https://api.deepseek.com", false],
                      ["deepseekModel", "DeepSeek Default Model", "deepseek-chat or deepseek-reasoner", false],
                    ] as Array<[keyof ExternalApiSettings, string, string, boolean]>
                  ).map(([field, lbl, ph, isSecret]) => {
                    const ext = settings.externalApis || {
                      falApiKey: "",
                      replicateApiToken: "",
                      openaiApiKey: "",
                      runwayApiKey: "",
                      klingAccessKey: "",
                      klingSecretKey: "",
                      lumaApiKey: "",
                      higgsfieldApiKey: "",
                      higgsfieldApiSecret: "",
                      elevenlabsApiKey: "",
                      sunoApiKey: "",
                      sunoBaseUrl: "https://api.sunoapi.org",
                      civitaiApiKey: "",
                      hfToken: "",
                      deepseekApiKey: "",
                      deepseekBaseUrl: "https://api.deepseek.com",
                      deepseekModel: "deepseek-chat",
                    };
                    return (
                      <div key={field}>
                        <label
                          htmlFor={`ext-api-${field}`}
                          className="mb-1 block text-[11px] font-medium text-[#5E5C55]"
                        >
                          {lbl}
                        </label>
                        <input
                          id={`ext-api-${field}`}
                          aria-label={lbl}
                          type={isSecret ? "password" : "text"}
                          value={ext[field] || ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              externalApis: {
                                ...ext,
                                [field]: e.target.value,
                              },
                            })
                          }
                          placeholder={ph}
                          className="w-full rounded-md border border-[#DDD9CE] bg-white px-3 py-1.5 font-mono text-xs text-[#161614]"
                        />
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* MiniMax H3 Cloud API */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  MiniMax H3 (Hailuo 3.0) Cloud Video API
                </h3>
                <div className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      MiniMax API Key
                    </label>
                    <input
                      type="password"
                      value={settings.minimax?.apiKey || ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          minimax: {
                            apiKey: e.target.value,
                            baseUrl: settings.minimax?.baseUrl || "https://api.minimax.io",
                            videoModel: settings.minimax?.videoModel || "MiniMax-H3",
                            resolution: settings.minimax?.resolution || "768P",
                          },
                        })
                      }
                      placeholder="Paste MiniMax H3 Bearer API key..."
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-3 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      Model ID
                    </label>
                    <input
                      type="text"
                      value={settings.minimax?.videoModel || "MiniMax-H3"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          minimax: {
                            apiKey: settings.minimax?.apiKey || "",
                            baseUrl: settings.minimax?.baseUrl || "https://api.minimax.io",
                            videoModel: e.target.value,
                            resolution: settings.minimax?.resolution || "768P",
                          },
                        })
                      }
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      Output Resolution
                    </label>
                    <select
                      value={settings.minimax?.resolution || "768P"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          minimax: {
                            apiKey: settings.minimax?.apiKey || "",
                            baseUrl: settings.minimax?.baseUrl || "https://api.minimax.io",
                            videoModel: settings.minimax?.videoModel || "MiniMax-H3",
                            resolution: e.target.value as "768P" | "1080P" | "2K",
                          },
                        })
                      }
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                    >
                      <option value="768P">768P (~$0.08/s)</option>
                      <option value="1080P">1080P</option>
                      <option value="2K">2K Cinema (~$0.13/s)</option>
                    </select>
                  </div>
                </div>
              </section>

              {/* Local Apple Silicon MLX (mflux) & h3-metal */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  Local Apple Silicon Engines (mflux MLX + h3-metal · $0/sec)
                </h3>
                <div className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      mflux Binary Path
                    </label>
                    <input
                      type="text"
                      value={settings.localMedia?.mfluxBin || "mflux-generate"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          localMedia: {
                            mfluxBin: e.target.value,
                            mfluxModel: settings.localMedia?.mfluxModel || "schnell",
                            mfluxQuantize: settings.localMedia?.mfluxQuantize || 4,
                            h3Bin: settings.localMedia?.h3Bin || "h3",
                            h3ModelDir: settings.localMedia?.h3ModelDir || "",
                          },
                        })
                      }
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      mflux Model &amp; Quantization
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={settings.localMedia?.mfluxModel || "z-image-turbo"}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            localMedia: {
                              mfluxBin: settings.localMedia?.mfluxBin || "/Users/te451223/.local/bin/mflux-generate",
                              mfluxModel: e.target.value,
                              mfluxQuantize: settings.localMedia?.mfluxQuantize || 4,
                              h3Bin: settings.localMedia?.h3Bin || "/Users/te451223/Downloads/movie time/local_engines/h3c/h3",
                              h3ModelDir: settings.localMedia?.h3ModelDir || "/Users/te451223/Downloads/movie time/local_engines/MiniMax-H3",
                            },
                          })
                        }
                        className="flex-1 rounded-md border border-[#DDD9CE] bg-white px-2 py-1.5 text-xs text-[#161614]"
                      >
                        <option value="z-image-turbo">Z-Image Turbo (Fast · Ungated)</option>
                        <option value="flux3-image-klein">FLUX.3 Klein</option>
                        <option value="schnell">FLUX.1 Schnell</option>
                        <option value="dev">FLUX.1 Dev</option>
                      </select>
                      <select
                        value={settings.localMedia?.mfluxQuantize || 4}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            localMedia: {
                              mfluxBin: settings.localMedia?.mfluxBin || "mflux-generate",
                              mfluxModel: settings.localMedia?.mfluxModel || "schnell",
                              mfluxQuantize: Number(e.target.value) as 4 | 8,
                              h3Bin: settings.localMedia?.h3Bin || "h3",
                              h3ModelDir: settings.localMedia?.h3ModelDir || "",
                            },
                          })
                        }
                        className="w-20 rounded-md border border-[#DDD9CE] bg-white px-2 py-1.5 font-mono text-xs text-[#161614]"
                      >
                        <option value={4}>4-bit</option>
                        <option value={8}>8-bit</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      Local H3 Metal Binary (`h3` / `h3-metal`)
                    </label>
                    <input
                      type="text"
                      value={settings.localMedia?.h3Bin || "h3"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          localMedia: {
                            mfluxBin: settings.localMedia?.mfluxBin || "mflux-generate",
                            mfluxModel: settings.localMedia?.mfluxModel || "schnell",
                            mfluxQuantize: settings.localMedia?.mfluxQuantize || 4,
                            h3Bin: e.target.value,
                            h3ModelDir: settings.localMedia?.h3ModelDir || "",
                          },
                        })
                      }
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      H3 Weights Directory
                    </label>
                    <input
                      type="text"
                      value={settings.localMedia?.h3ModelDir || ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          localMedia: {
                            mfluxBin: settings.localMedia?.mfluxBin || "mflux-generate",
                            mfluxModel: settings.localMedia?.mfluxModel || "schnell",
                            mfluxQuantize: settings.localMedia?.mfluxQuantize || 4,
                            h3Bin: settings.localMedia?.h3Bin || "h3",
                            h3ModelDir: e.target.value,
                          },
                        })
                      }
                      placeholder="/path/to/minimax-h3-gguf"
                      className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                    />
                  </div>
                </div>
              </section>

              {/* External MCP Servers */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                    <Server className="h-3.5 w-3.5" />
                    External MCP Servers
                  </h3>
                  <button
                    onClick={addMcpServer}
                    className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:border-[#161614]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Server
                  </button>
                </div>

                {settings.mcpServers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#DAD6CC] p-5 text-center text-xs text-[#8A877E]">
                    No external MCP servers configured.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {settings.mcpServers.map((srv) => (
                      <div
                        key={srv.id}
                        className="space-y-2.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={srv.name}
                            onChange={(e) =>
                              updateServer(srv.id, { name: e.target.value })
                            }
                            className="flex-1 rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614]"
                          />
                          <select
                            value={srv.transport}
                            onChange={(e) =>
                              updateServer(srv.id, {
                                transport: e.target.value as "stdio" | "http",
                              })
                            }
                            className="rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                          >
                            <option value="stdio">stdio</option>
                            <option value="http">HTTP / SSE</option>
                          </select>
                          <button
                            onClick={() => handleDiscover(srv)}
                            disabled={discoveringId === srv.id}
                            className="flex items-center gap-1 rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                discoveringId === srv.id ? "animate-spin" : ""
                              }`}
                            />
                            Discover
                          </button>
                          <button
                            onClick={() => removeServer(srv.id)}
                            className="rounded p-1.5 text-[#8A877E] hover:text-[#C84B31]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {srv.transport === "stdio" ? (
                          <div className="grid gap-2 md:grid-cols-3">
                            <input
                              type="text"
                              aria-label={`Command for ${srv.name || "MCP server"}`}
                              placeholder="Command"
                              value={srv.command || ""}
                              onChange={(e) =>
                                updateServer(srv.id, { command: e.target.value })
                              }
                              className="rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs"
                            />
                            <input
                              type="text"
                              aria-label={`Arguments for ${srv.name || "MCP server"}`}
                              placeholder="Args"
                              value={(srv.args || []).join(" ")}
                              onChange={(e) =>
                                updateServer(srv.id, {
                                  args: e.target.value.split(/\s+/).filter(Boolean),
                                })
                              }
                              className="rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs md:col-span-2"
                            />
                          </div>
                        ) : (
                          <input
                            type="text"
                            aria-label={`Server URL for ${srv.name || "MCP server"}`}
                            placeholder="https://..."
                            value={srv.url || ""}
                            onChange={(e) =>
                              updateServer(srv.id, { url: e.target.value })
                            }
                            className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#E5E2DA] bg-[#FAF9F6] px-6 py-3.5">
          <button
            onClick={onClose}
            className="rounded-md px-3.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:bg-[#EFECE6]"
          >
            Close
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !settings}
            className="rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
