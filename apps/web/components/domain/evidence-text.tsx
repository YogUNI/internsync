export type Highlight = {
  id: string;
  start: number;
  end: number;
};

export function EvidenceText({
  text,
  highlights,
  activeId,
  onHighlightFocus,
  onHighlightClick,
  className,
}: {
  text: string;
  highlights: Highlight[];
  activeId?: string | null;
  onHighlightFocus?: (id: string) => void;
  onHighlightClick?: (id: string) => void;
  className?: string;
}) {
  const valid = highlights
    .filter(
      (item) =>
        item.start >= 0 && item.end <= text.length && item.end > item.start,
    )
    .sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (const highlight of valid) {
    if (highlight.start < cursor) continue;
    if (highlight.start > cursor) {
      parts.push(text.slice(cursor, highlight.start));
    }
    const isActive = activeId === highlight.id;
    parts.push(
      <mark
        key={`${highlight.id}-${highlight.start}-${highlight.end}`}
        data-highlight-id={highlight.id}
        data-active={isActive ? "true" : undefined}
        tabIndex={0}
        onFocus={() => onHighlightFocus?.(highlight.id)}
        onMouseEnter={() => onHighlightFocus?.(highlight.id)}
        onClick={() => {
          onHighlightFocus?.(highlight.id);
          onHighlightClick?.(highlight.id);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onHighlightFocus?.(highlight.id);
            onHighlightClick?.(highlight.id);
          }
        }}
        className="cursor-pointer rounded-sm bg-hl px-1 py-0.5 text-navy transition-colors duration-150 hover:bg-hl-strong focus-visible:bg-hl-strong data-[active=true]:bg-hl-strong data-[active=true]:font-semibold data-[active=true]:underline data-[active=true]:decoration-action data-[active=true]:decoration-2 data-[active=true]:underline-offset-2"
      >
        {text.slice(highlight.start, highlight.end)}
      </mark>,
    );
    cursor = highlight.end;
  }

  parts.push(text.slice(cursor));

  return (
    <p
      data-testid="evidence-text"
      className={
        className ??
        "whitespace-pre-line font-body text-sm leading-8 text-ink"
      }
    >
      {parts}
    </p>
  );
}
