import { getUserIntegrations } from "@kiroku/db/integrations";
import { getCachedLinkPreviews, upsertLinkPreview } from "@kiroku/db/memos";
import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import {
  buildUrlSlugFallbackData,
  extractRichMetaFromHtml,
  isBlockedPageTitle,
  isGenericPlaceholderTitle,
} from "@kiroku/shared/utils/commerce";
import {
  extractMapLocationFromHtml,
  formatCoordinates,
  isMapUrl,
  isShortMapUrl,
  type MapLocationData,
  parseMapLocationFromUrl,
} from "@kiroku/shared/utils/maps";
import {
  type EpicGamesTarget,
  extractEpicGamesTarget,
  extractHardcoverBookSlug,
  extractImdbId,
  extractImdbMetaFromHtml,
  extractSteamAppId,
  isEpicGamesUrl,
  isHardcoverUrl,
  isImdbUrl,
  isSteamUrl,
} from "@kiroku/shared/utils/media-titles";
import {
  extractMusicMetaFromMetaTags,
  isMusicStreamingUrl,
  parseAppleMusicUrl,
  parseDeezerUrl,
} from "@kiroku/shared/utils/music";
import {
  decodeHtmlEntities,
  extractVimeoInfo,
  getDomainFromUrl,
  getMediaFilenameFromUrl,
  isPinterestUrl,
} from "@kiroku/shared/utils/urls";
import z from "zod";

import { workspaceProcedure } from "../index";

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const FETCH_TIMEOUT_MS = 3800;
const MAP_FETCH_TIMEOUT_MS = 5500;
const PINTEREST_FETCH_TIMEOUT_MS = 6500;
const MAX_HTML_BYTES = Math.floor(2.5 * 1024 * 1024);
const MAX_PINTEREST_HTML_BYTES = 2 * 1024 * 1024;
const PINTEREST_236X_REGEX = /\/236x\//;
const PINTEREST_EMBED_URL = "https://www.pinterest.com/oembed.json";
const CRAWLER_USER_AGENT =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const SECONDARY_CRAWLER_USER_AGENT =
  "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";
const MAP_FETCH_USER_AGENT = "Mozilla/5.0";
const DIGITS_ONLY_REGEX = /^\d+$/;
const WHITESPACE_COLLAPSE_REGEX = /\s+/g;
const TITLE_REGEX = /<title[^>]*>([\s\S]*?)<\/title>/i;
const META_TAG_REGEX = /<meta\s+([^>]*?)\/?>/gi;
const LINK_TAG_REGEX = /<link\s+([^>]*?)\/?>/gi;
const ATTR_REGEX = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
const APPLE_ARTWORK_SIZE_REGEX = /\/\d+x\d+bb\./;
const VIMEO_THUMB_SIZE_REGEX = /-d_\d+x\d+/;
const SLUG_HYPHEN_REGEX = /-/g;
const EPIC_SLUG_HASH_SUFFIX_REGEX = /-[a-f0-9]{6}$/i;
const RELEASE_YEAR_REGEX = /\b(19\d{2}|20\d{2})\b/;

function decodeHtml(value: string): string {
  return decodeHtmlEntities(value)
    .replace(WHITESPACE_COLLAPSE_REGEX, " ")
    .trim();
}

function normalizePreviewFields(item: LinkPreviewItem): LinkPreviewItem {
  return {
    ...item,
    title: item.title ? decodeHtml(item.title) : null,
    description: item.description ? decodeHtml(item.description) : null,
    siteName: item.siteName ? decodeHtml(item.siteName) : null,
  };
}

function parseAttributes(raw: string): Record<string, string | undefined> {
  const attrs: Record<string, string | undefined> = {};
  ATTR_REGEX.lastIndex = 0;
  let match = ATTR_REGEX.exec(raw);
  while (match !== null) {
    const key = match[1]?.toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    if (key) {
      attrs[key] = val;
    }
    match = ATTR_REGEX.exec(raw);
  }
  return attrs;
}

function isPrivateIpv4(lowerHost: string): boolean {
  const parts = lowerHost.split(".");
  if (
    parts.length !== 4 ||
    !parts.every((part) => DIGITS_ONLY_REGEX.test(part) && Number(part) <= 255)
  ) {
    return false;
  }

  const [a, b] = parts.map(Number);
  if (a === 0 || a === 10 || a === 127) {
    return true;
  }
  if (a === 169 && b === 254) {
    return true;
  }
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) {
    return true;
  }
  if (a === 192 && b === 168) {
    return true;
  }
  return a === 100 && b !== undefined && b >= 64 && b <= 127;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "::"
  ) {
    return true;
  }

  if (isPrivateIpv4(lower)) {
    return true;
  }

  return (
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80:")
  );
}

function resolveAbsoluteUrl(
  candidate: string | undefined,
  baseUrl: string
): string | null {
  if (!candidate) {
    return null;
  }
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    if (isBlockedHostname(resolved.hostname)) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function buildErrorPreview(
  rawUrl: string,
  domain: string
): Omit<LinkPreviewItem, "fetchedAt"> {
  return {
    url: rawUrl,
    title: null,
    description: null,
    image: null,
    favicon: null,
    siteName: null,
    domain,
    status: "error",
    richMeta: null,
  };
}

function buildSlugFallbackPreview(
  rawUrl: string,
  baseUrl: string,
  domain: string
): Omit<LinkPreviewItem, "fetchedAt"> | null {
  const slugData = buildUrlSlugFallbackData(rawUrl);
  if (!slugData) {
    return null;
  }
  return {
    url: rawUrl,
    title: slugData.title,
    description: slugData.description,
    image: null,
    favicon: resolveAbsoluteUrl("/favicon.ico", baseUrl),
    siteName: slugData.siteName,
    domain: slugData.domain || domain,
    status: "ok",
    richMeta: { kind: "slug_fallback" },
  };
}

function extractMetaValues(html: string): Map<string, string> {
  const metaValues = new Map<string, string>();
  META_TAG_REGEX.lastIndex = 0;
  let metaMatch = META_TAG_REGEX.exec(html);
  while (metaMatch !== null) {
    const attrs = parseAttributes(metaMatch[1] ?? "");
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
    const { content } = attrs;
    if (key && content && !metaValues.has(key)) {
      metaValues.set(key, decodeHtml(content));
    }
    metaMatch = META_TAG_REGEX.exec(html);
  }
  return metaValues;
}

function extractIconHref(html: string): string | undefined {
  LINK_TAG_REGEX.lastIndex = 0;
  let linkMatch = LINK_TAG_REGEX.exec(html);
  while (linkMatch !== null) {
    const attrs = parseAttributes(linkMatch[1] ?? "");
    const rel = (attrs.rel ?? "").toLowerCase();
    if ((rel.includes("icon") || rel === "apple-touch-icon") && attrs.href) {
      return attrs.href;
    }
    linkMatch = LINK_TAG_REGEX.exec(html);
  }
  return undefined;
}

async function readHeadHtml(
  response: Response,
  options: { maxBytes?: number; stopAtHead?: boolean } = {}
): Promise<string> {
  const maxBytes = options.maxBytes ?? MAX_HTML_BYTES;
  const stopAtHead = options.stopAtHead ?? true;
  const reader = response.body?.getReader();
  if (!reader) {
    return (await response.text()).slice(0, maxBytes);
  }

  const decoder = new TextDecoder();
  let html = "";
  let totalBytes = 0;

  const readNextChunk = async (): Promise<void> => {
    if (totalBytes >= maxBytes || (stopAtHead && html.includes("</head>"))) {
      return;
    }
    const chunk = await reader.read();
    if (chunk.done) {
      return;
    }
    totalBytes += chunk.value.byteLength;
    html += decoder.decode(chunk.value, { stream: true });
    await readNextChunk();
  };

  try {
    await readNextChunk();
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return html;
}

function resolveHtmlRichMeta(params: {
  baseUrl: string;
  commerceMeta: LinkPreviewItem["richMeta"];
  hardcoverSlug: string | null;
  imdbHtmlMeta: ReturnType<typeof extractImdbMetaFromHtml>;
  imdbId: string | null;
  musicMeta: ReturnType<typeof extractMusicMetaFromMetaTags>;
}): LinkPreviewItem["richMeta"] {
  const { commerceMeta, hardcoverSlug, imdbHtmlMeta, imdbId, musicMeta } =
    params;
  if (imdbId) {
    return (
      imdbHtmlMeta?.richMeta ?? {
        kind: "imdb",
        externalId: imdbId,
        source: "imdb",
      }
    );
  }
  if (hardcoverSlug) {
    return {
      kind: "book",
      externalId: hardcoverSlug,
      source: "hardcover",
    };
  }
  return musicMeta?.richMeta ?? commerceMeta ?? null;
}

function resolvePreferredHtmlTitle(
  metaValues: ReadonlyMap<string, string>,
  htmlTitle: string | null,
  commerceTitle: string | null | undefined
): string | null {
  const metaTitle =
    metaValues.get("og:title") ?? metaValues.get("twitter:title") ?? null;
  if (metaTitle && !isGenericPlaceholderTitle(metaTitle)) {
    return metaTitle;
  }
  return commerceTitle ?? htmlTitle ?? metaTitle ?? null;
}

function parseMetadataFromHtml(
  rawUrl: string,
  baseUrl: string,
  domain: string,
  html: string
): Omit<LinkPreviewItem, "fetchedAt"> {
  const metaValues = extractMetaValues(html);
  const iconHref = extractIconHref(html);
  const titleMatch = TITLE_REGEX.exec(html);
  const htmlTitle = titleMatch?.[1] ? decodeHtml(titleMatch[1]) : null;
  const commerce = extractRichMetaFromHtml(html, metaValues);
  const preferredTitle = resolvePreferredHtmlTitle(
    metaValues,
    htmlTitle,
    commerce?.title
  );

  if (isBlockedPageTitle(preferredTitle)) {
    return (
      buildSlugFallbackPreview(rawUrl, baseUrl, domain) ??
      buildErrorPreview(rawUrl, domain)
    );
  }

  const description =
    metaValues.get("og:description") ??
    metaValues.get("twitter:description") ??
    metaValues.get("description") ??
    commerce?.description ??
    null;
  const image = resolveAbsoluteUrl(
    metaValues.get("og:image") ??
      metaValues.get("twitter:image") ??
      commerce?.image ??
      undefined,
    baseUrl
  );
  const favicon =
    resolveAbsoluteUrl(iconHref, baseUrl) ??
    resolveAbsoluteUrl("/favicon.ico", baseUrl);
  const siteName = metaValues.get("og:site_name") ?? domain;

  const rawAudioUrl =
    metaValues.get("og:audio:secure_url") ??
    metaValues.get("og:audio:url") ??
    metaValues.get("og:audio") ??
    metaValues.get("twitter:player:stream");
  const resolvedAudioUrl = resolveAbsoluteUrl(rawAudioUrl, baseUrl);
  const musicMeta = extractMusicMetaFromMetaTags(
    metaValues,
    baseUrl,
    resolvedAudioUrl,
    preferredTitle
  );

  const imdbId = extractImdbId(baseUrl);
  const imdbHtmlMeta = imdbId ? extractImdbMetaFromHtml(html, imdbId) : null;
  const hardcoverSlug = extractHardcoverBookSlug(baseUrl);

  const finalTitle = imdbHtmlMeta?.title ?? musicMeta?.title ?? preferredTitle;
  const finalDescription = imdbHtmlMeta?.description ?? description;
  const finalImage =
    resolveAbsoluteUrl(imdbHtmlMeta?.image ?? undefined, baseUrl) ?? image;
  const richMeta = resolveHtmlRichMeta({
    baseUrl,
    commerceMeta: commerce?.richMeta ?? null,
    hardcoverSlug,
    imdbHtmlMeta,
    imdbId,
    musicMeta,
  });

  if (!(finalTitle || finalDescription || finalImage || richMeta)) {
    return (
      buildSlugFallbackPreview(rawUrl, baseUrl, domain) ??
      buildErrorPreview(rawUrl, domain)
    );
  }

  return {
    url: rawUrl,
    title: finalTitle ? finalTitle.slice(0, 200) : null,
    description: finalDescription ? finalDescription.slice(0, 320) : null,
    image: finalImage,
    favicon,
    siteName: siteName ? siteName.slice(0, 100) : null,
    domain,
    status: "ok",
    richMeta,
  };
}

function parseSafeHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (isBlockedHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchPinterestOembed(
  targetUrl: string,
  signal: AbortSignal
): Promise<{
  authorName: string | null;
  image: string | null;
  title: string | null;
} | null> {
  try {
    const oembedUrl = `${PINTEREST_EMBED_URL}?url=${encodeURIComponent(targetUrl)}`;
    const res = await fetch(oembedUrl, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return null;
    }
    const json = (await res.json()) as {
      author_name?: unknown;
      thumbnail_url?: unknown;
      title?: unknown;
    };
    const rawThumb =
      typeof json.thumbnail_url === "string" ? json.thumbnail_url : null;
    let resolvedThumb = rawThumb;
    if (rawThumb && PINTEREST_236X_REGEX.test(rawThumb)) {
      const candidate736 = rawThumb.replace(PINTEREST_236X_REGEX, "/736x/");
      try {
        const head = await fetch(candidate736, { method: "HEAD", signal });
        if (head.ok) {
          resolvedThumb = candidate736;
        }
      } catch {
        // Keep 236x thumbnail if 736x probe fails
      }
    }

    return {
      title: typeof json.title === "string" ? decodeHtml(json.title) : null,
      authorName:
        typeof json.author_name === "string"
          ? decodeHtml(json.author_name)
          : null,
      image: resolvedThumb,
    };
  } catch {
    return null;
  }
}

async function fetchPinterestHtmlMeta(
  rawUrl: string,
  signal: AbortSignal
): Promise<{
  favicon: string | null;
  finalUrl: string;
  meta: Omit<LinkPreviewItem, "fetchedAt"> | null;
}> {
  try {
    const response = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      signal,
      headers: {
        "User-Agent": CRAWLER_USER_AGENT,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
      },
    });
    const finalUrl = response.url || rawUrl;
    const finalParsed = parseSafeHttpUrl(finalUrl);
    if (!(response.ok && finalParsed)) {
      return { favicon: null, finalUrl, meta: null };
    }

    const html = await readHeadHtml(response, {
      maxBytes: MAX_PINTEREST_HTML_BYTES,
      stopAtHead: false,
    });
    const domain = getDomainFromUrl(rawUrl);
    return {
      favicon: resolveAbsoluteUrl("/favicon.ico", finalUrl),
      finalUrl,
      meta: parseMetadataFromHtml(rawUrl, finalUrl, domain, html),
    };
  } catch {
    return { favicon: null, finalUrl: rawUrl, meta: null };
  }
}

async function fetchPinterestMetadata(
  rawUrl: string,
  parsed: URL
): Promise<Omit<LinkPreviewItem, "fetchedAt">> {
  const domain = getDomainFromUrl(rawUrl);
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    PINTEREST_FETCH_TIMEOUT_MS
  );

  try {
    const htmlResult = await fetchPinterestHtmlMeta(
      parsed.toString(),
      controller.signal
    );
    const oembed = await fetchPinterestOembed(
      htmlResult.finalUrl,
      controller.signal
    );

    const htmlMeta = htmlResult.meta;
    const image = htmlMeta?.image ?? oembed?.image ?? null;
    const title = htmlMeta?.title ?? oembed?.title ?? null;
    const description =
      htmlMeta?.description ??
      (oembed?.authorName ? `Saved by ${oembed.authorName}` : null);
    const siteName = oembed?.authorName
      ? `Pinterest · ${oembed.authorName}`
      : "Pinterest";
    const favicon =
      htmlMeta?.favicon ??
      htmlResult.favicon ??
      resolveAbsoluteUrl("/favicon.ico", htmlResult.finalUrl);

    return {
      url: rawUrl,
      title: title ? title.slice(0, 200) : null,
      description: description ? description.slice(0, 320) : null,
      image,
      favicon,
      siteName: siteName.slice(0, 100),
      domain,
      status: image || title || description ? "ok" : "error",
    };
  } catch {
    return buildErrorPreview(rawUrl, domain);
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildMapPreviewRecord(
  rawUrl: string,
  domain: string,
  location: MapLocationData
): Omit<LinkPreviewItem, "fetchedAt"> {
  const coordsText = formatCoordinates(location.latitude, location.longitude);
  const title = location.label ?? coordsText;
  const description = location.address ?? coordsText;

  return {
    url: rawUrl,
    title: title.slice(0, 200),
    description: description.slice(0, 320),
    image: null,
    favicon: resolveAbsoluteUrl("/favicon.ico", location.resolvedUrl),
    siteName: location.providerName,
    domain,
    status: "ok",
    location,
  };
}

async function fetchMapMetadata(
  rawUrl: string,
  parsed: URL
): Promise<Omit<LinkPreviewItem, "fetchedAt">> {
  const domain = getDomainFromUrl(rawUrl);

  if (!isShortMapUrl(rawUrl)) {
    const direct = parseMapLocationFromUrl(rawUrl);
    if (direct) {
      return buildMapPreviewRecord(rawUrl, domain, direct);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), MAP_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": MAP_FETCH_USER_AGENT,
        Accept: "*/*",
      },
    });

    const finalUrl = response.url || parsed.toString();
    const finalParsed = parseSafeHttpUrl(finalUrl);
    if (!(response.ok && finalParsed)) {
      const directFallback = parseMapLocationFromUrl(rawUrl);
      return directFallback
        ? buildMapPreviewRecord(rawUrl, domain, directFallback)
        : buildErrorPreview(rawUrl, domain);
    }

    const fromFinalUrl = parseMapLocationFromUrl(finalUrl);
    if (fromFinalUrl) {
      await response.body?.cancel().catch(() => undefined);
      return buildMapPreviewRecord(rawUrl, domain, fromFinalUrl);
    }

    const html = await readHeadHtml(response, { stopAtHead: false });
    const fromHtml = extractMapLocationFromHtml(html, finalUrl);
    if (fromHtml) {
      return buildMapPreviewRecord(rawUrl, domain, fromHtml);
    }

    const directFallback = parseMapLocationFromUrl(rawUrl);
    if (directFallback) {
      return buildMapPreviewRecord(rawUrl, domain, directFallback);
    }

    return parseMetadataFromHtml(rawUrl, finalUrl, domain, html);
  } catch {
    const directFallback = parseMapLocationFromUrl(rawUrl);
    return directFallback
      ? buildMapPreviewRecord(rawUrl, domain, directFallback)
      : buildErrorPreview(rawUrl, domain);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchGenericHtmlPreview(
  rawUrl: string,
  parsed: URL,
  domain: string,
  userAgent: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": userAgent,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
      },
    });

    const finalUrl = response.url || parsed.toString();
    const finalParsed = parseSafeHttpUrl(finalUrl);
    if (!response.ok || response.status === 202 || !finalParsed) {
      await response.body?.cancel().catch(() => undefined);
      return null;
    }

    const contentType = (
      response.headers.get("content-type") ?? ""
    ).toLowerCase();
    const isHtmlLike =
      !contentType ||
      contentType.includes("text/html") ||
      contentType.includes("xhtml");
    if (!isHtmlLike) {
      await response.body?.cancel().catch(() => undefined);
      const mimeType = contentType.split(";")[0]?.trim() || null;
      const isImage = contentType.startsWith("image/");
      const isVideo = contentType.startsWith("video/");

      return {
        url: rawUrl,
        title:
          isImage || isVideo
            ? getMediaFilenameFromUrl(finalUrl, domain)
            : domain,
        description: isImage || isVideo ? mimeType : null,
        image: isImage ? finalUrl : null,
        favicon: resolveAbsoluteUrl("/favicon.ico", finalUrl),
        siteName: domain,
        domain,
        status: "ok",
        richMeta: null,
      };
    }

    const html = await readHeadHtml(response, { stopAtHead: false });
    const parsedMeta = parseMetadataFromHtml(rawUrl, finalUrl, domain, html);
    if (
      parsedMeta.status !== "ok" ||
      parsedMeta.richMeta?.kind === "slug_fallback"
    ) {
      return null;
    }
    return parsedMeta;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface ItunesLookupResult {
  artistName?: string;
  artworkUrl100?: string;
  collectionName?: string;
  collectionType?: string;
  previewUrl?: string;
  releaseDate?: string;
  trackName?: string;
  trackTimeMillis?: number;
  wrapperType?: string;
}

async function fetchAppleMusicMetadata(
  rawUrl: string,
  domain: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const target = parseAppleMusicUrl(rawUrl);
  if (!target) {
    return null;
  }

  const lookupId = target.trackId ?? target.albumId;
  if (!lookupId) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(lookupId)}&country=${encodeURIComponent(target.country)}`;
    const response = await fetch(lookupUrl, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      results?: ItunesLookupResult[];
    };
    const item = payload.results?.[0];
    if (!item) {
      return null;
    }

    const isTrack = Boolean(target.trackId) || item.wrapperType === "track";
    const title = item.trackName ?? item.collectionName ?? null;
    const artist = item.artistName ?? null;
    const album = isTrack ? (item.collectionName ?? null) : null;
    const audioUrl = resolveAbsoluteUrl(item.previewUrl, rawUrl);
    const rawArtwork = item.artworkUrl100?.replace(
      APPLE_ARTWORK_SIZE_REGEX,
      "/600x600bb."
    );
    const image = resolveAbsoluteUrl(rawArtwork, rawUrl);
    const durationSeconds =
      typeof item.trackTimeMillis === "number" && item.trackTimeMillis > 0
        ? Math.round(item.trackTimeMillis / 1000)
        : null;
    const releaseDate = item.releaseDate?.slice(0, 10) ?? null;

    if (!(title || image || audioUrl)) {
      return null;
    }

    const descriptionParts = [artist, album].filter(Boolean);
    return {
      url: rawUrl,
      title: title ? title.slice(0, 200) : null,
      description:
        descriptionParts.length > 0
          ? descriptionParts.join(" · ").slice(0, 320)
          : null,
      image,
      favicon: "https://music.apple.com/favicon.ico",
      siteName: "Apple Music",
      domain,
      status: "ok",
      richMeta: {
        kind: "music",
        audioUrl,
        artist,
        album,
        durationSeconds,
        releaseDate,
        musicKind: isTrack ? "track" : "album",
      },
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface DeezerApiResponse {
  album?: {
    cover_big?: string;
    cover_medium?: string;
    title?: string;
  };
  artist?: {
    name?: string;
  };
  cover_big?: string;
  cover_medium?: string;
  duration?: number;
  preview?: string;
  release_date?: string;
  title?: string;
  tracks?: {
    data?: Array<{ preview?: string }>;
  };
}

async function fetchDeezerMetadata(
  rawUrl: string,
  domain: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const target = parseDeezerUrl(rawUrl);
  if (!target) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://api.deezer.com/${target.type}/${target.id}`,
      {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      }
    );
    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as DeezerApiResponse;
    if (!data.title) {
      return null;
    }

    const isTrack = target.type === "track";
    const artist = data.artist?.name ?? null;
    const album = isTrack ? (data.album?.title ?? null) : null;
    const rawPreview = isTrack
      ? data.preview
      : (data.tracks?.data?.find((t) => Boolean(t.preview))?.preview ??
        undefined);
    const audioUrl = resolveAbsoluteUrl(rawPreview, rawUrl);
    const rawCover = isTrack
      ? (data.album?.cover_big ?? data.album?.cover_medium)
      : (data.cover_big ?? data.cover_medium);
    const image = resolveAbsoluteUrl(rawCover, rawUrl);
    const durationSeconds =
      typeof data.duration === "number" && data.duration > 0
        ? Math.round(data.duration)
        : null;
    const releaseDate = data.release_date ?? null;
    const descriptionParts = [artist, album].filter(Boolean);

    return {
      url: rawUrl,
      title: data.title.slice(0, 200),
      description:
        descriptionParts.length > 0
          ? descriptionParts.join(" · ").slice(0, 320)
          : null,
      image,
      favicon: "https://www.deezer.com/favicon.ico",
      siteName: "Deezer",
      domain,
      status: "ok",
      richMeta: {
        kind: "music",
        audioUrl,
        artist,
        album,
        durationSeconds,
        releaseDate,
        musicKind: target.type,
      },
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface TmdbFindResult {
  first_air_date?: string;
  id: number;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  title?: string;
  vote_average?: number;
  vote_count?: number;
}

interface TmdbDetailsResult {
  credits?: {
    cast?: Array<{ name?: string }>;
    crew?: Array<{ job?: string; name?: string }>;
  };
  episode_run_time?: number[];
  first_air_date?: string;
  genres?: Array<{ name?: string }>;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  runtime?: number | null;
  title?: string;
  vote_average?: number;
  vote_count?: number;
}

async function fetchTmdbJson<T>(
  path: string,
  apiKey: string,
  signal: AbortSignal
): Promise<T | null> {
  const isBearerToken = apiKey.length > 50 || apiKey.includes(".");
  const separator = path.includes("?") ? "&" : "?";
  const url = isBearerToken
    ? `https://api.themoviedb.org/3${path}`
    : `https://api.themoviedb.org/3${path}${separator}api_key=${encodeURIComponent(apiKey)}`;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (isBearerToken) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(url, { signal, headers });
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as T;
}

function extractTmdbRuntimeMinutes(
  details: TmdbDetailsResult | null
): number | null {
  if (typeof details?.runtime === "number" && details.runtime > 0) {
    return details.runtime;
  }
  const epRuntime = details?.episode_run_time?.[0];
  return typeof epRuntime === "number" && epRuntime > 0 ? epRuntime : null;
}

function buildTmdbRichMeta(params: {
  baseHit: TmdbFindResult;
  details: TmdbDetailsResult | null;
  imdbId: string;
  mediaType: "movie" | "tv";
}): LinkPreviewItem["richMeta"] {
  const { baseHit, details, imdbId, mediaType } = params;
  const releaseDate =
    details?.release_date ??
    details?.first_air_date ??
    baseHit.release_date ??
    baseHit.first_air_date ??
    null;
  const parsedYear = releaseDate
    ? Number.parseInt(releaseDate.slice(0, 4), 10)
    : Number.NaN;
  const rawVoteAvg = details?.vote_average ?? baseHit.vote_average;
  const rawVoteCount = details?.vote_count ?? baseHit.vote_count;
  const genres =
    details?.genres
      ?.map((g) => g.name?.trim())
      .filter((g): g is string => Boolean(g))
      .slice(0, 4) ?? null;
  const director =
    details?.credits?.crew?.find(
      (member) => member.job?.toLowerCase() === "director" && member.name
    )?.name ?? null;
  const cast =
    details?.credits?.cast
      ?.map((member) => member.name?.trim())
      .filter((name): name is string => Boolean(name))
      .slice(0, 3) ?? null;

  return {
    kind: "imdb",
    mediaType,
    externalId: imdbId,
    source: "tmdb",
    rating:
      typeof rawVoteAvg === "number" && rawVoteAvg > 0
        ? Number(rawVoteAvg.toFixed(1))
        : null,
    reviewCount:
      typeof rawVoteCount === "number" && rawVoteCount > 0
        ? rawVoteCount
        : null,
    releaseDate,
    releaseYear: Number.isFinite(parsedYear) ? parsedYear : null,
    runtimeMinutes: extractTmdbRuntimeMinutes(details),
    genres: genres && genres.length > 0 ? genres : null,
    director,
    cast: cast && cast.length > 0 ? cast : null,
  };
}

function buildTmdbImdbPreview(params: {
  baseHit: TmdbFindResult;
  details: TmdbDetailsResult | null;
  domain: string;
  imdbId: string;
  mediaType: "movie" | "tv";
  rawUrl: string;
}): Omit<LinkPreviewItem, "fetchedAt"> | null {
  const { baseHit, details, domain, imdbId, mediaType, rawUrl } = params;
  const title =
    details?.title ?? details?.name ?? baseHit.title ?? baseHit.name ?? null;
  const overview = details?.overview ?? baseHit.overview ?? null;
  const posterPath = details?.poster_path ?? baseHit.poster_path ?? null;
  const image = posterPath
    ? `https://image.tmdb.org/t/p/w500${posterPath}`
    : null;

  if (!(title || image || overview)) {
    return null;
  }

  return {
    url: rawUrl,
    title: title ? title.slice(0, 200) : null,
    description: overview ? overview.slice(0, 320) : null,
    image,
    favicon: "https://www.imdb.com/favicon.ico",
    siteName: "IMDb",
    domain,
    status: "ok",
    richMeta: buildTmdbRichMeta({ baseHit, details, imdbId, mediaType }),
  };
}

async function fetchTmdbImdbMetadata(
  rawUrl: string,
  domain: string,
  imdbId: string,
  apiKey: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const findData = await fetchTmdbJson<{
      movie_results?: TmdbFindResult[];
      tv_results?: TmdbFindResult[];
    }>(
      `/find/${encodeURIComponent(imdbId)}?external_source=imdb_id`,
      apiKey,
      controller.signal
    );
    const movieHit = findData?.movie_results?.[0];
    const tvHit = findData?.tv_results?.[0];
    const baseHit = movieHit ?? tvHit;
    if (!baseHit) {
      return null;
    }

    const mediaType = movieHit ? "movie" : "tv";
    const details = await fetchTmdbJson<TmdbDetailsResult>(
      `/${mediaType}/${baseHit.id}?append_to_response=credits`,
      apiKey,
      controller.signal
    );

    return buildTmdbImdbPreview({
      baseHit,
      details,
      domain,
      imdbId,
      mediaType,
      rawUrl,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface HardcoverGraphqlBook {
  cached_tags?: {
    Genre?: Array<{ tag?: string | null }>;
  } | null;
  contributions?: Array<{
    author?: { name?: string | null } | null;
  }>;
  description?: string | null;
  image?: { url?: string | null } | null;
  pages?: number | null;
  rating?: number | null;
  ratings_count?: number | null;
  release_date?: string | null;
  release_year?: number | null;
  subtitle?: string | null;
  title?: string | null;
}

const HARDCOVER_BOOK_QUERY = `
  query KirokuBookBySlug($slug: String!) {
    books(where: { slug: { _eq: $slug } }, limit: 1) {
      title
      subtitle
      description
      release_year
      release_date
      pages
      rating
      ratings_count
      cached_tags
      image {
        url
      }
      contributions {
        author {
          name
        }
      }
    }
  }
`;

async function fetchHardcoverMetadata(
  rawUrl: string,
  domain: string,
  slug: string,
  apiKey: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch("https://api.hardcover.app/v1/graphql", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: HARDCOVER_BOOK_QUERY,
        variables: { slug },
      }),
    });
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      data?: { books?: HardcoverGraphqlBook[] };
    };
    const book = payload.data?.books?.[0];
    if (!book?.title) {
      return null;
    }

    const authors =
      book.contributions
        ?.map((c) => c.author?.name?.trim())
        .filter((name): name is string => Boolean(name))
        .slice(0, 3) ?? [];

    const genres =
      book.cached_tags?.Genre?.map((g) => g.tag?.trim())
        .filter((tag): tag is string => Boolean(tag))
        .slice(0, 12) ?? [];

    const image = resolveAbsoluteUrl(book.image?.url ?? undefined, rawUrl);
    const rating =
      typeof book.rating === "number" && book.rating > 0
        ? Number(book.rating.toFixed(2))
        : null;
    const reviewCount =
      typeof book.ratings_count === "number" && book.ratings_count > 0
        ? book.ratings_count
        : null;
    const pages =
      typeof book.pages === "number" && book.pages > 0 ? book.pages : null;
    const releaseYear =
      typeof book.release_year === "number" && book.release_year > 0
        ? book.release_year
        : null;
    const description =
      book.description?.trim() || book.subtitle?.trim() || null;

    return {
      url: rawUrl,
      title: book.title.slice(0, 200),
      description: description ? description.slice(0, 320) : null,
      image,
      favicon: "https://hardcover.app/favicon.ico",
      siteName: "Hardcover",
      domain,
      status: "ok",
      richMeta: {
        kind: "book",
        mediaType: "book",
        externalId: slug,
        source: "hardcover",
        authors: authors.length > 0 ? authors : null,
        genres: genres.length > 0 ? genres : null,
        pages,
        rating,
        reviewCount,
        releaseDate: book.release_date ?? null,
        releaseYear,
      },
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface OpenLibrarySearchDoc {
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  number_of_pages_median?: number;
  ratings_average?: number;
  ratings_count?: number;
  title?: string;
}

async function fetchOpenLibraryFallbackForHardcover(
  rawUrl: string,
  domain: string,
  slug: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const titleQuery = slug.replace(SLUG_HYPHEN_REGEX, " ").trim();
  if (!titleQuery) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const searchUrl = `https://openlibrary.org/search.json?title=${encodeURIComponent(titleQuery)}&limit=1&fields=title,author_name,first_publish_year,number_of_pages_median,cover_i,ratings_average,ratings_count`;
    const response = await fetch(searchUrl, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      docs?: OpenLibrarySearchDoc[];
    };
    const doc = payload.docs?.[0];
    if (!doc?.title) {
      return null;
    }

    const authors = doc.author_name?.slice(0, 3) ?? [];
    const image = doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : null;
    const rating =
      typeof doc.ratings_average === "number" && doc.ratings_average > 0
        ? Number(doc.ratings_average.toFixed(1))
        : null;
    const reviewCount =
      typeof doc.ratings_count === "number" && doc.ratings_count > 0
        ? doc.ratings_count
        : null;
    const pages =
      typeof doc.number_of_pages_median === "number" &&
      doc.number_of_pages_median > 0
        ? doc.number_of_pages_median
        : null;
    const releaseYear =
      typeof doc.first_publish_year === "number" && doc.first_publish_year > 0
        ? doc.first_publish_year
        : null;

    return {
      url: rawUrl,
      title: doc.title.slice(0, 200),
      description: authors.length > 0 ? `by ${authors.join(", ")}` : null,
      image,
      favicon: "https://hardcover.app/favicon.ico",
      siteName: "Hardcover",
      domain,
      status: "ok",
      richMeta: {
        kind: "book",
        mediaType: "book",
        externalId: slug,
        source: null,
        authors: authors.length > 0 ? authors : null,
        pages,
        rating,
        reviewCount,
        releaseYear,
      },
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface SteamAppDetailsData {
  developers?: string[];
  genres?: Array<{ description?: string }>;
  header_image?: string;
  is_free?: boolean;
  metacritic?: { score?: number };
  name?: string;
  platforms?: { linux?: boolean; mac?: boolean; windows?: boolean };
  price_overview?: {
    discount_percent?: number;
    final_formatted?: string;
  };
  publishers?: string[];
  recommendations?: { total?: number };
  release_date?: { date?: string };
  short_description?: string;
}

function extractSteamPlatforms(
  platforms: SteamAppDetailsData["platforms"]
): string[] {
  const result: string[] = [];
  if (platforms?.windows) {
    result.push("Windows");
  }
  if (platforms?.mac) {
    result.push("macOS");
  }
  if (platforms?.linux) {
    result.push("Linux");
  }
  return result;
}

function extractReleaseYearFromText(dateText: string | null): number | null {
  if (!dateText) {
    return null;
  }
  const match = RELEASE_YEAR_REGEX.exec(dateText);
  return match?.[1] ? Number.parseInt(match[1], 10) : null;
}

function buildSteamGamePreview(params: {
  appId: string;
  data: SteamAppDetailsData;
  domain: string;
  playerCount: number | null;
  rawUrl: string;
}): Omit<LinkPreviewItem, "fetchedAt"> {
  const { appId, data, domain, playerCount, rawUrl } = params;
  const releaseDate = data.release_date?.date?.trim() || null;
  const genres =
    data.genres
      ?.map((g) => g.description?.trim())
      .filter((g): g is string => Boolean(g))
      .slice(0, 10) ?? [];
  const platforms = extractSteamPlatforms(data.platforms);
  const priceFormatted = data.is_free
    ? "Free"
    : (data.price_overview?.final_formatted ?? null);
  const rawDiscount = data.price_overview?.discount_percent;
  const discountPercent =
    typeof rawDiscount === "number" && rawDiscount > 0 ? rawDiscount : null;

  return {
    url: rawUrl,
    title: (data.name ?? domain).slice(0, 200),
    description: data.short_description
      ? decodeHtml(data.short_description).slice(0, 320)
      : null,
    image: resolveAbsoluteUrl(data.header_image, rawUrl),
    favicon: "https://store.steampowered.com/favicon.ico",
    siteName: "Steam",
    domain,
    status: "ok",
    richMeta: {
      kind: "game",
      source: "steam",
      externalId: appId,
      developer: data.developers?.[0] ?? null,
      publisher: data.publishers?.[0] ?? null,
      playerCount,
      metacriticScore: data.metacritic?.score ?? null,
      reviewCount: data.recommendations?.total ?? null,
      priceFormatted,
      discountPercent,
      platforms: platforms.length > 0 ? platforms : null,
      genres: genres.length > 0 ? genres : null,
      releaseDate,
      releaseYear: extractReleaseYearFromText(releaseDate),
    },
  };
}

async function parseSteamPlayerCount(
  playersRes: Response | null
): Promise<number | null> {
  if (!playersRes?.ok) {
    return null;
  }
  const playersJson = (await playersRes.json()) as {
    response?: { player_count?: number; result?: number };
  };
  if (
    playersJson.response?.result === 1 &&
    typeof playersJson.response.player_count === "number"
  ) {
    return playersJson.response.player_count;
  }
  return null;
}

async function fetchSteamGameMetadata(
  rawUrl: string,
  domain: string,
  appId: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const [detailsRes, playersRes] = await Promise.all([
      fetch(
        `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}`,
        { signal: controller.signal, headers: { Accept: "application/json" } }
      ),
      fetch(
        `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${encodeURIComponent(appId)}`,
        { signal: controller.signal, headers: { Accept: "application/json" } }
      ).catch(() => null),
    ]);

    if (!detailsRes.ok) {
      return null;
    }

    const detailsPayload = (await detailsRes.json()) as Record<
      string,
      { data?: SteamAppDetailsData; success?: boolean }
    >;
    const entry = detailsPayload[appId];
    if (!(entry?.success && entry.data?.name)) {
      return null;
    }

    const { data } = entry;
    const playerCount = await parseSteamPlayerCount(playersRes);
    return buildSteamGamePreview({
      appId,
      data,
      domain,
      playerCount,
      rawUrl,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface EpicContentProduct {
  pages?: Array<{
    data?: {
      about?: {
        developerAttribution?: string;
        image?: { src?: string };
        publisherAttribution?: string;
        shortDescription?: string;
      };
      requirements?: {
        systems?: Array<{ systemType?: string }>;
      };
    };
    offer?: {
      id?: string;
    };
  }>;
  productName?: string;
}

interface EgdataOfferResponse {
  description?: string;
  developerName?: string;
  effectiveDate?: string;
  keyImages?: Array<{ type?: string; url?: string }>;
  publisherName?: string;
  seller?: { name?: string };
  tags?: Array<{ name?: string }>;
  title?: string;
}

const EPIC_SKIP_TAGS = new Set([
  "Windows",
  "Mac OS",
  "Cloud Saves",
  "Achievements",
  "Controller Support",
  "Recommend this Game",
  "Amazing Characters",
  "Amazing Storytelling",
  "Extremely Fun",
  "Diverse Characters",
  "Creative Community",
  "Quickly Understand the Controls",
]);

async function fetchEgdataOffer(
  offerId: string,
  signal: AbortSignal
): Promise<EgdataOfferResponse | null> {
  try {
    const res = await fetch(
      `https://api.egdata.app/offers/${encodeURIComponent(offerId)}`,
      { signal, headers: { Accept: "application/json" } }
    );
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as EgdataOfferResponse;
  } catch {
    return null;
  }
}

function extractEpicGenres(tags: EgdataOfferResponse["tags"]): string[] {
  return (
    tags
      ?.map((t) => t.name?.trim())
      .filter((name): name is string =>
        Boolean(name && !EPIC_SKIP_TAGS.has(name))
      )
      .slice(0, 10) ?? []
  );
}

async function fetchEpicOfferPreview(
  rawUrl: string,
  domain: string,
  offerId: string,
  signal: AbortSignal
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const offer = await fetchEgdataOffer(offerId, signal);
  if (!offer?.title) {
    return null;
  }
  const genres = extractEpicGenres(offer.tags);
  const releaseDate = offer.effectiveDate?.slice(0, 10) ?? null;
  const imageUrl =
    offer.keyImages?.find((img) => img.type === "OfferImageWide")?.url ??
    offer.keyImages?.[0]?.url;

  return {
    url: rawUrl,
    title: offer.title.slice(0, 200),
    description: offer.description ? offer.description.slice(0, 320) : null,
    image: resolveAbsoluteUrl(imageUrl, rawUrl),
    favicon: "https://store.epicgames.com/favicon.ico",
    siteName: "Epic Games",
    domain,
    status: "ok",
    richMeta: {
      kind: "game",
      source: "epic",
      externalId: offerId,
      developer: offer.developerName ?? null,
      publisher: offer.publisherName ?? offer.seller?.name ?? null,
      genres: genres.length > 0 ? genres : null,
      releaseDate,
      releaseYear: extractReleaseYearFromText(releaseDate),
    },
  };
}

interface EgdataAutocompleteElement {
  description?: string;
  developerDisplayName?: string;
  effectiveDate?: string;
  id?: string;
  keyImages?: Array<{ type?: string; url?: string }>;
  publisherDisplayName?: string;
  tags?: Array<{ name?: string }>;
  title?: string;
}

async function fetchEpicAutocompleteFallback(
  rawUrl: string,
  domain: string,
  slug: string,
  signal: AbortSignal
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const cleanQuery = slug
    .replace(EPIC_SLUG_HASH_SUFFIX_REGEX, "")
    .replace(SLUG_HYPHEN_REGEX, " ")
    .trim();
  if (!cleanQuery) {
    return null;
  }

  const res = await fetch(
    `https://api.egdata.app/autocomplete?query=${encodeURIComponent(cleanQuery)}`,
    { signal, headers: { Accept: "application/json" } }
  );
  if (!res.ok) {
    return null;
  }

  const payload = (await res.json()) as {
    elements?: EgdataAutocompleteElement[];
  };
  const el = payload.elements?.[0];
  if (!el?.title) {
    return null;
  }

  const genres = extractEpicGenres(el.tags);
  const releaseDate = el.effectiveDate?.slice(0, 10) ?? null;
  const imageUrl =
    el.keyImages?.find((img) => img.type === "OfferImageWide")?.url ??
    el.keyImages?.[0]?.url;

  return {
    url: rawUrl,
    title: el.title.slice(0, 200),
    description: el.description ? el.description.slice(0, 320) : null,
    image: resolveAbsoluteUrl(imageUrl, rawUrl),
    favicon: "https://store.epicgames.com/favicon.ico",
    siteName: "Epic Games",
    domain,
    status: "ok",
    richMeta: {
      kind: "game",
      source: "epic",
      externalId: el.id ?? slug,
      developer: el.developerDisplayName ?? null,
      publisher: el.publisherDisplayName ?? null,
      genres: genres.length > 0 ? genres : null,
      releaseDate,
      releaseYear: extractReleaseYearFromText(releaseDate),
    },
  };
}

async function fetchEpicProductPreview(
  rawUrl: string,
  domain: string,
  locale: string,
  slug: string,
  signal: AbortSignal
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const contentRes = await fetch(
    `https://store-content.ak.epicgames.com/api/${encodeURIComponent(locale)}/content/products/${encodeURIComponent(slug)}`,
    { signal, headers: { Accept: "application/json" } }
  );
  if (!contentRes.ok) {
    return fetchEpicAutocompleteFallback(rawUrl, domain, slug, signal);
  }

  const content = (await contentRes.json()) as EpicContentProduct;
  const page = content.pages?.[0];
  const about = page?.data?.about;
  const title = content.productName?.trim();
  if (!title) {
    return null;
  }

  const offerId = page?.offer?.id;
  const egdata = offerId ? await fetchEgdataOffer(offerId, signal) : null;
  const genres = extractEpicGenres(egdata?.tags);
  const platforms =
    page?.data?.requirements?.systems
      ?.map((s) => s.systemType?.trim())
      .filter((s): s is string => Boolean(s)) ?? [];
  const releaseDate = egdata?.effectiveDate?.slice(0, 10) ?? null;

  return {
    url: rawUrl,
    title: title.slice(0, 200),
    description: about?.shortDescription
      ? decodeHtml(about.shortDescription).slice(0, 320)
      : null,
    image: resolveAbsoluteUrl(about?.image?.src, rawUrl),
    favicon: "https://store.epicgames.com/favicon.ico",
    siteName: "Epic Games",
    domain,
    status: "ok",
    richMeta: {
      kind: "game",
      source: "epic",
      externalId: offerId ?? slug,
      developer: about?.developerAttribution ?? null,
      publisher: about?.publisherAttribution ?? egdata?.seller?.name ?? null,
      platforms: platforms.length > 0 ? platforms : null,
      genres: genres.length > 0 ? genres : null,
      releaseDate,
      releaseYear: extractReleaseYearFromText(releaseDate),
    },
  };
}

async function fetchEpicGameMetadata(
  rawUrl: string,
  domain: string,
  target: EpicGamesTarget
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return target.type === "offer"
      ? await fetchEpicOfferPreview(
          rawUrl,
          domain,
          target.offerId,
          controller.signal
        )
      : await fetchEpicProductPreview(
          rawUrl,
          domain,
          target.locale,
          target.slug,
          controller.signal
        );
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface VimeoOembedResponse {
  author_name?: string;
  description?: string;
  thumbnail_url?: string;
  title?: string;
}

async function fetchVimeoMetadata(
  rawUrl: string,
  domain: string
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const oembedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(rawUrl)}`;
    const res = await fetch(oembedUrl, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as VimeoOembedResponse;
    const rawThumb = data.thumbnail_url?.replace(
      VIMEO_THUMB_SIZE_REGEX,
      "-d_640"
    );
    const image = resolveAbsoluteUrl(rawThumb, rawUrl);
    const title = data.title ? decodeHtml(data.title).slice(0, 200) : null;
    const description = data.description
      ? decodeHtml(data.description).slice(0, 320)
      : null;
    const siteName = data.author_name
      ? `Vimeo · ${decodeHtml(data.author_name)}`
      : "Vimeo";

    if (!(title || image)) {
      return null;
    }

    return {
      url: rawUrl,
      title,
      description,
      image,
      favicon: "https://vimeo.com/favicon.ico",
      siteName: siteName.slice(0, 100),
      domain,
      status: "ok",
      richMeta: null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchProviderSpecificMetadata(
  rawUrl: string,
  parsed: URL,
  domain: string,
  integrationsByProvider: ReadonlyMap<string, string>
): Promise<Omit<LinkPreviewItem, "fetchedAt"> | null> {
  if (isPinterestUrl(rawUrl)) {
    return fetchPinterestMetadata(rawUrl, parsed);
  }
  if (isMapUrl(rawUrl)) {
    return fetchMapMetadata(rawUrl, parsed);
  }

  const imdbId = extractImdbId(rawUrl);
  const tmdbKey = integrationsByProvider.get("tmdb");
  if (imdbId && tmdbKey) {
    const tmdb = await fetchTmdbImdbMetadata(rawUrl, domain, imdbId, tmdbKey);
    if (tmdb) {
      return tmdb;
    }
  }

  const hardcoverSlug = extractHardcoverBookSlug(rawUrl);
  if (hardcoverSlug) {
    const hardcoverKey = integrationsByProvider.get("hardcover");
    const hardcover = hardcoverKey
      ? await fetchHardcoverMetadata(
          rawUrl,
          domain,
          hardcoverSlug,
          hardcoverKey
        )
      : null;
    return (
      hardcover ??
      (await fetchOpenLibraryFallbackForHardcover(
        rawUrl,
        domain,
        hardcoverSlug
      ))
    );
  }

  const steamAppId = extractSteamAppId(rawUrl);
  if (steamAppId) {
    return fetchSteamGameMetadata(rawUrl, domain, steamAppId);
  }

  const epicTarget = extractEpicGamesTarget(rawUrl);
  if (epicTarget) {
    return fetchEpicGameMetadata(rawUrl, domain, epicTarget);
  }

  if (extractVimeoInfo(rawUrl)) {
    const vimeo = await fetchVimeoMetadata(rawUrl, domain);
    if (vimeo) {
      return vimeo;
    }
  }

  return (
    (await fetchAppleMusicMetadata(rawUrl, domain)) ??
    (await fetchDeezerMetadata(rawUrl, domain))
  );
}

async function fetchMetadataForUrl(
  rawUrl: string,
  integrationsByProvider: ReadonlyMap<string, string>
): Promise<Omit<LinkPreviewItem, "fetchedAt">> {
  const domain = getDomainFromUrl(rawUrl);
  const parsed = parseSafeHttpUrl(rawUrl);
  if (!parsed) {
    return buildErrorPreview(rawUrl, domain);
  }

  const providerResult = await fetchProviderSpecificMetadata(
    rawUrl,
    parsed,
    domain,
    integrationsByProvider
  );
  if (providerResult) {
    return providerResult;
  }

  const primary = await fetchGenericHtmlPreview(
    rawUrl,
    parsed,
    domain,
    CRAWLER_USER_AGENT
  );
  if (primary) {
    return primary;
  }

  const secondary = await fetchGenericHtmlPreview(
    rawUrl,
    parsed,
    domain,
    SECONDARY_CRAWLER_USER_AGENT
  );
  if (secondary) {
    return secondary;
  }

  return (
    buildSlugFallbackPreview(rawUrl, parsed.toString(), domain) ??
    buildErrorPreview(rawUrl, domain)
  );
}

function needsMediaOrProviderRefresh(params: {
  hasHardcoverKey: boolean;
  hasTmdbKey: boolean;
  hit: LinkPreviewItem;
  url: string;
}): boolean {
  const { hasHardcoverKey, hasTmdbKey, hit, url } = params;
  if (isPinterestUrl(url) && !hit.image) {
    return true;
  }
  if (isMapUrl(url) && !hit.location) {
    return true;
  }
  if (isMusicStreamingUrl(url) && hit.richMeta?.kind !== "music") {
    return true;
  }
  if (
    (isSteamUrl(url) || isEpicGamesUrl(url)) &&
    hit.richMeta?.kind !== "game"
  ) {
    return true;
  }
  if (extractVimeoInfo(url) && !hit.image) {
    return true;
  }
  if (
    isImdbUrl(url) &&
    (hit.richMeta?.kind !== "imdb" ||
      (hasTmdbKey && hit.richMeta?.source !== "tmdb"))
  ) {
    return true;
  }
  return (
    isHardcoverUrl(url) &&
    (hit.richMeta?.kind !== "book" ||
      (hasHardcoverKey &&
        (hit.richMeta?.source !== "hardcover" ||
          hit.richMeta?.genres === undefined)))
  );
}

function isCachedPreviewFresh(params: {
  hasHardcoverKey: boolean;
  hasTmdbKey: boolean;
  hit: LinkPreviewItem | undefined;
  now: number;
  url: string;
}): boolean {
  const { hasHardcoverKey, hasTmdbKey, hit, now, url } = params;
  if (!hit) {
    return false;
  }
  if (now - new Date(hit.fetchedAt).getTime() >= CACHE_TTL_MS) {
    return false;
  }
  if (hit.status === "error" || isBlockedPageTitle(hit.title)) {
    return false;
  }
  return !needsMediaOrProviderRefresh({
    hasHardcoverKey,
    hasTmdbKey,
    hit,
    url,
  });
}

export const linkPreviewsRouter = {
  resolve: workspaceProcedure
    .input(
      z.object({
        urls: z.array(z.string().url()).max(50),
      })
    )
    .handler(async ({ context, input }) => {
      const uniqueUrls = [...new Set(input.urls)];
      if (uniqueUrls.length === 0) {
        return [] as LinkPreviewItem[];
      }

      const cached = await getCachedLinkPreviews(context.db, uniqueUrls);
      const userIntegrations = await getUserIntegrations(
        context.db,
        context.workspaceUserId
      );
      const integrationsByProvider = new Map(
        userIntegrations.map((item) => [item.provider, item.apiKey])
      );
      const hasTmdbKey = integrationsByProvider.has("tmdb");
      const hasHardcoverKey = integrationsByProvider.has("hardcover");

      const now = Date.now();
      const results: LinkPreviewItem[] = [];
      const toFetch: string[] = [];

      for (const url of uniqueUrls) {
        const hit = cached.get(url);
        if (
          hit &&
          isCachedPreviewFresh({
            hasHardcoverKey,
            hasTmdbKey,
            hit,
            now,
            url,
          })
        ) {
          results.push(normalizePreviewFields(hit));
        } else {
          toFetch.push(url);
        }
      }

      if (toFetch.length > 0) {
        const fetched = await Promise.all(
          toFetch.map(async (url) => {
            const metadata = await fetchMetadataForUrl(
              url,
              integrationsByProvider
            );
            return upsertLinkPreview(context.db, metadata);
          })
        );
        results.push(...fetched);
      }

      const byUrl = new Map(results.map((item) => [item.url, item]));
      return uniqueUrls
        .map((url) => byUrl.get(url))
        .filter((item): item is LinkPreviewItem => item !== undefined);
    }),
};
