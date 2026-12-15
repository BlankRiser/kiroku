const CODE_TOKEN_SPLIT_REGEX = /(```[\s\S]*?```|`[^`\n]+`)/g;
const URL_REGEX = /https?:\/\/[^\s<>()[\]"']+/gi;
const TRAILING_URL_PUNCT_REGEX = /[.,;:!?)'"]+$/;
const EMPTY_BULLET_PREFIX_REGEX = /(?:^|\n)[ \t]*(?:[-*+]|\d+\.)[ \t]*$/;

const CHECKBOX_LINE_REGEX = /^[ \t]*[-*+][ \t]+\[[ xX]\]/gm;

export function normalizePreviewUrlKey(rawUrl: string): string {
  try {
    return new URL(rawUrl).toString();
  } catch {
    return rawUrl;
  }
}

export type InlineMemoSegment =
  | {
      checkboxOffset: number;
      key: string;
      text: string;
      type: "markdown";
    }
  | {
      key: string;
      normalizedUrl: string;
      type: "preview";
    };

function countTaskCheckboxes(markdown: string): number {
  const withoutCode = markdown.replace(CODE_TOKEN_SPLIT_REGEX, " ");
  const matches = withoutCode.match(CHECKBOX_LINE_REGEX);
  return matches ? matches.length : 0;
}

function stripTrailingEmptyBullet(text: string): string {
  return text.replace(EMPTY_BULLET_PREFIX_REGEX, "");
}

function pushMarkdownSegment(
  rawSegments: Array<
    | { text: string; type: "markdown" }
    | { normalizedUrl: string; type: "preview" }
  >,
  text: string
): void {
  const trimmed = text.trim();
  if (!trimmed) {
    return;
  }
  const previous = rawSegments.at(-1);
  if (previous && previous.type === "markdown") {
    previous.text = `${previous.text}\n\n${trimmed}`;
    return;
  }
  rawSegments.push({ type: "markdown", text: trimmed });
}

interface NonCodeScanState {
  buffer: string;
  chunk: string;
  cursor: number;
  pendingLinePreviews: string[];
  rawSegments: Array<
    | { text: string; type: "markdown" }
    | { normalizedUrl: string; type: "preview" }
  >;
  renderedUrls: Set<string>;
  visiblePreviewUrls: ReadonlySet<string>;
}

function flushLinePreviews(state: NonCodeScanState): void {
  if (state.pendingLinePreviews.length === 0) {
    return;
  }
  pushMarkdownSegment(state.rawSegments, state.buffer);
  state.buffer = "";
  for (const normalizedUrl of state.pendingLinePreviews) {
    state.rawSegments.push({ type: "preview", normalizedUrl });
  }
  state.pendingLinePreviews = [];
}

function appendTextWithLineBoundaries(
  state: NonCodeScanState,
  textSlice: string
): void {
  if (!textSlice) {
    return;
  }
  if (state.pendingLinePreviews.length === 0) {
    state.buffer += textSlice;
    return;
  }
  const newlineIndex = textSlice.indexOf("\n");
  if (newlineIndex === -1) {
    state.buffer += textSlice;
    return;
  }
  state.buffer += textSlice.slice(0, newlineIndex);
  flushLinePreviews(state);
  state.buffer += textSlice.slice(newlineIndex + 1);
}

function processNonCodeChunk(state: NonCodeScanState): void {
  URL_REGEX.lastIndex = 0;
  let match = URL_REGEX.exec(state.chunk);

  while (match !== null) {
    const [rawMatch] = match;
    const matchStart = match.index;
    const cleaned = rawMatch.replace(TRAILING_URL_PUNCT_REGEX, "");
    const normalized = normalizePreviewUrlKey(cleaned);
    const shouldRender =
      state.visiblePreviewUrls.has(normalized) &&
      !state.renderedUrls.has(normalized);

    if (!shouldRender) {
      match = URL_REGEX.exec(state.chunk);
      continue;
    }

    const beforeMatch = state.chunk.slice(state.cursor, matchStart);
    appendTextWithLineBoundaries(state, beforeMatch);

    const isMarkdownLink =
      state.chunk.slice(matchStart - 2, matchStart) === "](";
    state.renderedUrls.add(normalized);

    if (isMarkdownLink) {
      state.buffer += rawMatch;
      state.pendingLinePreviews.push(normalized);
      state.cursor = matchStart + rawMatch.length;
    } else {
      const cleanedBuffer = stripTrailingEmptyBullet(state.buffer);
      pushMarkdownSegment(state.rawSegments, cleanedBuffer);
      state.buffer = "";
      if (state.pendingLinePreviews.length > 0) {
        for (const pendingUrl of state.pendingLinePreviews) {
          state.rawSegments.push({
            type: "preview",
            normalizedUrl: pendingUrl,
          });
        }
        state.pendingLinePreviews = [];
      }
      state.rawSegments.push({ type: "preview", normalizedUrl: normalized });
      state.cursor = matchStart + cleaned.length;
    }

    match = URL_REGEX.exec(state.chunk);
  }

  const remaining = state.chunk.slice(state.cursor);
  appendTextWithLineBoundaries(state, remaining);
  flushLinePreviews(state);
}

export function buildInlineMemoSegments(
  content: string,
  visiblePreviewUrls: ReadonlySet<string>
): InlineMemoSegment[] {
  if (!content) {
    return [];
  }
  if (visiblePreviewUrls.size === 0) {
    return [
      { type: "markdown", text: content, checkboxOffset: 0, key: "md-0" },
    ];
  }

  const rawSegments: Array<
    | { text: string; type: "markdown" }
    | { normalizedUrl: string; type: "preview" }
  > = [];
  const renderedUrls = new Set<string>();
  const parts = content.split(CODE_TOKEN_SPLIT_REGEX);
  const scanState: NonCodeScanState = {
    buffer: "",
    chunk: "",
    cursor: 0,
    pendingLinePreviews: [],
    rawSegments,
    renderedUrls,
    visiblePreviewUrls,
  };

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? "";
    if (!part) {
      continue;
    }
    if (i % 2 === 1) {
      appendTextWithLineBoundaries(scanState, part);
      continue;
    }

    scanState.chunk = part;
    scanState.cursor = 0;
    processNonCodeChunk(scanState);
  }

  flushLinePreviews(scanState);
  pushMarkdownSegment(rawSegments, scanState.buffer);

  let markdownIndex = 0;
  let checkboxOffset = 0;
  const result: InlineMemoSegment[] = [];

  for (const segment of rawSegments) {
    if (segment.type === "preview") {
      result.push({
        type: "preview",
        normalizedUrl: segment.normalizedUrl,
        key: `preview:${segment.normalizedUrl}`,
      });
      continue;
    }

    result.push({
      type: "markdown",
      text: segment.text,
      checkboxOffset,
      key: `md:${markdownIndex}`,
    });
    checkboxOffset += countTaskCheckboxes(segment.text);
    markdownIndex += 1;
  }

  return result;
}

export function stripBarePreviewUrls(
  content: string,
  visiblePreviewUrls: ReadonlySet<string>
): string {
  if (!(content && visiblePreviewUrls.size > 0)) {
    return content;
  }
  const segments = buildInlineMemoSegments(content, visiblePreviewUrls);
  return segments
    .filter(
      (seg): seg is Extract<InlineMemoSegment, { type: "markdown" }> =>
        seg.type === "markdown"
    )
    .map((seg) => seg.text)
    .join("\n\n");
}
