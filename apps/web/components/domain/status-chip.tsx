import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "warn" | "danger" | "neutral";

const toneConfig = {
  ok: {
    label: "Terpenuhi",
    Icon: CheckCircle2,
    className: "bg-ok-bg text-ok",
  },
  warn: {
    label: "Perlu dicek",
    Icon: AlertTriangle,
    className: "bg-warn-bg text-warn",
  },
  danger: {
    label: "Tidak terpenuhi",
    Icon: XCircle,
    className: "bg-danger-bg text-danger",
  },
  neutral: {
    label: "Tidak disebutkan",
    Icon: MinusCircle,
    className: "bg-cloud text-ink-muted",
  },
} as const;

export function StatusChip({
  tone,
  children,
  className,
}: {
  tone: StatusTone;
  children?: React.ReactNode;
  className?: string;
}) {
  const config = toneConfig[tone];
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex min-h-6 items-center gap-1 rounded-pill px-2 font-body text-xs font-semibold",
        config.className,
        className,
      )}
    >
      <config.Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {children ?? config.label}
    </span>
  );
}
