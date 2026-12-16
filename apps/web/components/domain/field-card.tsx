import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";

import { StatusChip, type StatusTone } from "./status-chip";

export function FieldCard({
  label,
  value,
  tone,
  statusLabel,
  quote,
  onEdit,
}: {
  label: string;
  value: string;
  tone: StatusTone;
  statusLabel?: string;
  quote?: string;
  onEdit?: () => void;
}) {
  return (
    <article
      data-testid="field-card"
      className="flex flex-col gap-2 rounded-lg border border-line bg-white p-4"
    >
      <header className="flex items-start justify-between gap-2">
        <p className="font-mono text-xs tracking-wide text-ink-muted">{label}</p>
        <StatusChip tone={tone}>{statusLabel}</StatusChip>
      </header>

      <p className="font-head text-lg leading-snug text-navy">{value}</p>

      {quote ? (
        <blockquote className="border-l-2 border-sky pl-3 font-body text-sm text-ink-muted">
          “{quote}”
        </blockquote>
      ) : null}

      {onEdit ? (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onEdit}
            aria-label={`Ubah ${label}`}
            className="px-2"
          >
            <Pencil className="size-4" aria-hidden="true" />
            Ubah
          </Button>
        </div>
      ) : null}
    </article>
  );
}
