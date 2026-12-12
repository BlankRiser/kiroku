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
  decodeHtmlEntities,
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

  const metaTitle =
    metaValues.get("og:title") ?? metaValues.get("twitter:title") ?? null;
  const preferredTitle =
    metaTitle && !isGenericPlaceholderTitle(metaTitle)
      ? metaTitle
      : (commerce?.title ?? htmlTitle ?? metaTitle ?? null);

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
  const richMeta = commerce?.richMeta ?? null;

  if (!(preferredTitle || description || image || richMeta)) {
    return (
      buildSlugFallbackPreview(rawUrl, baseUrl, domain) ??
      buildErrorPreview(rawUrl, domain)
    );
  }

  return {
    url: rawUrl,
    title: preferredTitle ? preferredTitle.slice(0, 200) : null,
    description: description ? description.slice(0, 320) : null,
    image,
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

async function fetchMetadataForUrl(
  rawUrl: string
): Promise<Omit<LinkPreviewItem, "fetchedAt">> {
  const domain = getDomainFromUrl(rawUrl);
  const parsed = parseSafeHttpUrl(rawUrl);
  if (!parsed) {
    return buildErrorPreview(rawUrl, domain);
  }

  if (isPinterestUrl(rawUrl)) {
    return fetchPinterestMetadata(rawUrl, parsed);
  }

  if (isMapUrl(rawUrl)) {
    return fetchMapMetadata(rawUrl, parsed);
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
      const now = Date.now();
      const results: LinkPreviewItem[] = [];
      const toFetch: string[] = [];

      for (const url of uniqueUrls) {
        const hit = cached.get(url);
        const needsPinterestRefresh = isPinterestUrl(url) && !hit?.image;
        const needsMapRefresh = isMapUrl(url) && !hit?.location;
        const needsBlockedOrErrorRefresh =
          hit?.status === "error" || isBlockedPageTitle(hit?.title);
        if (
          hit &&
          !needsPinterestRefresh &&
          !needsMapRefresh &&
          !needsBlockedOrErrorRefresh &&
          now - new Date(hit.fetchedAt).getTime() < CACHE_TTL_MS
        ) {
          results.push(normalizePreviewFields(hit));
        } else {
          toFetch.push(url);
        }
      }

      if (toFetch.length > 0) {
        const fetched = await Promise.all(
          toFetch.map(async (url) => {
            const metadata = await fetchMetadataForUrl(url);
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
