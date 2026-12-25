import { cn } from "@/lib/utils";

export type TimelineState = "done" | "now" | "next";

export type TimelineItem = {
  key: string;
  label: string;
  date: string;
  state: TimelineState;
};

const dotConfig = {
  done: "bg-ok",
  now: "bg-blue ring-4 ring-cloud",
  next: "bg-line-strong",
} as const;

export function RouteTimeline({
  items,
  orientation = "vertical",
}: {
  items: TimelineItem[];
  orientation?: "vertical" | "horizontal";
}) {
  return (
    <ol
      data-testid="route-timeline"
      data-orientation={orientation}
      tabIndex={orientation === "horizontal" ? 0 : undefined}
      aria-label={orientation === "horizontal" ? "Jalur tenggat persiapan" : undefined}
      className={cn(
        "flex gap-4",
        orientation === "vertical"
          ? "flex-col"
          : "flex-row overflow-x-auto pb-2",
      )}
    >
      {items.map((item) => (
        <li
          key={item.key}
          data-state={item.state}
          className={cn(
            "relative flex gap-3",
            orientation === "vertical" ? "flex-row" : "min-w-40 flex-col",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "mt-1 size-3 shrink-0 rounded-pill",
              dotConfig[item.state],
            )}
          />
          <div className="flex flex-col">
            <p className="font-body text-sm font-semibold text-ink">
              {item.label}
            </p>
            <p className="font-mono text-xs text-ink-muted">{item.date}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
