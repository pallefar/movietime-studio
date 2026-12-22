"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  ExternalLink,
  HardDrive,
  Lock,
  Monitor,
  Radio,
} from "lucide-react";
import { MovieTimeCrest, ThemeToggle } from "@/components/ui/StudioBrand";

export default function StudioLoginPage() {
  const router = useRouter();
  const [cloudUrl, setCloudUrl] = useState("https://studio.chroniclesofarda.com");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const handleOpenCloudSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const target = `${cloudUrl.replace(/\/+$/, "")}/login`;
    setNote(`Opening Cloud Studio Control Plane (${target}) in a new tab. Local Studio remains directly open without sign-in.`);
    window.open(target, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#161614] lg:grid lg:grid-cols-12">
      {/* Left Architectural Screening-Room Showcase */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#121110] px-8 py-10 text-[#F3EFE6] lg:col-span-5 lg:px-12 lg:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              "radial-gradient(640px 380px at 15% 0%, rgba(223,94,67,0.18), transparent 62%), radial-gradient(540px 380px at 85% 95%, rgba(223,188,117,0.15), transparent 60%)",
          }}
        />
        <div className="relative z-10 space-y-8">
          <div className="flex items-center gap-3">
            <MovieTimeCrest size={38} />
            <div>
              <div className="font-editorial text-lg font-normal tracking-tight text-[#F3EFE6]">
                MovieTime Studio
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#DFBC75]">
                Cinema Production Control Plane
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4">
            <h1 className="font-editorial text-3xl font-normal leading-tight text-[#F3EFE6] sm:text-4xl">
              Direct, render, and ship cinema across every machine.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-[#ADA79B]">
              One unified atelier spanning your Mac M5 Max MLX workstation, Windows RTX 3090 render node, and Cloudflare Global Edge Cloud Studio.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-6 text-xs">
            <div className="flex items-start gap-3">
              <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#DFBC75]" />
              <div>
                <div className="font-semibold text-[#F3EFE6]">Dual-GPU Fleet Orchestration</div>
                <div className="text-[#9E978B]">Native Apple MLX + NVIDIA CUDA 24 GB parallel episode workers.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#DF5E43]" />
              <div>
                <div className="font-semibold text-[#F3EFE6]">Zero-Egress R2 Cinema Vault</div>
                <div className="text-[#9E978B]">4K keyframes, C++ 3D motion guides, neural voiceovers &amp; Showdown masters.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Radio className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
              <div>
                <div className="font-semibold text-[#F3EFE6]">10-Tool MCP Server &amp; Help Coach</div>
                <div className="text-[#9E978B]">DeepSeek, Claude Desktop, Cursor, Codex CLI &amp; local Ollama automation.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 font-mono text-[10px] text-[#8E877B]">
          <span>PBKDF2-SHA256 · HMAC SESSION</span>
          <span>LOCAL :3100 · COMPANION :8789</span>
        </div>
      </aside>

      {/* Right Access & Cloud Control Plane Card */}
      <main className="flex flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-7 lg:px-16 lg:py-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] transition hover:border-[#C84B31]"
          >
            Enter Local Studio
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto my-10 w-full max-w-md rounded-2xl border border-[#E5E2DA] bg-white p-7 shadow-xs sm:p-8">
          <div className="mb-5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C9C2] bg-[#FDF6F4] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <Lock className="h-3 w-3" /> Cloud &amp; Node Access
            </span>
            <span className="font-mono text-[10px] text-[#8A877E]">Optional Sign-In</span>
          </div>

          <h2 className="font-editorial text-2xl font-normal text-[#161614]">
            Sign in to Studio Cloud
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5E5C55]">
            Local Studio runs openly on your workstation without an account. Sign in to Cloud Studio when managing remote GPU queues, R2 media, or channel publishing.
          </p>

          {note && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{note}</span>
            </div>
          )}

          <form onSubmit={handleOpenCloudSignIn} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="login-cloud-url"
                className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]"
              >
                Cloud Studio Endpoint
              </label>
              <input
                id="login-cloud-url"
                type="url"
                value={cloudUrl}
                onChange={(e) => setCloudUrl(e.target.value)}
                required
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#161614]"
              />
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]"
              >
                Admin Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="karsten.haldan@gmail.com"
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#161614]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Entered securely on Cloud Studio /login"
                  className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] py-2.5 pr-10 pl-3 text-sm text-[#161614]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-1.5 my-auto inline-flex h-7 w-7 items-center justify-center rounded text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C84B31] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#AE3D26]"
            >
              Open Cloud Studio Sign In
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#E5E2DA] pt-4">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
            >
              <ArrowRight className="h-3.5 w-3.5 text-[#C84B31]" />
              Local Library
            </button>
            <a
              href="http://127.0.0.1:8789"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
            >
              <Monitor className="h-3.5 w-3.5 text-[#C84B31]" />
              GPU Companion
            </a>
          </div>
        </div>

        <div className="text-center font-mono text-[11px] text-[#8A877E]">
          MovieTime Studio Atelier · Shared Light &amp; Obsidian Screening Room Theme
        </div>
      </main>
    </div>
  );
}
