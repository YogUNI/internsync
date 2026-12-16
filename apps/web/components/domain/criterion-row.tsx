import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import type { StatusTone } from "./status-chip";

const gutterConfig = {
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
  neutral: "bg-line-strong",
} as const;

export function CriterionRow({
  tone,
  title,
  reason,
  action,
}: {
  tone: StatusTone;
  title: string;
  reason: string;
  action?: { label: string; href: string };
}) {
  return (
    <div
      data-testid="criterion-row"
      data-tone={tone}
      className="flex gap-3 border-b border-line py-3 last:border-b-0"
    >
      <span
        aria-hidden="true"
        className={cn("mt-1 h-full min-h-10 w-1.5 shrink-0 rounded-pill", gutterConfig[tone])}
      />
      <div className="flex flex-1 flex-col gap-1">
        <p className="font-body text-sm font-semibold text-ink">{title}</p>
        <p className="font-body text-sm text-ink-muted">{reason}</p>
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
