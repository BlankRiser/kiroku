import { decodeHtmlEntities, getDomainFromUrl } from "./urls";

export const RICH_LINK_META_KINDS = [
  "product",
  "event",
  "place",
  "music",
  "imdb",
  "book",
  "game",
  "slug_fallback",
] as const;

export type RichLinkMetaKind = (typeof RICH_LINK_META_KINDS)[number];

export const RICH_LINK_AVAILABILITY_VALUES = [
  "in_stock",
  "out_of_stock",
  "preorder",
] as const;

export type RichLinkAvailability =
  (typeof RICH_LINK_AVAILABILITY_VALUES)[number];

export const MUSIC_PREVIEW_KIND_VALUES = [
  "track",
  "album",
  "playlist",
  "episode",
  "show",
  "artist",
] as const;

export type MusicPreviewKind = (typeof MUSIC_PREVIEW_KIND_VALUES)[number];

export const MEDIA_TITLE_KIND_VALUES = ["movie", "tv", "book"] as const;
export type MediaTitleKind = (typeof MEDIA_TITLE_KIND_VALUES)[number];

export const RICH_LINK_SOURCE_VALUES = [
  "tmdb",
  "imdb",
  "hardcover",
  "steam",
  "epic",
] as const;
export type RichLinkSource = (typeof RICH_LINK_SOURCE_VALUES)[number];

export interface RichLinkMeta {
  album?: string | null;
  artist?: string | null;
  audioUrl?: string | null;
  authors?: string[] | null;
  availability?: RichLinkAvailability | null;
  brand?: string | null;
  cast?: string[] | null;
  currency?: string | null;
  developer?: string | null;
  director?: string | null;
  discountPercent?: number | null;
  durationSeconds?: number | null;
  eventDate?: string | null;
  externalId?: string | null;
  genres?: string[] | null;
  highPrice?: number | null;
  kind: RichLinkMetaKind;
  mediaType?: MediaTitleKind | null;
  metacriticScore?: number | null;
  musicKind?: MusicPreviewKind | null;
  pages?: number | null;
  platforms?: string[] | null;
  playerCount?: number | null;
  price?: number | null;
  priceFormatted?: string | null;
  publisher?: string | null;
  rating?: number | null;
  releaseDate?: string | null;
  releaseYear?: number | null;
  reviewCount?: number | null;
  runtimeMinutes?: number | null;
  source?: RichLinkSource | null;
  venue?: string | null;
}

export interface ExtractedHtmlCommerceData {
  description: string | null;
  image: string | null;
  richMeta: RichLinkMeta;
  title: string | null;
}

const JSON_LD_SCRIPT_REGEX =
  /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const NUMERIC_COMMA_REGEX = /,/g;
const NUMERIC_VALUE_REGEX = /(\d+(?:\.\d+)?)/;
const FILE_EXTENSION_REGEX = /\.(?:html?|php|aspx?|jsp)$/i;
const TRAILING_REST_ID_REGEX = /-rest\d+$/i;
const TRAILING_NUMERIC_ID_REGEX = /-\d{4,}$/;
const PURE_ID_SEGMENT_REGEX = /^(?:\d+|[a-z0-9]{4,10})$/i;
const WHITESPACE_REGEX = /\s+/g;
const SLUG_DELIMITER_REGEX = /[-_+]+/;
const HEX_TOKEN_REGEX = /^[0-9a-f]{8,}$/i;
const HTML_TAG_REGEX = /<[^>]+>/g;

const SKIP_SLUG_SEGMENTS = new Set([
  "p",
  "pd",
  "dp",
  "prn",
  "prid",
  "gp",
  "product",
  "products",
  "item",
  "items",
  "buy",
  "order",
  "menu",
  "info",
  "reviews",
  "events",
  "city",
  "shop",
  "in",
  "en",
  "us",
  "uk",
  "collections",
  "category",
]);

const ACRONYM_WORDS = new Set([
  "tv",
  "ac",
  "led",
  "usb",
  "hd",
  "uhd",
  "gb",
  "tb",
  "mb",
  "kg",
  "ml",
  "diy",
  "uv",
  "spf",
  "pro",
  "max",
  "id",
]);

const PRODUCT_TYPES = new Set([
  "Product",
  "ProductGroup",
  "IndividualProduct",
  "ProductModel",
]);
const EVENT_TYPES = new Set([
  "Event",
  "MusicEvent",
  "Festival",
  "SportsEvent",
  "TheaterEvent",
  "ComedyEvent",
  "ExhibitionEvent",
]);
const PLACE_TYPES = new Set([
  "Restaurant",
  "FoodEstablishment",
  "CafeOrCoffeeShop",
  "Bakery",
  "BarOrPub",
  "Hotel",
]);

const BLOCKED_TITLE_PATTERNS = [
  "access denied",
  "just a moment",
  "attention required",
  "verify you are human",
  "robot check",
  "403 forbidden",
  "404 not found",
  "pardon our interruption",
  "are you a robot",
  "security check",
  "captcha",
] as const;

export function isBlockedPageTitle(title: string | null | undefined): boolean {
  if (!title) {
    return false;
  }
  const lower = title.trim().toLowerCase();
  return BLOCKED_TITLE_PATTERNS.some((pattern) => lower.includes(pattern));
}

const GENERIC_PLACEHOLDER_PATTERNS = [
  "product description page",
  "product detail page",
  "untitled",
] as const;

export function isGenericPlaceholderTitle(
  title: string | null | undefined
): boolean {
  if (!title) {
    return false;
  }
  const lower = title.trim().toLowerCase();
  return GENERIC_PLACEHOLDER_PATTERNS.some((pattern) =>
    lower.includes(pattern)
  );
}

function parseNumericValue(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw !== "string") {
    return null;
  }
  const cleaned = raw.replace(NUMERIC_COMMA_REGEX, "").trim();
  const match = NUMERIC_VALUE_REGEX.exec(cleaned);
  if (!match?.[1]) {
    return null;
  }
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function parseAvailability(raw: unknown): RichLinkAvailability | null {
  if (typeof raw !== "string") {
    return null;
  }
  const lower = raw.toLowerCase();
  if (lower.includes("instock") || lower.includes("in stock")) {
    return "in_stock";
  }
  if (
    lower.includes("outofstock") ||
    lower.includes("out of stock") ||
    lower.includes("soldout") ||
    lower.includes("discontinued")
  ) {
    return "out_of_stock";
  }
  if (lower.includes("preorder") || lower.includes("backorder")) {
    return "preorder";
  }
  return null;
}

function readStringValue(value: unknown): string | null {
  if (typeof value === "string") {
    const cleaned = decodeHtmlEntities(value)
      .replace(HTML_TAG_REGEX, " ")
      .replace(WHITESPACE_REGEX, " ")
      .trim();
    return cleaned || null;
  }
  return null;
}

function extractImageUrl(rawImage: unknown): string | null {
  if (typeof rawImage === "string") {
    return rawImage.trim() || null;
  }
  if (Array.isArray(rawImage)) {
    for (const item of rawImage) {
      const found = extractImageUrl(item);
      if (found) {
        return found;
      }
    }
    return null;
  }
  if (rawImage && typeof rawImage === "object") {
    const obj = rawImage as Record<string, unknown>;
    return (
      readStringValue(obj.contentUrl) ??
      readStringValue(obj.url) ??
      readStringValue(obj.thumbnailUrl) ??
      null
    );
  }
  return null;
}

function extractBrandName(rawBrand: unknown): string | null {
  if (typeof rawBrand === "string") {
    return readStringValue(rawBrand);
  }
  if (rawBrand && typeof rawBrand === "object") {
    return readStringValue((rawBrand as Record<string, unknown>).name);
  }
  return null;
}

function extractOfferFields(rawOffers: unknown): {
  availability: RichLinkAvailability | null;
  currency: string | null;
  highPrice: number | null;
  price: number | null;
} {
  const offerList = Array.isArray(rawOffers) ? rawOffers : [rawOffers];
  for (const item of offerList) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const obj = item as Record<string, unknown>;
    const priceSpec =
      obj.priceSpecification && typeof obj.priceSpecification === "object"
        ? (obj.priceSpecification as Record<string, unknown>)
        : null;

    const price =
      parseNumericValue(obj.lowPrice) ??
      parseNumericValue(obj.price) ??
      parseNumericValue(priceSpec?.price);
    const highPrice = parseNumericValue(obj.highPrice);
    const currency =
      readStringValue(obj.priceCurrency) ??
      readStringValue(priceSpec?.priceCurrency) ??
      null;
    const availability = parseAvailability(obj.availability);

    if (price !== null || highPrice !== null || availability !== null) {
      return { price, highPrice, currency, availability };
    }
  }
  return { price: null, highPrice: null, currency: null, availability: null };
}

function extractRatingFields(rawRating: unknown): {
  rating: number | null;
  reviewCount: number | null;
} {
  if (!rawRating || typeof rawRating !== "object") {
    return { rating: null, reviewCount: null };
  }
  const obj = rawRating as Record<string, unknown>;
  const rawVal = parseNumericValue(obj.ratingValue);
  const rating =
    rawVal !== null && rawVal > 0 && rawVal <= 5
      ? Number(rawVal.toFixed(1))
      : null;
  const countVal =
    parseNumericValue(obj.reviewCount) ?? parseNumericValue(obj.ratingCount);
  const reviewCount =
    countVal !== null && countVal > 0 ? Math.round(countVal) : null;
  return { rating, reviewCount };
}

function extractVenueName(rawLocation: unknown): string | null {
  if (typeof rawLocation === "string") {
    return readStringValue(rawLocation);
  }
  if (rawLocation && typeof rawLocation === "object") {
    const obj = rawLocation as Record<string, unknown>;
    const name = readStringValue(obj.name);
    if (name) {
      return name;
    }
    if (obj.address && typeof obj.address === "object") {
      const addr = obj.address as Record<string, unknown>;
      return (
        readStringValue(addr.addressLocality) ??
        readStringValue(addr.streetAddress) ??
        null
      );
    }
  }
  return null;
}

function collectJsonLdNodes(
  input: unknown,
  out: Record<string, unknown>[]
): void {
  if (!input) {
    return;
  }
  if (Array.isArray(input)) {
    for (const item of input) {
      collectJsonLdNodes(item, out);
    }
    return;
  }
  if (typeof input === "object") {
    const obj = input as Record<string, unknown>;
    if (Array.isArray(obj["@graph"])) {
      collectJsonLdNodes(obj["@graph"], out);
    }
    if (obj["@type"]) {
      out.push(obj);
    }
  }
}

function normalizeNodeTypes(rawType: unknown): string[] {
  if (typeof rawType === "string") {
    return [rawType];
  }
  if (Array.isArray(rawType)) {
    return rawType.filter((item): item is string => typeof item === "string");
  }
  return [];
}

function classifyJsonLdKind(types: string[]): RichLinkMetaKind | null {
  if (types.some((t) => PRODUCT_TYPES.has(t))) {
    return "product";
  }
  if (types.some((t) => EVENT_TYPES.has(t))) {
    return "event";
  }
  if (types.some((t) => PLACE_TYPES.has(t))) {
    return "place";
  }
  return null;
}

function buildJsonLdCandidate(
  node: Record<string, unknown>,
  kind: RichLinkMetaKind
): ExtractedHtmlCommerceData {
  const offer = extractOfferFields(node.offers);
  const { rating, reviewCount } = extractRatingFields(node.aggregateRating);
  const brand =
    extractBrandName(node.brand) ?? extractBrandName(node.organizer) ?? null;

  return {
    title: readStringValue(node.name),
    description: readStringValue(node.description),
    image: extractImageUrl(node.image),
    richMeta: {
      kind,
      brand,
      price: offer.price,
      highPrice: offer.highPrice,
      currency: offer.currency,
      availability: offer.availability,
      rating,
      reviewCount,
      eventDate: kind === "event" ? readStringValue(node.startDate) : null,
      venue:
        kind === "event" || kind === "place"
          ? extractVenueName(node.location ?? node.address)
          : null,
    },
  };
}

function scoreCommerceCandidate(candidate: ExtractedHtmlCommerceData): number {
  let score = 0;
  if (candidate.richMeta.kind === "product") {
    score += 30;
  } else if (candidate.richMeta.kind === "event") {
    score += 25;
  } else {
    score += 10;
  }
  if (
    candidate.richMeta.price !== null &&
    candidate.richMeta.price !== undefined
  ) {
    score += 15;
  }
  if (
    candidate.richMeta.rating !== null &&
    candidate.richMeta.rating !== undefined
  ) {
    score += 5;
  }
  if (candidate.title) {
    score += 5;
  }
  if (candidate.image) {
    score += 5;
  }
  return score;
}

function collectBestJsonLdCandidate(
  html: string
): ExtractedHtmlCommerceData | null {
  const nodes: Record<string, unknown>[] = [];
  JSON_LD_SCRIPT_REGEX.lastIndex = 0;
  let match = JSON_LD_SCRIPT_REGEX.exec(html);

  while (match !== null) {
    const rawJson = (match[1] ?? "").trim();
    if (rawJson) {
      try {
        collectJsonLdNodes(JSON.parse(rawJson), nodes);
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }
    match = JSON_LD_SCRIPT_REGEX.exec(html);
  }

  let best: ExtractedHtmlCommerceData | null = null;
  let bestScore = -1;

  for (const node of nodes) {
    const kind = classifyJsonLdKind(normalizeNodeTypes(node["@type"]));
    if (!kind) {
      continue;
    }
    const candidate = buildJsonLdCandidate(node, kind);
    const score = scoreCommerceCandidate(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}

export function extractRichMetaFromHtml(
  html: string,
  metaValues: ReadonlyMap<string, string>
): ExtractedHtmlCommerceData | null {
  const best = collectBestJsonLdCandidate(html);

  const metaPrice = parseNumericValue(
    metaValues.get("product:price:amount") ?? metaValues.get("og:price:amount")
  );
  const metaCurrency =
    metaValues.get("product:price:currency") ??
    metaValues.get("og:price:currency") ??
    null;
  const metaBrand =
    metaValues.get("product:brand") ?? metaValues.get("og:brand") ?? null;
  const metaAvailability = parseAvailability(
    metaValues.get("product:availability")
  );

  if (best) {
    return {
      ...best,
      richMeta: {
        ...best.richMeta,
        price: best.richMeta.price ?? metaPrice,
        currency: best.richMeta.currency ?? metaCurrency,
        brand: best.richMeta.brand ?? metaBrand,
        availability: best.richMeta.availability ?? metaAvailability,
      },
    };
  }

  if (metaPrice !== null || metaBrand !== null || metaAvailability !== null) {
    return {
      title: null,
      description: null,
      image: null,
      richMeta: {
        kind: "product",
        price: metaPrice,
        currency: metaCurrency,
        brand: metaBrand,
        availability: metaAvailability,
      },
    };
  }

  return null;
}

function formatSlugToken(word: string): string {
  const lower = word.toLowerCase();
  if (ACRONYM_WORDS.has(lower)) {
    return lower.toUpperCase();
  }
  return `${lower.slice(0, 1).toUpperCase()}${lower.slice(1)}`;
}

function cleanSlugText(rawSegment: string): string {
  const decoded = decodeURIComponent(rawSegment)
    .replace(FILE_EXTENSION_REGEX, "")
    .replace(TRAILING_REST_ID_REGEX, "")
    .replace(TRAILING_NUMERIC_ID_REGEX, "");

  const words = decoded
    .split(SLUG_DELIMITER_REGEX)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !HEX_TOKEN_REGEX.test(part));

  return words.map(formatSlugToken).join(" ");
}

function deriveSiteLabelFromDomain(domain: string): string {
  const root = domain.split(".")[0] ?? domain;
  return root.slice(0, 1).toUpperCase() + root.slice(1);
}

export function buildUrlSlugFallbackData(rawUrl: string): {
  description: string | null;
  domain: string;
  siteName: string;
  title: string;
} | null {
  try {
    const parsed = new URL(rawUrl);
    const domain = getDomainFromUrl(rawUrl);
    const siteName = deriveSiteLabelFromDomain(domain);
    const rawSegments = parsed.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);

    const descriptiveSegments: string[] = [];
    for (const seg of rawSegments) {
      const lower = seg.toLowerCase();
      if (SKIP_SLUG_SEGMENTS.has(lower) || PURE_ID_SEGMENT_REGEX.test(seg)) {
        continue;
      }
      const cleaned = cleanSlugText(seg);
      if (cleaned) {
        descriptiveSegments.push(cleaned);
      }
    }

    if (descriptiveSegments.length === 0) {
      return null;
    }

    // Prefer the longest hyphenated slug segment as the main title (e.g., product or restaurant name)
    let primaryIndex = 0;
    let maxScore = -1;
    for (let i = 0; i < descriptiveSegments.length; i += 1) {
      const candidate = descriptiveSegments[i] ?? "";
      const wordCount = candidate.split(" ").length;
      const score = wordCount * 100 + candidate.length;
      if (score > maxScore) {
        maxScore = score;
        primaryIndex = i;
      }
    }

    const title = descriptiveSegments[primaryIndex] ?? "";
    if (!title || title.split(" ").length < 2) {
      return null;
    }

    const contextSegments = descriptiveSegments.filter(
      (_, idx) => idx !== primaryIndex && idx < 2
    );
    const description =
      contextSegments.length > 0
        ? `${siteName} · ${contextSegments.join(" · ")}`
        : `${siteName} · ${domain}`;

    return {
      title: title.slice(0, 200),
      description: description.slice(0, 320),
      siteName,
      domain,
    };
  } catch {
    return null;
  }
}

export function formatCommercePrice(
  amount: number,
  currency?: string | null
): string {
  const code = currency?.trim().toUpperCase();
  if (code) {
    try {
      const locale = code === "INR" ? "en-IN" : "en-US";
      const hasDecimals = !Number.isInteger(amount);
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: code,
        maximumFractionDigits: hasDecimals ? 2 : 0,
      }).format(amount);
    } catch {
      return `${code} ${amount}`;
    }
  }
  return String(amount);
}

export function formatCommercePriceSummary(meta: RichLinkMeta): string | null {
  if (meta.price === null || meta.price === undefined) {
    return null;
  }
  const lowFormatted = formatCommercePrice(meta.price, meta.currency);
  if (
    meta.highPrice !== null &&
    meta.highPrice !== undefined &&
    meta.highPrice > meta.price
  ) {
    return `${lowFormatted} – ${formatCommercePrice(meta.highPrice, meta.currency)}`;
  }
  return lowFormatted;
}

export function formatEventDateLabel(
  rawDate: string | null | undefined
): string | null {
  if (!rawDate) {
    return null;
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate.slice(0, 32);
  }
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
