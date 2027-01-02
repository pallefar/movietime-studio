import type { ReaderEngine } from "@/lib/trend-lab-reader";

/** Shared by the two halves of the Trend Lab page: studied videos and ads. */
export const FIELD =
  "w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:outline-none";
export const BUTTON =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40 disabled:hover:border-[#E5E2DA]";
export const PRIMARY =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE3D26] disabled:opacity-40";
export const LABEL = "block text-[11px] font-semibold text-[#5E5C55]";
export const CARD = "rounded-lg border border-[#E5E2DA] bg-white p-4";

export function EngineSelect({ readers, value, onChange, none, linkOnly }: { readers: ReaderEngine[]; value: string; onChange: (v: string) => void; none: string; linkOnly?: boolean }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} mt-1 font-normal`}>
      {readers.map((r) => (
        <option key={r.id} value={r.id} disabled={!r.ready || (linkOnly && r.id !== "gemini")}>
          {r.label}
          {r.ready ? "" : " (not set up)"}
        </option>
      ))}
      <option value="none" disabled={linkOnly}>
        {none}
      </option>
    </select>
  );
}

export const firstReady = (readers: ReaderEngine[]) => readers.find((r) => r.ready)?.id ?? "none";
