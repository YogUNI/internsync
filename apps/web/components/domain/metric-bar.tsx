export function MetricBar({
  label,
  value,
  display,
  hint,
}: {
  label: string;
  value: number;
  display?: string;
  hint?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-body text-sm font-medium text-ink">{label}</p>
        <p className="font-mono text-sm text-navy">{display ?? `${clamped}%`}</p>
      </div>
      <div
        data-testid="metric-bar"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-2 w-full overflow-hidden rounded-pill bg-line"
      >
        <div
          data-testid="metric-fill"
          className="h-full rounded-pill bg-blue"
          style={{ width: `${clamped}%` }}
        />
      </div>
      {hint ? (
        <p className="font-body text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}
