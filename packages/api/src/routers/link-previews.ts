import { getCachedLinkPreviews, upsertLinkPreview } from "@kiroku/db/memos";
import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import {
  decodeHtmlEntities,
  getDomainFromUrl,
} from "@kiroku/shared/utils/urls";
import z from "zod";

import { workspaceProcedure } from "../index";

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const FETCH_TIMEOUT_MS = 4000;
const MAX_HTML_BYTES = 512 * 1024;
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

async function readHeadHtml(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    return (await response.text()).slice(0, MAX_HTML_BYTES);
  }

  const decoder = new TextDecoder();
  let html = "";
  let totalBytes = 0;

  const readNextChunk = async (): Promise<void> => {
    if (totalBytes >= MAX_HTML_BYTES || html.includes("</head>")) {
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

  const title =
    metaValues.get("og:title") ??
    metaValues.get("twitter:title") ??
    htmlTitle ??
    null;
  const description =
    metaValues.get("og:description") ??
    metaValues.get("twitter:description") ??
    metaValues.get("description") ??
    null;
  const image = resolveAbsoluteUrl(
    metaValues.get("og:image") ?? metaValues.get("twitter:image"),
    baseUrl
  );
  const favicon =
    resolveAbsoluteUrl(iconHref, baseUrl) ??
    resolveAbsoluteUrl("/favicon.ico", baseUrl);
  const siteName = metaValues.get("og:site_name") ?? domain;

  return {
    url: rawUrl,
    title: title ? title.slice(0, 200) : null,
    description: description ? description.slice(0, 320) : null,
    image,
    favicon,
    siteName: siteName ? siteName.slice(0, 100) : null,
    domain,
    status: title || description || image ? "ok" : "error",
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

async function fetchMetadataForUrl(
  rawUrl: string
): Promise<Omit<LinkPreviewItem, "fetchedAt">> {
  const domain = getDomainFromUrl(rawUrl);
  const parsed = parseSafeHttpUrl(rawUrl);
  if (!parsed) {
    return buildErrorPreview(rawUrl, domain);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "KirokuBot/1.0 (+https://kiroku.local)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
      },
    });

    const finalUrl = response.url || parsed.toString();
    const finalParsed = parseSafeHttpUrl(finalUrl);
    if (!(response.ok && finalParsed)) {
      return buildErrorPreview(rawUrl, domain);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!(contentType.includes("text/html") || contentType.includes("xhtml"))) {
      return {
        url: rawUrl,
        title: domain,
        description: null,
        image: null,
        favicon: resolveAbsoluteUrl("/favicon.ico", finalUrl),
        siteName: domain,
        domain,
        status: "ok",
      };
    }

    const html = await readHeadHtml(response);
    return parseMetadataFromHtml(rawUrl, finalUrl, domain, html);
  } catch {
    return buildErrorPreview(rawUrl, domain);
  } finally {
    clearTimeout(timeoutId);
  }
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
        if (hit && now - new Date(hit.fetchedAt).getTime() < CACHE_TTL_MS) {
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
