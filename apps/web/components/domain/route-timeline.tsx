import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export type TimelineState = "done" | "now" | "next";

export type TimelineItem = {
  key: string;
  label: string;
  date: string;
  state: TimelineState;
};

const dotConfig = {
  done: "border-ok bg-ok text-white",
  now: "border-blue bg-blue text-white ring-4 ring-cloud",
  next: "border-line-strong bg-white text-transparent",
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
      aria-label={
        orientation === "horizontal" ? "Jalur tenggat persiapan" : undefined
      }
      className={cn(
        "flex",
        orientation === "vertical"
          ? "flex-col gap-0"
          : "flex-row overflow-x-auto pb-2",
      )}
    >
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <li
            key={item.key}
            data-state={item.state}
            className={cn(
              "relative flex",
              orientation === "vertical"
                ? "flex-row gap-3 pb-5 last:pb-0"
                : "min-w-44 flex-1 flex-col pr-4 last:pr-0",
            )}
          >
            {orientation === "horizontal" ? (
              <div className="mb-3 flex items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    "z-10 flex size-5 shrink-0 items-center justify-center rounded-pill border-2",
                    dotConfig[item.state],
                  )}
                >
                  {item.state === "done" ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : item.state === "now" ? (
                    <span className="size-1.5 rounded-pill bg-white" />
                  ) : null}
                </span>
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-0.5 flex-1",
                      item.state === "done" ? "bg-ok" : "bg-line",
                    )}
                  />
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-pill border-2",
                    dotConfig[item.state],
                  )}
                >
                  {item.state === "done" ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : item.state === "now" ? (
                    <span className="size-1.5 rounded-pill bg-white" />
                  ) : null}
                </span>
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1 w-0.5 flex-1",
                      item.state === "done" ? "bg-ok" : "bg-line",
                    )}
                  />
                ) : null}
              </div>
            )}

            <div className="flex min-w-0 flex-col gap-0.5">
              <p
                className={cn(
                  "line-clamp-2 font-body text-sm font-semibold leading-snug",
                  item.state === "now" ? "text-action" : "text-navy",
                )}
              >
                {item.label}
              </p>
              <p className="font-mono text-xs text-ink-muted">{item.date}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
