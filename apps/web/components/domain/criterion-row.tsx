import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MinusCircle,
  XCircle,
} from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import type { StatusTone } from "./status-chip";

const toneConfig = {
  ok: {
    bar: "bg-ok",
    badge: "bg-ok-bg text-ok",
    Icon: CheckCircle2,
  },
  warn: {
    bar: "bg-warn",
    badge: "bg-warn-bg text-warn",
    Icon: AlertTriangle,
  },
  danger: {
    bar: "bg-danger",
    badge: "bg-danger-bg text-danger",
    Icon: XCircle,
  },
  neutral: {
    bar: "bg-line-strong",
    badge: "bg-cloud text-ink-muted",
    Icon: MinusCircle,
  },
} as const;

export function CriterionRow({
  tone,
  title,
  reason,
  action,
  statusLabel,
  requirement,
  profileValue,
}: {
  tone: StatusTone;
  title: string;
  reason: string;
  action?: { label: string; href: string };
  statusLabel?: string;
  requirement?: string;
  profileValue?: string;
}) {
  const config = toneConfig[tone];
  const Icon = config.Icon;

  return (
    <div
      data-testid="criterion-row"
      data-tone={tone}
      className="flex gap-3 border-b border-line py-4 last:border-b-0"
    >
      <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-7 items-center justify-center rounded-pill",
            config.badge,
          )}
        >
          <Icon className="size-4" strokeWidth={2} />
        </span>
        <span
          aria-hidden="true"
          className={cn("w-1 flex-1 rounded-pill opacity-60", config.bar)}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-head text-sm font-semibold text-navy">{title}</p>
          {statusLabel ? (
            <span
              className={cn(
                "inline-flex items-center rounded-pill px-2.5 py-0.5 font-body text-xs font-semibold",
                config.badge,
              )}
            >
              {statusLabel}
            </span>
          ) : null}
        </div>

        <p className="font-body text-sm leading-relaxed text-ink-muted">
          {reason}
        </p>

        {requirement || profileValue ? (
          <div className="flex flex-wrap gap-2 pt-0.5">
            {requirement ? (
              <span className="rounded-sm border border-line bg-cloud/60 px-2.5 py-1 font-mono text-xs text-navy">
                Syarat: {requirement}
              </span>
            ) : null}
            {profileValue ? (
              <span className="rounded-sm border border-line bg-white px-2.5 py-1 font-mono text-xs text-ink-muted">
                Profilmu: {profileValue}
              </span>
            ) : null}
          </div>
        ) : null}

        {action ? (
          <Link
            href={action.href}
            className="inline-flex min-h-11 w-fit items-center gap-1 font-body text-sm font-semibold text-action hover:underline"
          >
            {action.label}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}
