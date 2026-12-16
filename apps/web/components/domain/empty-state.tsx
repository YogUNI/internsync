import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-line-strong bg-white p-6">
      <span className="flex size-11 items-center justify-center rounded-pill bg-cloud">
        <Icon className="size-5 text-navy" aria-hidden="true" />
      </span>
      <h2 className="font-head text-lg text-navy">{title}</h2>
      <p className="max-w-prose font-body text-sm text-ink-muted">{description}</p>
      {action}
    </div>
  );
}
