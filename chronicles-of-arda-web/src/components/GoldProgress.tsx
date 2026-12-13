export function GoldProgress({ label, value, max = 100 }: { label: string; value: number; max?: number }) {
  const current = Math.max(0, Math.min(value, max));
  return (
    <div
      className="gold-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={current}
      aria-valuemin={0}
      aria-valuemax={max}
      data-complete={current === max}
    >
      <span style={{ width: `${(current / max) * 100}%` }} />
    </div>
  );
}
