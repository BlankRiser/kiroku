import {
  getCachedHighlightedCode,
  type HighlightedCodeResult,
  highlightCodeToTokens,
} from "@kiroku/shared/utils/shiki";
import { decodeMarkdownTextEntities } from "@kiroku/shared/utils/urls";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { cn } from "@kiroku/ui/lib/utils";
import { Check, Copy } from "lucide-react";
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { useTheme } from "@/components/theme-provider";

const LANGUAGE_CLASS_REGEX = /language-([a-zA-Z0-9_-]+)/;
const TRAILING_NEWLINE_REGEX = /\n$/;
const BARE_URL_TOKEN_REGEX = /(?<!\]\()https?:\/\/[^\s<>()[\]"']+/gi;
const TRAILING_URL_PUNCT_REGEX = /[.,;:!?)'"]+$/;
const EMPTY_BULLET_LINE_REGEX = /^\s*(?:[-*+]|\d+\.)\s*$/;
const CODE_SEGMENT_SPLIT_REGEX = /(```[\s\S]*?```|`[^`\n]+`)/g;
const COLLAPSE_BLANKS_REGEX = /\n{3,}/g;

function normalizeHttpUrl(rawUrl: string): string {
  try {
    return new URL(rawUrl).toString();
  } catch {
    return rawUrl;
  }
}

function stripHiddenUrlsFromText(
  text: string,
  hiddenBareUrls: ReadonlySet<string>
): string {
  const withoutBareUrls = text.replace(BARE_URL_TOKEN_REGEX, (match) => {
    const cleaned = match.replace(TRAILING_URL_PUNCT_REGEX, "");
    if (hiddenBareUrls.has(normalizeHttpUrl(cleaned))) {
      return "";
    }
    return match;
  });

  const cleanedLines: string[] = [];
  for (const line of withoutBareUrls.split("\n")) {
    if (EMPTY_BULLET_LINE_REGEX.test(line)) {
      continue;
    }
    const trimmed = line.trim();
    cleanedLines.push(trimmed === "" ? "" : line);
  }

  return cleanedLines.join("\n").replace(COLLAPSE_BLANKS_REGEX, "\n\n").trim();
}

function prepareDisplayMarkdown(
  content: string,
  hiddenBareUrls?: ReadonlySet<string>
): string {
  const decoded = decodeMarkdownTextEntities(content);
  if (!hiddenBareUrls || hiddenBareUrls.size === 0) {
    return decoded;
  }

  return decoded
    .split(CODE_SEGMENT_SPLIT_REGEX)
    .map((segment, index) =>
      index % 2 === 1
        ? segment
        : stripHiddenUrlsFromText(segment, hiddenBareUrls)
    )
    .join("")
    .trim();
}

interface MemoMarkdownProps {
  checkboxOffset?: number;
  className?: string;
  content: string;
  hiddenBareUrls?: ReadonlySet<string>;
  onToggleCheckbox?: (checkboxIndex: number) => void;
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const { resolvedMode } = useTheme();
  const [copied, setCopied] = useState(false);
  const rawCode = String(children ?? "").replace(TRAILING_NEWLINE_REGEX, "");
  const langMatch = LANGUAGE_CLASS_REGEX.exec(className ?? "");
  const language = langMatch?.[1];

  const [highlighted, setHighlighted] = useState<HighlightedCodeResult | null>(
    () => getCachedHighlightedCode(rawCode, language, resolvedMode)
  );

  useEffect(() => {
    const cached = getCachedHighlightedCode(rawCode, language, resolvedMode);
    if (cached) {
      setHighlighted(cached);
      return;
    }

    let cancelled = false;
    highlightCodeToTokens(rawCode, language, resolvedMode)
      .then((result) => {
        if (!cancelled) {
          setHighlighted(result);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [language, rawCode, resolvedMode]);

  const handleCopy = useCallback(async () => {
    try {
      await copyTextToClipboard(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  }, [rawCode]);

  return (
    <div className="group/code my-2.5 overflow-hidden rounded-xl border border-border bg-muted/60">
      <div className="flex items-center justify-between border-border/70 border-b bg-muted/80 px-3 py-1.5 text-muted-foreground text-xs">
        <span className="font-mono text-[11px] uppercase tracking-wider">
          {language ?? "code"}
        </span>
        <button
          aria-label="Copy code block"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors hover:bg-background/80 hover:text-foreground"
          onClick={handleCopy}
          type="button"
        >
          {copied ? (
            <>
              <Check className="size-3 text-primary" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed">
        <code className={className}>
          {highlighted ? (
            highlighted.lines.map((line, lineIndex) => {
              const lineKey = `l-${lineIndex}`;
              return (
                <Fragment key={lineKey}>
                  {lineIndex > 0 ? "\n" : null}
                  {line.map((token, tokenIndex) => {
                    const tokenKey = `t-${lineIndex}-${tokenIndex}`;
                    const style: React.CSSProperties = {};
                    if (token.color) {
                      style.color = token.color;
                    }
                    if (token.italic) {
                      style.fontStyle = "italic";
                    }
                    if (token.bold) {
                      style.fontWeight = 600;
                    }
                    if (token.underline) {
                      style.textDecoration = "underline";
                    }
                    return (
                      <span key={tokenKey} style={style}>
                        {token.content}
                      </span>
                    );
                  })}
                </Fragment>
              );
            })
          ) : (
            <span>{rawCode}</span>
          )}
        </code>
      </pre>
    </div>
  );
}

function stopLinkPropagation(event: React.MouseEvent) {
  event.stopPropagation();
}

export const MemoMarkdown = memo(function MemoMarkdownInner({
  content,
  className,
  hiddenBareUrls,
  onToggleCheckbox,
  checkboxOffset = 0,
}: MemoMarkdownProps) {
  const toggleRef = useRef(onToggleCheckbox);
  toggleRef.current = onToggleCheckbox;
  const hiddenUrlsRef = useRef(hiddenBareUrls);
  hiddenUrlsRef.current = hiddenBareUrls;
  const checkboxCounterRef = useRef(checkboxOffset);
  checkboxCounterRef.current = checkboxOffset;

  const displayContent = useMemo(
    () => prepareDisplayMarkdown(content, hiddenBareUrls),
    [content, hiddenBareUrls]
  );

  const handleCheckboxChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      event.stopPropagation();
      const idx = Number(event.currentTarget.dataset.checkboxIndex);
      if (!Number.isNaN(idx)) {
        toggleRef.current?.(idx);
      }
    },
    []
  );

  const components = useMemo<Components>(
    () => ({
      h1: ({ children }) => (
        <h1 className="mt-3 mb-1.5 font-heading font-semibold text-foreground text-lg first:mt-0">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="mt-2.5 mb-1 font-heading font-semibold text-base text-foreground first:mt-0">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="mt-2 mb-1 font-heading font-semibold text-foreground text-sm first:mt-0">
          {children}
        </h3>
      ),
      h4: ({ children }) => (
        <h4 className="mt-2 mb-1 font-semibold text-foreground text-sm first:mt-0">
          {children}
        </h4>
      ),
      p: ({ children }) => (
        <p className="my-2 whitespace-pre-line break-words text-[15px] text-foreground/95 leading-[1.68] first:mt-0 last:mb-0">
          {children}
        </p>
      ),
      a: ({ href, children }) => {
        if (
          href &&
          hiddenUrlsRef.current?.has(normalizeHttpUrl(href)) &&
          typeof children === "string" &&
          normalizeHttpUrl(children.trim()) === normalizeHttpUrl(href)
        ) {
          return null;
        }
        return (
          <a
            className="wrap-anywhere font-medium text-primary underline decoration-primary/35 underline-offset-3 transition-colors hover:decoration-primary"
            href={href}
            onClick={stopLinkPropagation}
            rel="noopener noreferrer"
            target="_blank"
          >
            {children}
          </a>
        );
      },
      ul: ({ children, className: listClassName }) => {
        const isTaskList = listClassName?.includes("contains-task-list");
        return (
          <ul
            className={cn(
              "my-2 space-y-1.5 text-[15px] leading-[1.68]",
              isTaskList ? "list-none pl-0" : "list-disc pl-5",
              listClassName
            )}
          >
            {children}
          </ul>
        );
      },
      ol: ({ children }) => (
        <ol className="my-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-[1.68]">
          {children}
        </ol>
      ),
      li: ({ children, className: itemClassName }) => {
        const isTaskItem = itemClassName?.includes("task-list-item");
        return (
          <li
            className={cn(
              "break-words",
              isTaskItem
                ? "flex items-start gap-2.5 has-[input:checked]:text-muted-foreground has-[input:checked]:line-through"
                : undefined,
              itemClassName
            )}
          >
            {children}
          </li>
        );
      },
      input: ({ type, checked }) => {
        if (type !== "checkbox") {
          return null;
        }
        const currentIndex = checkboxCounterRef.current;
        checkboxCounterRef.current += 1;
        const isChecked = Boolean(checked);

        return (
          <span className="relative mt-[5px] inline-flex size-4 shrink-0 items-center justify-center">
            <input
              aria-label={
                isChecked ? "Mark task incomplete" : "Mark task complete"
              }
              checked={isChecked}
              className={cn(
                "peer size-4 appearance-none rounded-[5px] border border-input bg-background transition-colors checked:border-primary checked:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                toggleRef.current ? "cursor-pointer" : "cursor-default"
              )}
              data-checkbox-index={currentIndex}
              disabled={!toggleRef.current}
              onChange={handleCheckboxChange}
              type="checkbox"
            />
            <Check
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 stroke-[2.75] text-primary-foreground opacity-0 transition-opacity peer-checked:opacity-100"
            />
          </span>
        );
      },
      blockquote: ({ children }) => (
        <blockquote className="my-2.5 border-border border-l pl-3.5 text-muted-foreground italic">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-3 border-border/70 border-t" />,
      code: ({ className: codeClassName, children }) => {
        const isBlock =
          Boolean(codeClassName?.startsWith("language-")) ||
          String(children).includes("\n");
        if (isBlock) {
          return <CodeBlock className={codeClassName}>{children}</CodeBlock>;
        }
        return (
          <code className="rounded-md border border-border/60 bg-muted/70 px-1.5 py-0.5 font-mono text-[13px] text-foreground">
            {children}
          </code>
        );
      },
      pre: ({ children }) => <>{children}</>,
      table: ({ children }) => (
        <div className="my-2.5 overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            {children}
          </table>
        </div>
      ),
      th: ({ children }) => (
        <th className="border-border border-b bg-muted/60 px-3 py-1.5 font-medium text-xs">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="border-border/60 border-b px-3 py-1.5 text-sm last:border-b-0">
          {children}
        </td>
      ),
    }),
    [handleCheckboxChange]
  );

  if (!displayContent) {
    return null;
  }

  return (
    <div className={cn("min-w-0 max-w-[68ch]", className)}>
      <Markdown components={components} remarkPlugins={[remarkGfm]}>
        {displayContent}
      </Markdown>
    </div>
  );
});
