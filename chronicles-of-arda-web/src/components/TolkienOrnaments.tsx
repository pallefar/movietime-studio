export function FiligreeDivider({ label, className = "" }: { label?: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-4 ${className}`} aria-hidden={!label}>
      <svg className="h-3 w-24 text-[#C8A15A]/60 sm:w-40" viewBox="0 0 180 14" fill="none">
        <path d="M0 7 H148" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.65" />
        <path d="M148 7 C155 2 162 2 169 7 C162 12 155 12 148 7 Z" stroke="currentColor" strokeWidth="0.9" />
        <circle cx="176" cy="7" r="1.6" fill="currentColor" />
      </svg>

      {label ? (
        <span className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.28em] text-[#C8A15A]">
          {label}
        </span>
      ) : (
        <svg className="h-5 w-5 text-[#E7CA88]" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 1 L14.4 9.6 L23 12 L14.4 14.4 L12 23 L9.6 14.4 L1 12 L9.6 9.6 Z"
            fill="currentColor"
            fillOpacity="0.85"
          />
        </svg>
      )}

      <svg className="h-3 w-24 rotate-180 text-[#C8A15A]/60 sm:w-40" viewBox="0 0 180 14" fill="none">
        <path d="M0 7 H148" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.65" />
        <path d="M148 7 C155 2 162 2 169 7 C162 12 155 12 148 7 Z" stroke="currentColor" strokeWidth="0.9" />
        <circle cx="176" cy="7" r="1.6" fill="currentColor" />
      </svg>
    </div>
  );
}

export function CornerFlourishes() {
  const corner = (pos: string, rot: string) => (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute h-8 w-8 text-[#C8A15A]/55 ${pos} ${rot}`}
      viewBox="0 0 36 36"
      fill="none"
    >
      <path d="M2 34 V8 C2 4.5 4.5 2 8 2 H34" stroke="currentColor" strokeWidth="1.1" />
      <path d="M6 26 V10 C6 7.5 7.5 6 10 6 H26" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
      <circle cx="9.5" cy="9.5" r="1.5" fill="currentColor" />
    </svg>
  );

  return (
    <>
      {corner("left-2 top-2", "")}
      {corner("right-2 top-2", "rotate-90")}
      {corner("right-2 bottom-2", "rotate-180")}
      {corner("left-2 bottom-2", "-rotate-90")}
    </>
  );
}

export function WaxSealBadge({ text = "ARDA" }: { text?: string }) {
  return (
    <div className="relative inline-flex h-16 w-16 shrink-0 items-center justify-center">
      <svg viewBox="0 0 72 72" className="h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]">
        <defs>
          <radialGradient id="waxGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#B83B33" />
            <stop offset="65%" stopColor="#7C1F1A" />
            <stop offset="100%" stopColor="#4A110E" />
          </radialGradient>
        </defs>
        <path
          d="M36 4 C42 4 46 7 52 8 C58 9 62 14 64 20 C66 26 69 31 68 37 C67 43 65 49 61 54 C57 59 52 63 46 65 C40 67 34 69 28 66 C22 63 16 61 12 56 C8 51 5 45 5 39 C5 33 4 27 7 21 C10 15 14 10 20 8 C26 6 30 4 36 4 Z"
          fill="url(#waxGrad)"
          stroke="#D6AE66"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <circle cx="36" cy="36" r="22" fill="none" stroke="#E7CA88" strokeOpacity="0.55" strokeWidth="1" />
        <path
          d="M36 19 L38.6 31.4 L51 34 L38.6 36.6 L36 49 L33.4 36.6 L21 34 L33.4 31.4 Z"
          fill="#E7CA88"
          fillOpacity="0.88"
        />
      </svg>
      <span className="sr-only">{text} Wax Seal</span>
    </div>
  );
}

export function StarOfFeanor({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M16 1 L18.5 11.5 L27 5 L20.5 13.5 L31 16 L20.5 18.5 L27 27 L18.5 20.5 L16 31 L13.5 20.5 L5 27 L11.5 18.5 L1 16 L11.5 13.5 L5 5 L13.5 11.5 Z"
        fill="currentColor"
      />
    </svg>
  );
}
