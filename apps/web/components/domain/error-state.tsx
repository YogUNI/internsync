import { AlertTriangle } from "lucide-react";

export function ErrorState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-lg border border-danger bg-danger-bg p-6"
    >
      <span className="flex size-11 items-center justify-center rounded-pill bg-white">
        <AlertTriangle className="size-5 text-danger" aria-hidden="true" />
      </span>
      <h2 className="font-head text-lg text-navy">{title}</h2>
      <p className="max-w-prose font-body text-sm text-ink">{description}</p>
      {action}
    </div>
  );
}
