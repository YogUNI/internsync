"use client";

import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export function TaskItem({
  title,
  due,
  urgent,
  source,
  checked,
  onCheckedChange,
}: {
  title: string;
  due: string;
  urgent?: boolean;
  source?: string | null;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-sm border transition-colors",
          checked
            ? "border-action bg-action text-white"
            : "border-line-strong bg-white text-transparent hover:border-action",
        )}
      >
        <Check className="size-5" aria-hidden="true" />
      </button>

      <div className="flex flex-1 flex-col gap-1 py-1">
        <p
          className={cn(
            "font-body text-sm font-medium text-ink",
            checked && "text-ink-muted line-through",
          )}
        >
          {title}
        </p>
        <div className="flex flex-wrap items-center gap-2 font-body text-xs text-ink-muted">
          <span>{due}</span>
          {urgent ? (
            <span className="rounded-pill bg-warn-bg px-2 py-0.5 font-semibold text-warn">
              Mendesak
            </span>
          ) : null}
          {source ? (
            <span className="rounded-pill bg-cloud px-2 py-0.5">{source}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
