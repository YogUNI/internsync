import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";

import type { StatusTone } from "./status-chip";

const bannerConfig = {
  ok: {
    Icon: CheckCircle2,
    className: "border-l-ok",
  },
  warn: {
    Icon: AlertTriangle,
    className: "border-l-warn",
  },
  danger: {
    Icon: XCircle,
    className: "border-l-danger",
  },
  neutral: {
    Icon: MinusCircle,
    className: "border-l-line-strong",
  },
} as const;

export function EligibilityBanner({
  tone,
  title,
  description,
}: {
  tone: StatusTone;
  title: string;
  description: string;
}) {
  const config = bannerConfig[tone];

  return (
    <section
      data-testid="eligibility-banner"
      data-tone={tone}
      className={cn(
        "flex items-start gap-3 rounded-sm border border-line border-l-[6px] bg-white p-4",
        config.className,
      )}
    >
      <config.Icon className="mt-0.5 size-5 shrink-0 text-navy" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <h2 className="font-head text-lg text-navy">{title}</h2>
        <p className="font-body text-sm text-ink-muted">{description}</p>
      </div>
    </section>
  );
}
