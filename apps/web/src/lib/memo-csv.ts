export const MEMO_CSV_HEADERS = [
  "id",
  "content",
  "tags",
  "tagColors",
  "isPrivate",
  "isPinned",
  "createdAt",
  "updatedAt",
  "editedAt",
] as const;

export interface ExportedCsvMemoRow {
  content: string;
  createdAt: string;
  editedAt: string | null;
  id: string;
  isPinned: boolean;
  isPrivate: boolean;
  tags: Array<{ color: string; name: string }>;
  updatedAt: string;
}

export interface ParsedCsvMemoItem {
  content: string;
  createdAt?: string;
  editedAt?: string | null;
  id?: string;
  isPinned?: boolean;
  isPrivate?: boolean;
  tags?: Array<{ color?: string; name: string }>;
  updatedAt?: string;
}

export interface CsvParseResult {
  items: ParsedCsvMemoItem[];
  skippedEmptyRows: number;
}

function escapeCsvCell(raw: string): string {
  if (
    raw.includes(",") ||
    raw.includes('"') ||
    raw.includes("\n") ||
    raw.includes("\r")
  ) {
    return `"${raw.replaceAll('"', '""')}"`;
  }
  return raw;
}

function formatTagNames(row: ExportedCsvMemoRow): string {
  return row.tags.map((entry) => entry.name).join("; ");
}

function formatTagColors(row: ExportedCsvMemoRow): string {
  return row.tags.map((entry) => entry.color).join("; ");
}

export function serializeMemosToCsv(
  rows: readonly ExportedCsvMemoRow[]
): string {
  const lines: string[] = [MEMO_CSV_HEADERS.join(",")];

  for (const row of rows) {
    const cells = [
      row.id,
      row.content,
      formatTagNames(row),
      formatTagColors(row),
      row.isPrivate ? "true" : "false",
      row.isPinned ? "true" : "false",
      row.createdAt,
      row.updatedAt,
      row.editedAt ?? "",
    ];
    lines.push(cells.map(escapeCsvCell).join(","));
  }

  return `${lines.join("\r\n")}\r\n`;
}

interface CsvParserState {
  currentCell: string;
  currentRow: string[];
  inQuotes: boolean;
  rows: string[][];
}

function commitRow(state: CsvParserState): void {
  state.currentRow.push(state.currentCell);
  state.rows.push(state.currentRow);
  state.currentRow = [];
  state.currentCell = "";
}

function consumeQuotedCharacter(
  input: string,
  index: number,
  state: CsvParserState
): number {
  const char = input[index];
  if (char !== '"') {
    state.currentCell += char;
    return index;
  }
  if (input[index + 1] === '"') {
    state.currentCell += '"';
    return index + 1;
  }
  state.inQuotes = false;
  return index;
}

function consumeUnquotedCharacter(
  input: string,
  index: number,
  state: CsvParserState
): number {
  const char = input[index];
  if (char === '"' && state.currentCell.length === 0) {
    state.inQuotes = true;
    return index;
  }
  if (char === ",") {
    state.currentRow.push(state.currentCell);
    state.currentCell = "";
    return index;
  }
  if (char === "\r" || char === "\n") {
    commitRow(state);
    return char === "\r" && input[index + 1] === "\n" ? index + 1 : index;
  }
  state.currentCell += char;
  return index;
}

function parseCsvMatrix(source: string): string[][] {
  const input = source.startsWith("\uFEFF") ? source.slice(1) : source;
  const state: CsvParserState = {
    currentCell: "",
    currentRow: [],
    inQuotes: false,
    rows: [],
  };

  for (let i = 0; i < input.length; i += 1) {
    i = state.inQuotes
      ? consumeQuotedCharacter(input, i, state)
      : consumeUnquotedCharacter(input, i, state);
  }

  if (state.currentCell.length > 0 || state.currentRow.length > 0) {
    commitRow(state);
  }

  return state.rows;
}

function parseBooleanCell(raw: string | undefined): boolean | undefined {
  if (!raw) {
    return undefined;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") {
    return true;
  }
  if (normalized === "false" || normalized === "0" || normalized === "no") {
    return false;
  }
  return undefined;
}

function resolveTagDelimiter(raw: string): string {
  if (raw.includes(";")) {
    return ";";
  }
  if (raw.includes("|")) {
    return "|";
  }
  return ",";
}

function splitTagList(raw: string): string[] {
  const delimiter = resolveTagDelimiter(raw);
  return raw
    .split(delimiter)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function parseRowTags(
  rawTags: string | undefined,
  rawColors: string | undefined
): Array<{ color?: string; name: string }> | undefined {
  if (!rawTags?.trim()) {
    return undefined;
  }
  const names = splitTagList(rawTags);
  if (names.length === 0) {
    return undefined;
  }
  const colors = rawColors?.trim() ? splitTagList(rawColors) : [];
  return names.map((name, index) => {
    const color = colors[index];
    return color ? { name, color } : { name };
  });
}

function buildHeaderIndexMap(headerRow: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < headerRow.length; i += 1) {
    const key = headerRow[i]?.trim().toLowerCase();
    if (key) {
      map.set(key, i);
    }
  }
  return map;
}

function readCell(
  row: string[],
  headers: Map<string, number>,
  key: string
): string | undefined {
  const index = headers.get(key.toLowerCase());
  return index === undefined ? undefined : row[index];
}

export function parseMemosFromCsv(csvText: string): CsvParseResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) {
    throw new Error("The CSV file is empty.");
  }

  const headerRow = matrix[0] ?? [];
  const headers = buildHeaderIndexMap(headerRow);
  if (!headers.has("content")) {
    throw new Error(
      'Invalid CSV format: missing required "content" column header.'
    );
  }

  const items: ParsedCsvMemoItem[] = [];
  let skippedEmptyRows = 0;

  for (let rowIndex = 1; rowIndex < matrix.length; rowIndex += 1) {
    const row = matrix[rowIndex] ?? [];
    const isBlankRow = row.every((cell) => cell.trim().length === 0);
    if (isBlankRow) {
      continue;
    }

    const content = readCell(row, headers, "content")?.trim() ?? "";
    if (!content) {
      skippedEmptyRows += 1;
      continue;
    }

    const id = readCell(row, headers, "id")?.trim();
    const createdAt = readCell(row, headers, "createdAt")?.trim();
    const updatedAt = readCell(row, headers, "updatedAt")?.trim();
    const editedAtRaw = readCell(row, headers, "editedAt")?.trim();

    items.push({
      id: id || undefined,
      content,
      tags: parseRowTags(
        readCell(row, headers, "tags"),
        readCell(row, headers, "tagColors")
      ),
      isPrivate: parseBooleanCell(readCell(row, headers, "isPrivate")),
      isPinned: parseBooleanCell(readCell(row, headers, "isPinned")),
      createdAt: createdAt || undefined,
      updatedAt: updatedAt || undefined,
      editedAt: editedAtRaw ? editedAtRaw : null,
    });
  }

  return { items, skippedEmptyRows };
}
