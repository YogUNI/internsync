"use client";

import { Fragment, type ReactNode } from "react";

type MarkdownViewProps = {
  text: string;
  streaming?: boolean;
  onNavigate?: (href: string) => void;
};

const KNOWN_ROUTE_RE =
  /^\/(beranda|mulai|akun|hasil|kelayakan|peta|papan|latihan|privasi)(?:\/[a-z0-9_-]+)?(?:#[a-z0-9_-]+)?$/i;

const INLINE_TOKEN_RE =
  /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\/(?:beranda|mulai|akun|hasil|kelayakan|peta|papan|latihan|privasi)(?:\/[a-z0-9_-]+)?(?:#[a-z0-9_-]+)?)/gi;

function renderInline(
  line: string,
  keyPrefix: string,
  onNavigate?: (href: string) => void,
): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let idx = 0;
  const regex = new RegExp(INLINE_TOKEN_RE.source, "gi");

  let match = regex.exec(line);
  while (match !== null) {
    const token = match[0];
    if (match.index > lastIndex) {
      parts.push(
        <Fragment key={`${keyPrefix}-t-${idx++}`}>
          {line.slice(lastIndex, match.index)}
        </Fragment>,
      );
    }

    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-navy">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      const inner = token.slice(1, -1);
      if (onNavigate && KNOWN_ROUTE_RE.test(inner)) {
        parts.push(
          <button
            key={`${keyPrefix}-rc-${idx++}`}
            type="button"
            onClick={() => onNavigate(inner)}
            className="inline-flex items-center rounded-md border border-sky/50 bg-sky-soft/60 px-1.5 py-0.5 font-mono text-xs font-medium text-action underline-offset-2 hover:underline"
          >
            {inner}
          </button>,
        );
      } else {
        parts.push(
          <code
            key={`${keyPrefix}-c-${idx++}`}
            className="rounded-md border border-line bg-cloud px-1.5 py-0.5 font-mono text-xs text-navy"
          >
            {inner}
          </code>,
        );
      }
    } else if (onNavigate && KNOWN_ROUTE_RE.test(token)) {
      parts.push(
        <button
          key={`${keyPrefix}-r-${idx++}`}
          type="button"
          onClick={() => onNavigate(token)}
          className="inline-flex items-center rounded-md border border-sky/50 bg-sky-soft/60 px-1.5 py-0.5 font-mono text-xs font-medium text-action underline-offset-2 hover:underline"
        >
          {token}
        </button>,
      );
    } else {
      parts.push(<Fragment key={`${keyPrefix}-raw-${idx++}`}>{token}</Fragment>);
    }

    lastIndex = match.index + token.length;
    match = regex.exec(line);
  }

  if (lastIndex < line.length) {
    parts.push(<Fragment key={`${keyPrefix}-end`}>{line.slice(lastIndex)}</Fragment>);
  }
  return parts;
}

type Block =
  | { kind: "p"; lines: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] };

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === "ul") {
        prev.items.push(bulletMatch[1]);
      } else {
        blocks.push({ kind: "ul", items: [bulletMatch[1]] });
      }
      continue;
    }

    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === "ol") {
        prev.items.push(orderedMatch[1]);
      } else {
        blocks.push({ kind: "ol", items: [orderedMatch[1]] });
      }
      continue;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    const contentLine = headingMatch ? `**${headingMatch[1]}**` : trimmed;
    blocks.push({ kind: "p", lines: [contentLine] });
  }

  return blocks;
}

/**
 * Safe React Markdown renderer (zero dangerouslySetInnerHTML, zero external deps).
 * Renders bold, inline code, bullet/numbered lists, clickable INTERNSYNC routes,
 * and an optional streaming caret respecting prefers-reduced-motion.
 */
export function MarkdownView({ text, streaming, onNavigate }: MarkdownViewProps) {
  const blocks = parseBlocks(text);

  if (blocks.length === 0) {
    return streaming ? (
      <span
        aria-hidden="true"
        className="inline-block h-4 w-1.5 rounded-sm bg-action motion-safe:animate-pulse"
      />
    ) : null;
  }

  return (
    <div className="space-y-2 break-words text-sm leading-relaxed text-ink">
      {blocks.map((block, bIdx) => {
        const isLast = bIdx === blocks.length - 1;
        if (block.kind === "ul") {
          return (
            <ul key={`b-${bIdx}`} className="list-disc space-y-1 pl-5">
              {block.items.map((item, iIdx) => (
                <li key={`ul-${bIdx}-${iIdx}`}>
                  {renderInline(item, `ul-${bIdx}-${iIdx}`, onNavigate)}
                  {streaming && isLast && iIdx === block.items.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="ml-1 inline-block h-3.5 w-1.5 align-middle rounded-sm bg-action motion-safe:animate-pulse"
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          );
        }
        if (block.kind === "ol") {
          return (
            <ol key={`b-${bIdx}`} className="list-decimal space-y-1 pl-5">
              {block.items.map((item, iIdx) => (
                <li key={`ol-${bIdx}-${iIdx}`}>
                  {renderInline(item, `ol-${bIdx}-${iIdx}`, onNavigate)}
                  {streaming && isLast && iIdx === block.items.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="ml-1 inline-block h-3.5 w-1.5 align-middle rounded-sm bg-action motion-safe:animate-pulse"
                    />
                  ) : null}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={`b-${bIdx}`}>
            {renderInline(block.lines.join(" "), `p-${bIdx}`, onNavigate)}
            {streaming && isLast ? (
              <span
                aria-hidden="true"
                className="ml-1 inline-block h-3.5 w-1.5 align-middle rounded-sm bg-action motion-safe:animate-pulse"
              />
            ) : null}
          </p>
        );
      })}
    </div>
  );
}
