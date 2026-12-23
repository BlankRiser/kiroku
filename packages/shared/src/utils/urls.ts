import { isMapUrl } from "./maps";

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

const IMAGE_EXTENSION_REGEX =
  /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)(?:$|[?#])/i;
const VIDEO_EXTENSION_REGEX = /\.(?:mp4|webm|mov|m4v|ogv)(?:$|[?#])/i;
const AUDIO_EXTENSION_REGEX = /\.(?:mp3|wav|ogg|m4a|aac|flac)(?:$|[?#])/i;
const VOICE_UPLOAD_REGEX = /\/api\/uploads\/[^/]+\/[^/]*voice[^/]*\.webm$/i;
const TWEET_PATH_REGEX =
  /^\/(?:[a-zA-Z0-9_]{1,20}|i\/web)\/status\/(\d{1,30})(?:\/.*)?$/i;
const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_DURATION_REGEX = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i;
const DIGITS_ONLY_REGEX = /^\d+$/;
const VIMEO_ID_REGEX = /^\d{5,12}$/;
const TWITCH_RESERVED_PATHS = new Set([
  "directory",
  "downloads",
  "jobs",
  "login",
  "p",
  "payments",
  "products",
  "search",
  "settings",
  "signup",
  "store",
  "subscriptions",
  "turbo",
  "videos",
  "wallet",
]);

const TWITTER_HOSTS = new Set([
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "fxtwitter.com",
  "vxtwitter.com",
  "fixupx.com",
]);

const PINTEREST_HOST_REGEX = /^(?:[a-z0-9-]+\.)?pinterest\.[a-z.]{2,}$/i;
const SOCIAL_PAGE_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
]);

export type MemoUrlKind =
  | "image"
  | "video"
  | "audio"
  | "file"
  | "tweet"
  | "youtube"
  | "vimeo"
  | "twitch"
  | "pinterest"
  | "map"
  | "link";

export function isPinterestUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === "pin.it" || PINTEREST_HOST_REGEX.test(host);
  } catch {
    return false;
  }
}

export interface YouTubeVideoInfo {
  embedUrl: string;
  fallbackThumbnailUrl: string;
  isShort: boolean;
  startSeconds?: number;
  thumbnailUrl: string;
  videoId: string;
}

export function extractTweetId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (!TWITTER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    const match = TWEET_PATH_REGEX.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function parseYouTubeStartSeconds(raw: string | null): number | undefined {
  if (!raw) {
    return undefined;
  }
  if (DIGITS_ONLY_REGEX.test(raw)) {
    const secs = Number.parseInt(raw, 10);
    return secs > 0 ? secs : undefined;
  }
  const match = YOUTUBE_DURATION_REGEX.exec(raw.trim());
  if (!match) {
    return undefined;
  }
  const hours = Number.parseInt(match[1] ?? "0", 10);
  const minutes = Number.parseInt(match[2] ?? "0", 10);
  const seconds = Number.parseInt(match[3] ?? "0", 10);
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

const YOUTUBE_STANDARD_HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
]);

function extractYouTubeVideoTarget(
  parsed: URL
): { isShort: boolean; videoId: string } | null {
  const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    const candidate = segments.find(Boolean) ?? "";
    return YOUTUBE_VIDEO_ID_REGEX.test(candidate)
      ? { isShort: false, videoId: candidate }
      : null;
  }

  if (!YOUTUBE_STANDARD_HOSTS.has(host)) {
    return null;
  }

  const [firstSegment, secondSegment] = segments;
  const first = firstSegment?.toLowerCase();
  if (first === "watch" || parsed.searchParams.has("v")) {
    const candidate = parsed.searchParams.get("v") ?? "";
    return YOUTUBE_VIDEO_ID_REGEX.test(candidate)
      ? { isShort: false, videoId: candidate }
      : null;
  }

  if (
    (first === "shorts" || first === "embed" || first === "live") &&
    secondSegment &&
    YOUTUBE_VIDEO_ID_REGEX.test(secondSegment)
  ) {
    return { isShort: first === "shorts", videoId: secondSegment };
  }

  return null;
}

export function extractYouTubeInfo(rawUrl: string): YouTubeVideoInfo | null {
  try {
    const parsed = new URL(rawUrl);
    const target = extractYouTubeVideoTarget(parsed);
    if (!target) {
      return null;
    }

    const startSeconds = parseYouTubeStartSeconds(
      parsed.searchParams.get("t") ?? parsed.searchParams.get("start")
    );
    const embedParams = new URLSearchParams({
      autoplay: "1",
      rel: "0",
      modestbranding: "1",
    });
    if (startSeconds) {
      embedParams.set("start", String(startSeconds));
    }

    return {
      videoId: target.videoId,
      isShort: target.isShort,
      startSeconds,
      embedUrl: `https://www.youtube-nocookie.com/embed/${target.videoId}?${embedParams.toString()}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${target.videoId}/maxresdefault.jpg`,
      fallbackThumbnailUrl: `https://i.ytimg.com/vi/${target.videoId}/hqdefault.jpg`,
    };
  } catch {
    return null;
  }
}

export function classifyMediaUrl(
  rawUrl: string
): "image" | "video" | "audio" | null {
  try {
    const parsed = new URL(rawUrl);
    if (SOCIAL_PAGE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    const fullPath = `${parsed.pathname}${parsed.search}`;

    if (
      AUDIO_EXTENSION_REGEX.test(fullPath) ||
      VOICE_UPLOAD_REGEX.test(parsed.pathname)
    ) {
      return "audio";
    }
    if (VIDEO_EXTENSION_REGEX.test(fullPath)) {
      return "video";
    }
    if (IMAGE_EXTENSION_REGEX.test(fullPath)) {
      return "image";
    }

    const format = parsed.searchParams.get("format")?.toLowerCase();
    if (
      format === "jpg" ||
      format === "jpeg" ||
      format === "png" ||
      format === "webp" ||
      format === "avif" ||
      format === "gif"
    ) {
      return "image";
    }

    return null;
  } catch {
    return null;
  }
}

export interface VimeoVideoInfo {
  embedUrl: string;
  videoId: string;
}

export function extractVimeoInfo(rawUrl: string): VimeoVideoInfo | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (host !== "vimeo.com" && host !== "player.vimeo.com") {
      return null;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    let candidate = "";

    if (host === "player.vimeo.com" && segments[0] === "video") {
      candidate = segments[1] ?? "";
    } else if (segments[0] === "channels" && segments.length >= 3) {
      candidate = segments[2] ?? "";
    } else if (
      segments[0] === "groups" &&
      segments[2] === "videos" &&
      segments.length >= 4
    ) {
      candidate = segments[3] ?? "";
    } else {
      candidate = segments[0] ?? "";
    }

    if (!VIMEO_ID_REGEX.test(candidate)) {
      return null;
    }

    return {
      videoId: candidate,
      embedUrl: `https://player.vimeo.com/video/${candidate}?autoplay=1&dnt=1`,
    };
  } catch {
    return null;
  }
}

export interface TwitchMediaInfo {
  id: string;
  kind: "channel" | "video" | "clip";
}

export function extractTwitchInfo(rawUrl: string): TwitchMediaInfo | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    const segments = parsed.pathname.split("/").filter(Boolean);

    if (host === "clips.twitch.tv") {
      const slug = segments[0] ?? "";
      return slug ? { kind: "clip", id: slug } : null;
    }

    if (host !== "twitch.tv" && host !== "m.twitch.tv") {
      return null;
    }

    const [first, second, third] = segments;
    if (!first) {
      return null;
    }

    if (
      first.toLowerCase() === "videos" &&
      second &&
      DIGITS_ONLY_REGEX.test(second)
    ) {
      return { kind: "video", id: second };
    }

    if (second?.toLowerCase() === "clip" && third) {
      return { kind: "clip", id: third };
    }

    if (TWITCH_RESERVED_PATHS.has(first.toLowerCase())) {
      return null;
    }

    return { kind: "channel", id: first };
  } catch {
    return null;
  }
}

export function buildTwitchEmbedUrl(
  info: TwitchMediaInfo,
  parentHost: string
): string {
  const parent = encodeURIComponent(parentHost || "localhost");
  if (info.kind === "video") {
    return `https://player.twitch.tv/?video=${encodeURIComponent(info.id)}&parent=${parent}&autoplay=true`;
  }
  if (info.kind === "clip") {
    return `https://clips.twitch.tv/embed?clip=${encodeURIComponent(info.id)}&parent=${parent}&autoplay=true`;
  }
  return `https://player.twitch.tv/?channel=${encodeURIComponent(info.id)}&parent=${parent}&autoplay=true`;
}

export function classifyMemoUrl(rawUrl: string): MemoUrlKind {
  if (extractTweetId(rawUrl)) {
    return "tweet";
  }
  if (extractYouTubeInfo(rawUrl)) {
    return "youtube";
  }
  if (extractVimeoInfo(rawUrl)) {
    return "vimeo";
  }
  if (extractTwitchInfo(rawUrl)) {
    return "twitch";
  }
  if (isPinterestUrl(rawUrl)) {
    return "pinterest";
  }
  if (isMapUrl(rawUrl)) {
    return "map";
  }
  const mediaKind = classifyMediaUrl(rawUrl);
  if (mediaKind) {
    return mediaKind;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.pathname.startsWith("/api/uploads/")) {
      return "file";
    }
  } catch {
    // Ignore malformed URLs
  }
  return "link";
}

export function getMediaFilenameFromUrl(
  rawUrl: string,
  fallback = "media"
): string {
  try {
    const parsed = new URL(rawUrl);
    const lastSegment = parsed.pathname.split("/").filter(Boolean).at(-1);
    if (!lastSegment) {
      return fallback;
    }
    const decoded = decodeURIComponent(lastSegment).trim();
    return decoded || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Rewrites `/api/uploads/...` URLs to use the client's active server origin so
 * attachments uploaded from another origin (e.g. Docker internal host or LAN IP)
 * remain reachable on both web and mobile.
 */
export function resolveUploadUrlForServer(
  rawUrl: string,
  serverUrl?: string | null
): string {
  if (!serverUrl) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.pathname.startsWith("/api/uploads/")) {
      return rawUrl;
    }
    const base = new URL(serverUrl);
    return `${base.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

export function appendDownloadParam(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set("download", "1");
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}
