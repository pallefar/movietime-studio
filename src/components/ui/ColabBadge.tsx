"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cloud } from "lucide-react";
import type { ColabStatus } from "@/lib/colab";

/** Colab at a glance in every header, because a GPU left on keeps using units. */
export function ColabBadge() {
  const [status, setStatus] = useState<ColabStatus | null>(null);
  const running = status?.activeCount ?? 0;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/colab", { cache: "no-store" });
        if (res.ok && !cancelled) setStatus((await res.json()) as ColabStatus);
      } catch {
        // the next check will try again
      }
    };
    void load();
    const timer = setInterval(load, running > 0 ? 60_000 : 300_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [running]);

  if (!status || status.state === "not_installed") return null;
  const connected = status.state === "connected";
  const text = !connected
    ? status.state === "signed_out"
      ? "Colab signed out"
      : "Colab not reachable"
    : running > 0
      ? `Colab on, ${(status.ratePerHour ?? 0).toFixed(1)} units/h`
      : `Colab ${Math.floor(status.balance ?? 0).toLocaleString("en-US")}`;

  return (
    <Link
      href="/control-room"
      title={connected && running === 0 ? "Compute units left. No Colab GPU is running." : "Open the Control Room"}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium ${
        connected && running === 0
          ? "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#CBC7BC]"
          : "border-[#E5C9C2] bg-[#FDF6F4] font-semibold text-[#C84B31] hover:border-[#C84B31]"
      }`}
    >
      <Cloud className="h-3.5 w-3.5" />
      {text}
    </Link>
  );
}
