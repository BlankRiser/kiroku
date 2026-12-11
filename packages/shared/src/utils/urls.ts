const FENCED_CODE_BLOCK_REGEX = /```[\s\S]*?```/g;
const INLINE_CODE_REGEX = /`[^`]*`/g;
const CODE_TOKEN_SPLIT_REGEX = /(```[\s\S]*?```|`[^`\n]+`)/g;
const URL_REGEX = /https?:\/\/[^\s<>()[\]"']+/gi;
const TRAILING_PUNCTUATION_REGEX = /[.,;:!?)'"]+$/;
const WWW_PREFIX_REGEX = /^www\./;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  middot: "\u00B7",
  bull: "\u2022",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
};

const ESCAPED_ENTITY_PREFIX_REGEX = /\\(&(?:#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);?)/g;
const UNICODE_BRACE_ESCAPE_REGEX = /\\u\{([0-9a-fA-F]{1,6})\}/g;
const UNICODE_SURROGATE_PAIR_REGEX =
  /\\u(d[89ab][0-9a-fA-F]{2})\\u(d[c-fC-F][0-9a-fA-F]{2})/gi;
const UNICODE_BMP_ESCAPE_REGEX = /\\u([0-9a-fA-F]{4})/g;
const HEX_ENTITY_REGEX = /&#x([0-9a-fA-F]{1,6});?/gi;
const DEC_ENTITY_REGEX = /&#(\d{1,7});?/g;
const NAMED_ENTITY_REGEX = /&([a-zA-Z]{2,12});/g;

function safeFromCodePoint(codePoint: number): string | null {
  if (
    !Number.isInteger(codePoint) ||
    codePoint <= 0 ||
    codePoint > 0x10_ff_ff
  ) {
    return null;
  }
  if (codePoint >= 0xd8_00 && codePoint <= 0xdf_ff) {
    return null;
  }
  return String.fromCodePoint(codePoint);
}

export function decodeHtmlEntities(value: string): string {
  if (!value) {
    return value;
  }

  return value
    .replace(ESCAPED_ENTITY_PREFIX_REGEX, "$1")
    .replace(
      UNICODE_BRACE_ESCAPE_REGEX,
      (match, hex: string) =>
        safeFromCodePoint(Number.parseInt(hex, 16)) ?? match
    )
    .replace(
      UNICODE_SURROGATE_PAIR_REGEX,
      (_match, high: string, low: string) => {
        const hi = Number.parseInt(high, 16);
        const lo = Number.parseInt(low, 16);
        return String.fromCharCode(hi, lo);
      }
    )
    .replace(UNICODE_BMP_ESCAPE_REGEX, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    )
    .replace(
      HEX_ENTITY_REGEX,
      (match, hex: string) =>
        safeFromCodePoint(Number.parseInt(hex, 16)) ?? match
    )
    .replace(
      DEC_ENTITY_REGEX,
      (match, dec: string) =>
        safeFromCodePoint(Number.parseInt(dec, 10)) ?? match
    )
    .replace(
      NAMED_ENTITY_REGEX,
      (match, name: string) => NAMED_HTML_ENTITIES[name.toLowerCase()] ?? match
    );
}

export function decodeMarkdownTextEntities(markdown: string): string {
  if (!markdown) {
    return markdown;
  }

  // Decode numeric/escaped Unicode entities only outside code spans & blocks
  return markdown
    .split(CODE_TOKEN_SPLIT_REGEX)
    .map((segment, index) =>
      index % 2 === 1 ? segment : decodeHtmlEntities(segment)
    )
    .join("");
}

export function extractUrlsFromMarkdown(markdown: string): string[] {
  if (!markdown) {
    return [];
  }

  // Strip fenced and inline code so example URLs in code snippets do not generate previews.
  const withoutCode = markdown
    .replace(FENCED_CODE_BLOCK_REGEX, " ")
    .replace(INLINE_CODE_REGEX, " ");

  const matches = withoutCode.match(URL_REGEX);
  if (!matches) {
    return [];
  }

  const seen = new Set<string>();
  const urls: string[] = [];

  for (const raw of matches) {
    const cleaned = raw.replace(TRAILING_PUNCTUATION_REGEX, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        continue;
      }
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        urls.push(normalized);
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  return urls;
}

export function getDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(WWW_PREFIX_REGEX, "");
  } catch {
    return url;
  }
}
