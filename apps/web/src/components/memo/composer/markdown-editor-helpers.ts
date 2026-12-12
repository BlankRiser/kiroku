import { extractUrlsFromMarkdown } from "@kiroku/shared/utils/urls";

const HTTP_URL_REGEX = /^https?:\/\/\S+$/i;
const CHECKBOX_LINE_REGEX = /^(\s*[-*+]\s+\[)[ xX](\]\s*)(.*)$/;
const UNORDERED_LIST_REGEX = /^(\s*[-*+]\s+)(.*)$/;
const ORDERED_LIST_REGEX = /^(\s*)(\d+)([.)]\s+)(.*)$/;
const BLOCKQUOTE_REGEX = /^(\s*>\s?)(.*)$/;
const LIST_LINE_TEST_REGEX = /^\s*(?:[-*+]\s+|(?:\d+[.)]\s+)|>\s?)/;
const SLASH_TRIGGER_REGEX = /(?:^|\s)\/([a-z0-9-]*)$/i;
const HASHTAG_TRIGGER_REGEX = /(?:^|\s)#([^\s#]*)$/;
const WHITESPACE_SPLIT_REGEX = /\s+/;

export interface EditorEditResult {
  nextSelectionEnd: number;
  nextSelectionStart: number;
  nextValue: string;
}

export interface ActiveEditorTrigger {
  end: number;
  kind: "slash" | "tag";
  query: string;
  start: number;
}

export interface SlashCommandOption {
  description: string;
  id: string;
  keywords: readonly string[];
  label: string;
  shortcut?: string;
}

export const SLASH_COMMAND_OPTIONS: readonly SlashCommandOption[] = [
  {
    id: "todo",
    label: "Task checklist",
    description: "Insert a checkable to-do item",
    keywords: ["todo", "task", "check", "checkbox"],
    shortcut: "- [ ]",
  },
  {
    id: "bullet",
    label: "Bullet list",
    description: "Start a bulleted list",
    keywords: ["bullet", "list", "ul", "item"],
    shortcut: "-",
  },
  {
    id: "numbered",
    label: "Numbered list",
    description: "Start an ordered list",
    keywords: ["numbered", "ordered", "ol", "1"],
    shortcut: "1.",
  },
  {
    id: "heading",
    label: "Heading",
    description: "Insert a section heading",
    keywords: ["heading", "h2", "title", "section"],
    shortcut: "##",
  },
  {
    id: "quote",
    label: "Quote",
    description: "Highlight a quote or callout",
    keywords: ["quote", "blockquote", "callout"],
    shortcut: ">",
  },
  {
    id: "code",
    label: "Code block",
    description: "Insert a fenced code snippet",
    keywords: ["code", "snippet", "pre", "fence"],
    shortcut: "```",
  },
  {
    id: "divider",
    label: "Divider",
    description: "Separate sections cleanly",
    keywords: ["divider", "hr", "line", "rule"],
    shortcut: "---",
  },
  {
    id: "link",
    label: "Link",
    description: "Insert a Markdown link",
    keywords: ["link", "url", "href"],
    shortcut: "⌘K",
  },
];

export function isSingleHttpUrl(text: string): boolean {
  return HTTP_URL_REGEX.test(text.trim());
}

export function wrapSelectionWithSyntax(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  prefix: string,
  suffix: string,
  placeholder: string
): EditorEditResult {
  const before = value.slice(0, selectionStart);
  const selected = value.slice(selectionStart, selectionEnd);
  const after = value.slice(selectionEnd);

  if (
    selected.length > 0 &&
    before.endsWith(prefix) &&
    after.startsWith(suffix)
  ) {
    const nextValue =
      before.slice(0, before.length - prefix.length) +
      selected +
      after.slice(suffix.length);
    const nextStart = selectionStart - prefix.length;
    return {
      nextValue,
      nextSelectionStart: nextStart,
      nextSelectionEnd: nextStart + selected.length,
    };
  }

  const inner = selected.length > 0 ? selected : placeholder;
  const nextValue = `${before}${prefix}${inner}${suffix}${after}`;
  const nextStart = selectionStart + prefix.length;
  return {
    nextValue,
    nextSelectionStart: nextStart,
    nextSelectionEnd: nextStart + inner.length,
  };
}

export function insertMarkdownLink(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  explicitUrl?: string
): EditorEditResult {
  const before = value.slice(0, selectionStart);
  const selected = value.slice(selectionStart, selectionEnd);
  const after = value.slice(selectionEnd);

  if (explicitUrl) {
    const cleanUrl = explicitUrl.trim();
    const label = selected.trim() ? selected : "link";
    const inserted = `[${label}](${cleanUrl})`;
    const nextCursor = selectionStart + inserted.length;
    return {
      nextValue: `${before}${inserted}${after}`,
      nextSelectionStart: nextCursor,
      nextSelectionEnd: nextCursor,
    };
  }

  if (selected && isSingleHttpUrl(selected)) {
    const inserted = `[link](${selected.trim()})`;
    return {
      nextValue: `${before}${inserted}${after}`,
      nextSelectionStart: selectionStart + 1,
      nextSelectionEnd: selectionStart + 5,
    };
  }

  const label = selected || "link text";
  const urlPlaceholder = "https://";
  const inserted = `[${label}](${urlPlaceholder})`;
  const urlStart = selectionStart + label.length + 3;
  return {
    nextValue: `${before}${inserted}${after}`,
    nextSelectionStart: urlStart,
    nextSelectionEnd: urlStart + urlPlaceholder.length,
  };
}

export function toggleCurrentLinePrefix(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  prefix: string
): EditorEditResult {
  const lineStart =
    value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
  const lineEndIndex = value.indexOf("\n", selectionEnd);
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const allPrefixed = lines.every((line) => line.startsWith(prefix));

  const nextLines = lines.map((line) =>
    allPrefixed ? line.slice(prefix.length) : `${prefix}${line}`
  );
  const replaced = nextLines.join("\n");
  const nextValue = `${value.slice(0, lineStart)}${replaced}${value.slice(lineEnd)}`;
  const delta = replaced.length - block.length;
  const nextCursor = Math.max(lineStart, selectionEnd + delta);
  return {
    nextValue,
    nextSelectionStart: nextCursor,
    nextSelectionEnd: nextCursor,
  };
}

export function insertCodeBlockAtSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number
): EditorEditResult {
  const before = value.slice(0, selectionStart);
  const selected = value.slice(selectionStart, selectionEnd);
  const after = value.slice(selectionEnd);
  const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
  const needsTrailingNewline = after.length > 0 && !after.startsWith("\n");
  const leading = needsLeadingNewline ? "\n" : "";
  const trailing = needsTrailingNewline ? "\n" : "";
  const body = selected || "code";
  const block = `${leading}\`\`\`\n${body}\n\`\`\`${trailing}`;
  const contentStart = before.length + leading.length + 4;
  return {
    nextValue: `${before}${block}${after}`,
    nextSelectionStart: contentStart,
    nextSelectionEnd: contentStart + body.length,
  };
}

export function insertDividerAtSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number
): EditorEditResult {
  const before = value.slice(0, selectionStart);
  const after = value.slice(selectionEnd);
  const leading = before.length > 0 && !before.endsWith("\n") ? "\n\n" : "";
  const divider = `${leading}---\n`;
  const cursor = before.length + divider.length;
  return {
    nextValue: `${before}${divider}${after}`,
    nextSelectionStart: cursor,
    nextSelectionEnd: cursor,
  };
}

function getNextLineContinuationPrefix(currentLine: string): string | null {
  const checkboxMatch = CHECKBOX_LINE_REGEX.exec(currentLine);
  if (checkboxMatch) {
    return checkboxMatch[3]?.trim() === ""
      ? ""
      : `${checkboxMatch[1]} ${checkboxMatch[2]}`;
  }

  const orderedMatch = ORDERED_LIST_REGEX.exec(currentLine);
  if (orderedMatch) {
    if (orderedMatch[4]?.trim() === "") {
      return "";
    }
    const nextNumber = Number.parseInt(orderedMatch[2] ?? "1", 10) + 1;
    return `${orderedMatch[1]}${nextNumber}${orderedMatch[3]}`;
  }

  const unorderedMatch = UNORDERED_LIST_REGEX.exec(currentLine);
  if (unorderedMatch) {
    return unorderedMatch[2]?.trim() === "" ? "" : (unorderedMatch[1] ?? "- ");
  }

  const quoteMatch = BLOCKQUOTE_REGEX.exec(currentLine);
  if (quoteMatch) {
    return quoteMatch[2]?.trim() === "" ? "" : (quoteMatch[1] ?? "> ");
  }

  return null;
}

export function insertSmartNewline(
  value: string,
  selectionStart: number,
  selectionEnd: number
): EditorEditResult {
  const before = value.slice(0, selectionStart);
  const after = value.slice(selectionEnd);
  const lineStart = before.lastIndexOf("\n") + 1;
  const currentLine = before.slice(lineStart);
  const continuation = getNextLineContinuationPrefix(currentLine);

  if (continuation === "") {
    const nextValue = `${value.slice(0, lineStart)}\n${after}`;
    const nextCursor = lineStart + 1;
    return {
      nextValue,
      nextSelectionStart: nextCursor,
      nextSelectionEnd: nextCursor,
    };
  }

  const suffix = continuation ? `\n${continuation}` : "\n";
  const nextCursor = selectionStart + suffix.length;
  return {
    nextValue: `${before}${suffix}${after}`,
    nextSelectionStart: nextCursor,
    nextSelectionEnd: nextCursor,
  };
}

export function indentLinesAtSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  outdent: boolean
): EditorEditResult | null {
  const lineStart =
    value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
  const lineEndIndex = value.indexOf("\n", selectionEnd);
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
  const block = value.slice(lineStart, lineEnd);

  const lines = block.split("\n");
  if (lines.length === 1 && !LIST_LINE_TEST_REGEX.test(block) && !outdent) {
    return null;
  }

  const nextLines = lines.map((line) => {
    if (!outdent) {
      return `  ${line}`;
    }
    if (line.startsWith("  ")) {
      return line.slice(2);
    }
    if (line.startsWith("\t") || line.startsWith(" ")) {
      return line.slice(1);
    }
    return line;
  });

  const replaced = nextLines.join("\n");
  const delta = replaced.length - block.length;
  const firstLineDelta = (nextLines[0]?.length ?? 0) - (lines[0]?.length ?? 0);
  const nextStart = Math.max(lineStart, selectionStart + firstLineDelta);
  const nextEnd = Math.max(nextStart, selectionEnd + delta);

  return {
    nextValue: `${value.slice(0, lineStart)}${replaced}${value.slice(lineEnd)}`,
    nextSelectionStart: nextStart,
    nextSelectionEnd: nextEnd,
  };
}

export function findActiveTrigger(
  value: string,
  cursorPosition: number
): ActiveEditorTrigger | null {
  const textBeforeCursor = value.slice(0, cursorPosition);
  const lastNewline = textBeforeCursor.lastIndexOf("\n");
  const currentLinePrefix = textBeforeCursor.slice(lastNewline + 1);

  const slashMatch = SLASH_TRIGGER_REGEX.exec(currentLinePrefix);
  if (slashMatch) {
    const query = slashMatch[1] ?? "";
    const slashTokenLength = query.length + 1;
    return {
      kind: "slash",
      query,
      start: cursorPosition - slashTokenLength,
      end: cursorPosition,
    };
  }

  const tagMatch = HASHTAG_TRIGGER_REGEX.exec(currentLinePrefix);
  if (tagMatch) {
    const query = tagMatch[1] ?? "";
    const tagTokenLength = query.length + 1;
    return {
      kind: "tag",
      query,
      start: cursorPosition - tagTokenLength,
      end: cursorPosition,
    };
  }

  return null;
}

export function applySlashCommandToValue(
  value: string,
  trigger: ActiveEditorTrigger,
  commandId: string
): EditorEditResult {
  const strippedValue = `${value.slice(0, trigger.start)}${value.slice(trigger.end)}`;
  const cursor = trigger.start;

  switch (commandId) {
    case "todo":
      return toggleCurrentLinePrefix(strippedValue, cursor, cursor, "- [ ] ");
    case "bullet":
      return toggleCurrentLinePrefix(strippedValue, cursor, cursor, "- ");
    case "numbered":
      return toggleCurrentLinePrefix(strippedValue, cursor, cursor, "1. ");
    case "heading":
      return toggleCurrentLinePrefix(strippedValue, cursor, cursor, "## ");
    case "quote":
      return toggleCurrentLinePrefix(strippedValue, cursor, cursor, "> ");
    case "code":
      return insertCodeBlockAtSelection(strippedValue, cursor, cursor);
    case "divider":
      return insertDividerAtSelection(strippedValue, cursor, cursor);
    case "link":
      return insertMarkdownLink(strippedValue, cursor, cursor);
    default:
      return {
        nextValue: strippedValue,
        nextSelectionStart: cursor,
        nextSelectionEnd: cursor,
      };
  }
}

export function filterSlashCommands(query: string): SlashCommandOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [...SLASH_COMMAND_OPTIONS];
  }
  return SLASH_COMMAND_OPTIONS.filter(
    (item) =>
      item.label.toLowerCase().includes(normalized) ||
      item.keywords.some((kw) => kw.includes(normalized))
  );
}

export function countDraftWords(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(WHITESPACE_SPLIT_REGEX).length;
}

export function extractDetectedLinkCount(value: string): number {
  return extractUrlsFromMarkdown(value).length;
}
