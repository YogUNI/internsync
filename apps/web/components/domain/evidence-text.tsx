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
  className,
}: {
  text: string;
  highlights: Highlight[];
  activeId?: string | null;
  onHighlightFocus?: (id: string) => void;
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
    parts.push(
      <mark
        key={highlight.id}
        data-highlight-id={highlight.id}
        data-active={activeId === highlight.id ? "true" : undefined}
        tabIndex={0}
        onFocus={() => onHighlightFocus?.(highlight.id)}
        onMouseEnter={() => onHighlightFocus?.(highlight.id)}
        className="rounded-sm bg-hl px-0.5 text-inherit data-[active=true]:bg-hl-strong"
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
        className ?? "whitespace-pre-line font-body text-sm leading-relaxed text-ink"
      }
    >
      {parts}
    </p>
  );
}
