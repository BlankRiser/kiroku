import type { RichLinkMeta } from "./commerce";
import { decodeHtmlEntities } from "./urls";

const WWW_PREFIX_REGEX = /^www\./;
const IMDB_TITLE_PATH_REGEX = /^\/(?:[a-z]{2}\/)?title\/(tt\d{5,12})/i;
const HARDCOVER_BOOK_PATH_REGEX = /^\/books\/([a-z0-9-]+)(?:\/|$)/i;
const JSON_LD_SCRIPT_REGEX =
  /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const ISO_DURATION_REGEX = /^PT(?:(\d+)H)?(?:(\d+)M)?$/i;
const YEAR_PREFIX_REGEX = /^(\d{4})/;

const IMDB_HOSTS = new Set(["imdb.com", "m.imdb.com"]);
const HARDCOVER_HOSTS = new Set(["hardcover.app"]);
const STEAM_HOSTS = new Set(["store.steampowered.com", "steamdb.info"]);
const EPIC_STORE_HOSTS = new Set(["store.epicgames.com", "epicgames.com"]);
const STEAM_APP_PATH_REGEX = /^\/app\/(\d+)(?:\/|$)/i;
const EPIC_PRODUCT_PATH_REGEX =
  /^\/(?:([a-z]{2}(?:-[a-z]{2})?)\/)?p\/([a-z0-9-]+)(?:\/|$)/i;
const EGDATA_OFFER_PATH_REGEX = /^\/offers\/([a-f0-9]+)(?:\/|$)/i;

export function isSteamUrl(rawUrl: string): boolean {
  return extractSteamAppId(rawUrl) !== null;
}

export function extractSteamAppId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (!STEAM_HOSTS.has(host)) {
      return null;
    }
    const match = STEAM_APP_PATH_REGEX.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export type EpicGamesTarget =
  | { locale: string; slug: string; type: "product" }
  | { offerId: string; type: "offer" };

export function isEpicGamesUrl(rawUrl: string): boolean {
  return extractEpicGamesTarget(rawUrl) !== null;
}

export function extractEpicGamesTarget(rawUrl: string): EpicGamesTarget | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (EPIC_STORE_HOSTS.has(host)) {
      const match = EPIC_PRODUCT_PATH_REGEX.exec(parsed.pathname);
      if (match?.[2]) {
        return {
          type: "product",
          locale: match[1] ?? "en-US",
          slug: match[2],
        };
      }
      return null;
    }
    if (host === "egdata.app") {
      const match = EGDATA_OFFER_PATH_REGEX.exec(parsed.pathname);
      if (match?.[1]) {
        return { type: "offer", offerId: match[1] };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function isImdbUrl(rawUrl: string): boolean {
  return extractImdbId(rawUrl) !== null;
}

export function extractImdbId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (!IMDB_HOSTS.has(host)) {
      return null;
    }
    const match = IMDB_TITLE_PATH_REGEX.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function isHardcoverUrl(rawUrl: string): boolean {
  return extractHardcoverBookSlug(rawUrl) !== null;
}

export function extractHardcoverBookSlug(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (!HARDCOVER_HOSTS.has(host)) {
      return null;
    }
    const match = HARDCOVER_BOOK_PATH_REGEX.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function formatRuntimeMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return "";
  }
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) {
    return `${mins}m`;
  }
  if (mins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${mins}m`;
}

function parseIsoDurationMinutes(raw: unknown): number | null {
  if (typeof raw !== "string") {
    return null;
  }
  const match = ISO_DURATION_REGEX.exec(raw.trim());
  if (!match) {
    return null;
  }
  const hours = Number.parseInt(match[1] ?? "0", 10);
  const mins = Number.parseInt(match[2] ?? "0", 10);
  const total = hours * 60 + mins;
  return total > 0 ? total : null;
}

function extractNamesList(value: unknown, limit: number): string[] {
  const list = Array.isArray(value) ? value : [value];
  const names: string[] = [];
  for (const item of list) {
    if (names.length >= limit) {
      break;
    }
    if (typeof item === "string" && item.trim()) {
      names.push(decodeHtmlEntities(item.trim()));
    } else if (
      item &&
      typeof item === "object" &&
      typeof (item as { name?: unknown }).name === "string"
    ) {
      const name = (item as { name: string }).name.trim();
      if (name) {
        names.push(decodeHtmlEntities(name));
      }
    }
  }
  return names;
}

function extractGenreList(rawGenre: unknown): string[] | null {
  if (Array.isArray(rawGenre)) {
    const list = rawGenre
      .filter((g): g is string => typeof g === "string" && Boolean(g.trim()))
      .slice(0, 4);
    return list.length > 0 ? list : null;
  }
  if (typeof rawGenre === "string" && rawGenre.trim()) {
    return [rawGenre.trim()];
  }
  return null;
}

function parseImdbRating(aggregateRating: unknown): {
  rating: number | null;
  reviewCount: number | null;
} {
  if (!aggregateRating || typeof aggregateRating !== "object") {
    return { rating: null, reviewCount: null };
  }
  const agg = aggregateRating as {
    ratingCount?: unknown;
    ratingValue?: unknown;
  };
  return {
    rating:
      typeof agg.ratingValue === "number"
        ? Number(agg.ratingValue.toFixed(1))
        : null,
    reviewCount: typeof agg.ratingCount === "number" ? agg.ratingCount : null,
  };
}

function parseImdbJsonLdObject(
  parsed: Record<string, unknown>,
  imdbId: string
): ExtractedImdbHtmlData | null {
  const rawType = String(parsed["@type"] ?? "").toLowerCase();
  if (
    rawType !== "movie" &&
    rawType !== "tvseries" &&
    rawType !== "tvminiseries"
  ) {
    return null;
  }

  const title =
    typeof parsed.name === "string"
      ? decodeHtmlEntities(parsed.name.trim())
      : null;
  const description =
    typeof parsed.description === "string"
      ? decodeHtmlEntities(parsed.description.trim())
      : null;
  const image = typeof parsed.image === "string" ? parsed.image.trim() : null;
  const { rating, reviewCount } = parseImdbRating(parsed.aggregateRating);
  const releaseDate =
    typeof parsed.datePublished === "string"
      ? parsed.datePublished.trim()
      : null;
  const yearMatch = releaseDate ? YEAR_PREFIX_REGEX.exec(releaseDate) : null;
  const releaseYear = yearMatch?.[1] ? Number.parseInt(yearMatch[1], 10) : null;
  const genres = extractGenreList(parsed.genre);
  const directors = extractNamesList(parsed.director, 2);
  const cast = extractNamesList(parsed.actor, 3);
  const runtimeMinutes = parseIsoDurationMinutes(parsed.duration);

  return {
    title,
    description,
    image,
    richMeta: {
      kind: "imdb",
      mediaType: rawType === "movie" ? "movie" : "tv",
      externalId: imdbId,
      source: "imdb",
      rating,
      reviewCount,
      releaseDate,
      releaseYear,
      runtimeMinutes,
      genres,
      director: directors[0] ?? null,
      cast: cast.length > 0 ? cast : null,
    },
  };
}

export interface ExtractedImdbHtmlData {
  description: string | null;
  image: string | null;
  richMeta: RichLinkMeta;
  title: string | null;
}

export function extractImdbMetaFromHtml(
  html: string,
  imdbId: string
): ExtractedImdbHtmlData | null {
  JSON_LD_SCRIPT_REGEX.lastIndex = 0;
  let match = JSON_LD_SCRIPT_REGEX.exec(html);
  while (match !== null) {
    const rawJson = match[1]?.trim();
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        const extracted = parseImdbJsonLdObject(parsed, imdbId);
        if (extracted) {
          return extracted;
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }
    match = JSON_LD_SCRIPT_REGEX.exec(html);
  }

  return null;
}
