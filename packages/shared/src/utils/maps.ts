export const MAP_PROVIDER_IDS = [
  "google",
  "apple",
  "bing",
  "openstreetmap",
  "waze",
  "here",
  "yandex",
  "osmand",
  "organic-maps",
  "duckduckgo",
  "geohack",
] as const;

export type MapProviderId = (typeof MAP_PROVIDER_IDS)[number];

export interface MapLocationData {
  address?: string | null;
  hasMarker: boolean;
  label?: string | null;
  latitude: number;
  longitude: number;
  provider: MapProviderId;
  providerName: string;
  resolvedUrl: string;
  zoom?: number;
}

const WWW_PREFIX_REGEX = /^www\./;
const HERE_PATH_PREFIX_REGEX = /^\/[rlp]\//;
const LEADING_HASH_REGEX = /^#/;
const GOOGLE_HOST_REGEX = /^(?:(?:www|maps)\.)?google\.[a-z.]{2,}$/i;
const GOOGLE_SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.co"]);
const APPLE_HOSTS = new Set([
  "maps.apple.com",
  "beta.maps.apple.com",
  "maps.apple",
  "apple.co",
]);
const BING_HOSTS = new Set(["bing.com", "www.bing.com", "cn.bing.com"]);
const OSM_HOSTS = new Set([
  "openstreetmap.org",
  "www.openstreetmap.org",
  "m.openstreetmap.org",
  "osm.org",
  "maps.wikimedia.org",
]);
const WAZE_HOSTS = new Set(["waze.com", "www.waze.com", "ul.waze.com"]);
const HERE_HOSTS = new Set(["wego.here.com", "share.here.com", "her.is"]);
const YANDEX_MAP_HOST_REGEX = /^(?:(?:www|maps)\.)?yandex\.[a-z.]{2,}$/i;
const OSMAND_HOSTS = new Set(["osmand.net", "www.osmand.net"]);
const ORGANIC_MAPS_HOSTS = new Set(["omaps.app", "ge0.me"]);
const GEOHACK_HOSTS = new Set(["geohack.toolforge.org", "tools.wmflabs.org"]);

const LAT_LNG_PAIR_REGEX = /(-?\d+(?:\.\d+)?)\s*[,~_/ ]\s*(-?\d+(?:\.\d+)?)/;
const GOOGLE_EXACT_PLACE_PIN_REGEX =
  /!8m2!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/;
const GOOGLE_PIN_DATA_REGEX = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g;
const GOOGLE_AT_VIEW_REGEX =
  /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)([zam]))?/i;
const GOOGLE_PLACE_SLUG_REGEX = /\/maps\/place\/([^/@?]+)/;
const OSM_HASH_REGEX =
  /map=(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/;
const OSMAND_HASH_REGEX =
  /(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/;
const BING_SP_POINT_REGEX =
  /point\.(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)(?:_([^~]+))?/;
const BING_RTP_POS_REGEX =
  /pos\.(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)(?:_([^~]+))?/g;
const WAZE_TO_LL_REGEX = /ll\.(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/;
const ORGANIC_PATH_COORD_REGEX = /^\/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/;
const GEOHACK_PARAM_REGEX =
  /(-?\d+(?:\.\d+)?)_([NS])_(-?\d+(?:\.\d+)?)_([EW])/i;

const META_PLACE_LAT_REGEX =
  /<meta[^>]+(?:property|name)=["']place:location:latitude["'][^>]+content=["'](-?\d+(?:\.\d+)?)["']/i;
const META_PLACE_LNG_REGEX =
  /<meta[^>]+(?:property|name)=["']place:location:longitude["'][^>]+content=["'](-?\d+(?:\.\d+)?)["']/i;
const META_GEO_POSITION_REGEX =
  /<meta[^>]+name=["']geo\.position["'][^>]+content=["'](-?\d+(?:\d+)?(?:\.\d+)?)[;,]\s*(-?\d+(?:\.\d+)?)["']/i;
const META_OG_TITLE_REGEX =
  /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i;
const CANONICAL_LINK_REGEX =
  /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i;

const MAP_PROVIDER_NAMES: Record<MapProviderId, string> = {
  google: "Google Maps",
  apple: "Apple Maps",
  bing: "Bing Maps",
  openstreetmap: "OpenStreetMap",
  waze: "Waze",
  here: "HERE WeGo",
  yandex: "Yandex Maps",
  osmand: "OsmAnd",
  "organic-maps": "Organic Maps",
  duckduckgo: "DuckDuckGo Maps",
  geohack: "GeoHack",
};

export function isValidLatitudeLongitude(
  latitude: number,
  longitude: number
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function clampMapZoom(zoom: number | undefined, fallback = 14): number {
  if (zoom === undefined || !Number.isFinite(zoom)) {
    return fallback;
  }
  return Math.min(20, Math.max(1, Number(zoom.toFixed(2))));
}

export function formatCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

function zoomFromSpanDegrees(
  latSpan: number,
  lngSpan: number
): number | undefined {
  const maxSpan = Math.max(latSpan, lngSpan);
  if (!Number.isFinite(maxSpan) || maxSpan <= 0) {
    return undefined;
  }
  return clampMapZoom(Math.log2(360 / maxSpan), 12);
}

function parseCoordinatePair(
  raw: string | null | undefined
): { lat: number; lng: number } | null {
  if (!raw) {
    return null;
  }
  const match = LAT_LNG_PAIR_REGEX.exec(raw.trim());
  if (!match) {
    return null;
  }
  const lat = Number.parseFloat(match[1] ?? "");
  const lng = Number.parseFloat(match[2] ?? "");
  return isValidLatitudeLongitude(lat, lng) ? { lat, lng } : null;
}

function decodePlusText(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  try {
    const cleaned = decodeURIComponent(raw.replaceAll("+", " ")).trim();
    return cleaned || null;
  } catch {
    const cleaned = raw.replaceAll("+", " ").trim();
    return cleaned || null;
  }
}

function isGoogleHost(host: string, path: string): boolean {
  if (GOOGLE_SHORT_HOSTS.has(host)) {
    return true;
  }
  return (
    GOOGLE_HOST_REGEX.test(host) &&
    (host.startsWith("maps.") || path.startsWith("/maps"))
  );
}

function isBingHost(host: string, path: string): boolean {
  return (
    host === "binged.it" || (BING_HOSTS.has(host) && path.startsWith("/maps"))
  );
}

function isYandexMapHost(host: string, path: string): boolean {
  return (
    YANDEX_MAP_HOST_REGEX.test(host) &&
    (host.startsWith("maps.") || path.startsWith("/maps"))
  );
}

function isDuckDuckGoMapUrl(parsed: URL, host: string): boolean {
  if (host.replace(WWW_PREFIX_REGEX, "") !== "duckduckgo.com") {
    return false;
  }
  const ia = parsed.searchParams.get("iaxm") ?? parsed.searchParams.get("ia");
  return ia === "maps";
}

export function detectMapProvider(parsed: URL): MapProviderId | null {
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();

  if (isGoogleHost(host, path)) {
    return "google";
  }
  if (APPLE_HOSTS.has(host)) {
    return host === "apple.co" && !path.includes("map") ? null : "apple";
  }
  if (isBingHost(host, path)) {
    return "bing";
  }
  if (OSM_HOSTS.has(host)) {
    return "openstreetmap";
  }
  if (
    WAZE_HOSTS.has(host) &&
    (path.startsWith("/ul") || path.includes("map"))
  ) {
    return "waze";
  }
  if (HERE_HOSTS.has(host)) {
    return "here";
  }
  if (isYandexMapHost(host, path)) {
    return "yandex";
  }
  if (OSMAND_HOSTS.has(host) && path.startsWith("/map")) {
    return "osmand";
  }
  if (ORGANIC_MAPS_HOSTS.has(host)) {
    return "organic-maps";
  }
  if (
    GEOHACK_HOSTS.has(host) &&
    (path.includes("geohack") || parsed.searchParams.has("params"))
  ) {
    return "geohack";
  }
  return isDuckDuckGoMapUrl(parsed, host) ? "duckduckgo" : null;
}

export function isMapUrl(rawUrl: string): boolean {
  try {
    return detectMapProvider(new URL(rawUrl)) !== null;
  } catch {
    return false;
  }
}

export function isShortMapUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      GOOGLE_SHORT_HOSTS.has(host) ||
      host === "binged.it" ||
      host === "share.here.com" ||
      host === "her.is" ||
      (host === "osm.org" && parsed.pathname.startsWith("/go/")) ||
      (host === "maps.apple.com" &&
        !(
          parsed.searchParams.has("coordinate") ||
          parsed.searchParams.has("center")
        ))
    );
  } catch {
    return false;
  }
}

function extractGooglePinCoords(
  full: string
): { lat: number; lng: number } | null {
  const exactPin = GOOGLE_EXACT_PLACE_PIN_REGEX.exec(full);
  if (exactPin) {
    const lat = Number.parseFloat(exactPin[1] ?? "");
    const lng = Number.parseFloat(exactPin[2] ?? "");
    return isValidLatitudeLongitude(lat, lng) ? { lat, lng } : null;
  }

  GOOGLE_PIN_DATA_REGEX.lastIndex = 0;
  let lastMatch: RegExpExecArray | null = null;
  let current = GOOGLE_PIN_DATA_REGEX.exec(full);
  while (current !== null) {
    lastMatch = current;
    current = GOOGLE_PIN_DATA_REGEX.exec(full);
  }
  if (!lastMatch) {
    return null;
  }
  const lat = Number.parseFloat(lastMatch[1] ?? "");
  const lng = Number.parseFloat(lastMatch[2] ?? "");
  return isValidLatitudeLongitude(lat, lng) ? { lat, lng } : null;
}

function extractGoogleAtViewport(full: string): {
  coords: { lat: number; lng: number } | null;
  zoom: number | undefined;
} {
  const atMatch = GOOGLE_AT_VIEW_REGEX.exec(full);
  if (!atMatch) {
    return { coords: null, zoom: undefined };
  }
  const lat = Number.parseFloat(atMatch[1] ?? "");
  const lng = Number.parseFloat(atMatch[2] ?? "");
  if (!isValidLatitudeLongitude(lat, lng)) {
    return { coords: null, zoom: undefined };
  }

  const rawZ = atMatch[3] ? Number.parseFloat(atMatch[3]) : undefined;
  const unit = atMatch[4]?.toLowerCase();
  let zoom: number | undefined;
  if (rawZ !== undefined && Number.isFinite(rawZ)) {
    zoom =
      unit === "m" || unit === "a"
        ? clampMapZoom(Math.log2(36_000_000 / Math.max(rawZ, 50)), 14)
        : clampMapZoom(rawZ, 14);
  }
  return { coords: { lat, lng }, zoom };
}

function parseGoogleMapsUrl(parsed: URL): MapLocationData | null {
  const full = parsed.toString();
  const slugMatch = GOOGLE_PLACE_SLUG_REGEX.exec(parsed.pathname);
  const placeLabel = decodePlusText(slugMatch?.[1]);

  const pinCoords = extractGooglePinCoords(full);
  const { coords: atCoords, zoom: atZoom } = extractGoogleAtViewport(full);

  const queryParam =
    parsed.searchParams.get("q") ??
    parsed.searchParams.get("query") ??
    parsed.searchParams.get("destination") ??
    parsed.searchParams.get("daddr");
  const paramPin = parseCoordinatePair(queryParam);
  const centerParam = parseCoordinatePair(
    parsed.searchParams.get("ll") ??
      parsed.searchParams.get("center") ??
      parsed.searchParams.get("sll") ??
      parsed.searchParams.get("viewpoint")
  );

  const chosen = pinCoords ?? paramPin ?? atCoords ?? centerParam;
  if (!chosen) {
    return null;
  }

  const hasMarker = Boolean(
    pinCoords || paramPin || placeLabel || parsed.pathname.includes("/place/")
  );

  let zoom = atZoom;
  if (pinCoords && atCoords) {
    const delta = Math.max(
      Math.abs(pinCoords.lat - atCoords.lat),
      Math.abs(pinCoords.lng - atCoords.lng)
    );
    if (delta > 0.25) {
      zoom = 14;
    }
  }

  const rawTextLabel =
    placeLabel ?? (!paramPin && queryParam ? decodePlusText(queryParam) : null);

  return {
    provider: "google",
    providerName: MAP_PROVIDER_NAMES.google,
    latitude: chosen.lat,
    longitude: chosen.lng,
    zoom: clampMapZoom(zoom, hasMarker ? 15 : 14),
    label: rawTextLabel,
    hasMarker,
    resolvedUrl: full,
  };
}

function parseAppleMapsUrl(parsed: URL): MapLocationData | null {
  const coord =
    parseCoordinatePair(parsed.searchParams.get("coordinate")) ??
    parseCoordinatePair(parsed.searchParams.get("ll")) ??
    parseCoordinatePair(parsed.searchParams.get("q")) ??
    parseCoordinatePair(parsed.searchParams.get("sll")) ??
    parseCoordinatePair(parsed.searchParams.get("center"));

  if (!coord) {
    return null;
  }

  const spanCoords = parseCoordinatePair(
    parsed.searchParams.get("span") ?? parsed.searchParams.get("spn")
  );
  const explicitZoom = parsed.searchParams.get("z")
    ? Number.parseFloat(parsed.searchParams.get("z") ?? "")
    : undefined;
  const zoom =
    explicitZoom ??
    (spanCoords
      ? zoomFromSpanDegrees(Math.abs(spanCoords.lat), Math.abs(spanCoords.lng))
      : undefined);

  const label = decodePlusText(
    parsed.searchParams.get("name") ?? parsed.searchParams.get("q")
  );
  const address = decodePlusText(parsed.searchParams.get("address"));
  const isPlace =
    parsed.pathname.includes("/place") ||
    parsed.searchParams.has("coordinate") ||
    parsed.searchParams.has("place-id") ||
    Boolean(label);

  return {
    provider: "apple",
    providerName: MAP_PROVIDER_NAMES.apple,
    latitude: coord.lat,
    longitude: coord.lng,
    zoom: clampMapZoom(zoom, isPlace ? 15 : 13),
    label: parseCoordinatePair(label) ? null : label,
    address,
    hasMarker: isPlace && !parsed.pathname.includes("/frame"),
    resolvedUrl: parsed.toString(),
  };
}

function extractBingRegexCoord(
  raw: string | null,
  regex: RegExp,
  useLast: boolean
): { label: string | null; lat: number; lng: number } | null {
  if (!raw) {
    return null;
  }
  regex.lastIndex = 0;
  let match = regex.exec(raw);
  let resolved: { label: string | null; lat: number; lng: number } | null =
    null;
  while (match !== null) {
    const lat = Number.parseFloat(match[1] ?? "");
    const lng = Number.parseFloat(match[2] ?? "");
    if (isValidLatitudeLongitude(lat, lng)) {
      resolved = { lat, lng, label: decodePlusText(match[3]) };
      if (!useLast) {
        return resolved;
      }
    }
    match = regex.exec(raw);
  }
  return resolved;
}

function parseBingMapsUrl(parsed: URL): MapLocationData | null {
  const spCoord = extractBingRegexCoord(
    parsed.searchParams.get("sp"),
    BING_SP_POINT_REGEX,
    false
  );
  const rtpCoord = extractBingRegexCoord(
    parsed.searchParams.get("rtp"),
    BING_RTP_POS_REGEX,
    true
  );
  const cpCoord = parseCoordinatePair(parsed.searchParams.get("cp"));
  const whereCoord = parseCoordinatePair(
    parsed.searchParams.get("where1") ??
      parsed.searchParams.get("point") ??
      parsed.searchParams.get("q")
  );

  const chosen = spCoord ?? rtpCoord ?? whereCoord ?? cpCoord;
  if (!chosen) {
    return null;
  }

  const lvlRaw = parsed.searchParams.get("lvl");
  const zoom = lvlRaw ? Number.parseFloat(lvlRaw) : undefined;
  const queryLabel = decodePlusText(parsed.searchParams.get("q"));
  const label =
    spCoord?.label ??
    rtpCoord?.label ??
    (parseCoordinatePair(queryLabel) ? null : queryLabel);
  const ss = parsed.searchParams.get("ss") ?? "";
  const hasMarker = Boolean(
    spCoord ||
      rtpCoord ||
      whereCoord ||
      label ||
      ss.includes("ypid") ||
      ss.includes("id.")
  );

  return {
    provider: "bing",
    providerName: MAP_PROVIDER_NAMES.bing,
    latitude: chosen.lat,
    longitude: chosen.lng,
    zoom: clampMapZoom(zoom, hasMarker ? 15 : 13),
    label,
    hasMarker,
    resolvedUrl: parsed.toString(),
  };
}

function parseOpenStreetMapUrl(parsed: URL): MapLocationData | null {
  const mlat = parsed.searchParams.get("mlat");
  const mlon = parsed.searchParams.get("mlon");
  const markerLat = mlat ? Number.parseFloat(mlat) : Number.NaN;
  const markerLng = mlon ? Number.parseFloat(mlon) : Number.NaN;
  const hasExplicitMarker = isValidLatitudeLongitude(markerLat, markerLng);

  const hashMatch = OSM_HASH_REGEX.exec(parsed.hash);
  let hashZoom: number | undefined;
  let hashCoords: { lat: number; lng: number } | null = null;
  if (hashMatch) {
    const z = Number.parseFloat(hashMatch[1] ?? "");
    const lat = Number.parseFloat(hashMatch[2] ?? "");
    const lng = Number.parseFloat(hashMatch[3] ?? "");
    if (isValidLatitudeLongitude(lat, lng)) {
      hashCoords = { lat, lng };
      hashZoom = Number.isFinite(z) ? z : undefined;
    }
  }

  const queryZoomRaw = parsed.searchParams.get("zoom");
  const zoom =
    (queryZoomRaw ? Number.parseFloat(queryZoomRaw) : undefined) ?? hashZoom;

  if (hasExplicitMarker) {
    return {
      provider: "openstreetmap",
      providerName: MAP_PROVIDER_NAMES.openstreetmap,
      latitude: markerLat,
      longitude: markerLng,
      zoom: clampMapZoom(zoom, 15),
      hasMarker: true,
      resolvedUrl: parsed.toString(),
    };
  }

  if (!hashCoords) {
    return null;
  }

  const hasEntityPath =
    parsed.pathname.includes("/node/") ||
    parsed.pathname.includes("/way/") ||
    parsed.pathname.includes("/relation/");

  return {
    provider: "openstreetmap",
    providerName: MAP_PROVIDER_NAMES.openstreetmap,
    latitude: hashCoords.lat,
    longitude: hashCoords.lng,
    zoom: clampMapZoom(zoom, 14),
    hasMarker: hasEntityPath,
    resolvedUrl: parsed.toString(),
  };
}

function parseWazeUrl(parsed: URL): MapLocationData | null {
  const llCoord = parseCoordinatePair(
    parsed.searchParams.get("ll") ?? parsed.searchParams.get("latlng")
  );
  const toRaw = parsed.searchParams.get("to") ?? "";
  const toMatch = WAZE_TO_LL_REGEX.exec(toRaw);
  const toLat = toMatch ? Number.parseFloat(toMatch[1] ?? "") : Number.NaN;
  const toLng = toMatch ? Number.parseFloat(toMatch[2] ?? "") : Number.NaN;
  const toCoord = isValidLatitudeLongitude(toLat, toLng)
    ? { lat: toLat, lng: toLng }
    : null;

  const coord = llCoord ?? toCoord;
  if (!coord) {
    return null;
  }

  const zRaw = parsed.searchParams.get("z") ?? parsed.searchParams.get("zoom");
  const label = decodePlusText(parsed.searchParams.get("q"));
  return {
    provider: "waze",
    providerName: MAP_PROVIDER_NAMES.waze,
    latitude: coord.lat,
    longitude: coord.lng,
    zoom: clampMapZoom(zRaw ? Number.parseFloat(zRaw) : undefined, 15),
    label: parseCoordinatePair(label) ? null : label,
    hasMarker: true,
    resolvedUrl: parsed.toString(),
  };
}

function parseHereUrl(parsed: URL): MapLocationData | null {
  const mapParam = parsed.searchParams.get("map");
  if (mapParam) {
    const parts = mapParam.split(",");
    const lat = Number.parseFloat(parts[0] ?? "");
    const lng = Number.parseFloat(parts[1] ?? "");
    const zoom = parts[2] ? Number.parseFloat(parts[2]) : undefined;
    if (isValidLatitudeLongitude(lat, lng)) {
      const hasPin =
        parsed.pathname.includes("/p/") ||
        parsed.searchParams.has("title") ||
        parsed.searchParams.has("msg");
      return {
        provider: "here",
        providerName: MAP_PROVIDER_NAMES.here,
        latitude: lat,
        longitude: lng,
        zoom: clampMapZoom(zoom, hasPin ? 15 : 14),
        label: decodePlusText(
          parsed.searchParams.get("title") ?? parsed.searchParams.get("msg")
        ),
        hasMarker: hasPin,
        resolvedUrl: parsed.toString(),
      };
    }
  }

  const pathCoord = parseCoordinatePair(
    parsed.pathname.replace(HERE_PATH_PREFIX_REGEX, "")
  );
  if (!pathCoord) {
    return null;
  }

  return {
    provider: "here",
    providerName: MAP_PROVIDER_NAMES.here,
    latitude: pathCoord.lat,
    longitude: pathCoord.lng,
    zoom: 15,
    hasMarker: true,
    resolvedUrl: parsed.toString(),
  };
}

function parseLonLatPair(
  raw: string | null | undefined
): { lat: number; lng: number } | null {
  const pair = parseCoordinatePair(raw);
  if (!pair) {
    return null;
  }
  // Yandex encodes (longitude, latitude)
  return isValidLatitudeLongitude(pair.lng, pair.lat)
    ? { lat: pair.lng, lng: pair.lat }
    : null;
}

function parseYandexMapsUrl(parsed: URL): MapLocationData | null {
  const pinCoord =
    parseLonLatPair(parsed.searchParams.get("pt")) ??
    parseLonLatPair(parsed.searchParams.get("whatshere[point]"));
  const centerCoord = parseLonLatPair(parsed.searchParams.get("ll"));
  const chosen = pinCoord ?? centerCoord;
  if (!chosen) {
    return null;
  }

  const zoomRaw = parsed.searchParams.get("z");
  const label = decodePlusText(parsed.searchParams.get("text"));
  const hasMarker = Boolean(
    pinCoord || parsed.pathname.includes("/org/") || label
  );

  return {
    provider: "yandex",
    providerName: MAP_PROVIDER_NAMES.yandex,
    latitude: chosen.lat,
    longitude: chosen.lng,
    zoom: clampMapZoom(
      zoomRaw ? Number.parseFloat(zoomRaw) : undefined,
      hasMarker ? 15 : 13
    ),
    label,
    hasMarker,
    resolvedUrl: parsed.toString(),
  };
}

function parseOsmAndUrl(parsed: URL): MapLocationData | null {
  const pinCoord = parseCoordinatePair(parsed.searchParams.get("pin"));
  const hashMatch = OSMAND_HASH_REGEX.exec(
    parsed.hash.replace(LEADING_HASH_REGEX, "")
  );
  const hashZoom = hashMatch
    ? Number.parseFloat(hashMatch[1] ?? "")
    : undefined;
  const hashLat = hashMatch
    ? Number.parseFloat(hashMatch[2] ?? "")
    : Number.NaN;
  const hashLng = hashMatch
    ? Number.parseFloat(hashMatch[3] ?? "")
    : Number.NaN;
  const hashCoord = isValidLatitudeLongitude(hashLat, hashLng)
    ? { lat: hashLat, lng: hashLng }
    : null;

  const chosen = pinCoord ?? hashCoord;
  if (!chosen) {
    return null;
  }

  return {
    provider: "osmand",
    providerName: MAP_PROVIDER_NAMES.osmand,
    latitude: chosen.lat,
    longitude: chosen.lng,
    zoom: clampMapZoom(hashZoom, pinCoord ? 15 : 13),
    hasMarker: Boolean(pinCoord),
    resolvedUrl: parsed.toString(),
  };
}

function parseOrganicMapsUrl(parsed: URL): MapLocationData | null {
  const match = ORGANIC_PATH_COORD_REGEX.exec(parsed.pathname);
  if (!match) {
    return null;
  }
  const lat = Number.parseFloat(match[1] ?? "");
  const lng = Number.parseFloat(match[2] ?? "");
  if (!isValidLatitudeLongitude(lat, lng)) {
    return null;
  }
  const zRaw = parsed.searchParams.get("z");
  return {
    provider: "organic-maps",
    providerName: MAP_PROVIDER_NAMES["organic-maps"],
    latitude: lat,
    longitude: lng,
    zoom: clampMapZoom(zRaw ? Number.parseFloat(zRaw) : undefined, 15),
    hasMarker: true,
    resolvedUrl: parsed.toString(),
  };
}

function parseGeoHackUrl(parsed: URL): MapLocationData | null {
  const paramsRaw = parsed.searchParams.get("params") ?? "";
  const match = GEOHACK_PARAM_REGEX.exec(paramsRaw);
  if (!match) {
    return null;
  }
  const latAbs = Number.parseFloat(match[1] ?? "");
  const latHem = (match[2] ?? "N").toUpperCase();
  const lngAbs = Number.parseFloat(match[3] ?? "");
  const lngHem = (match[4] ?? "E").toUpperCase();
  const lat = latHem === "S" ? -latAbs : latAbs;
  const lng = lngHem === "W" ? -lngAbs : lngAbs;
  if (!isValidLatitudeLongitude(lat, lng)) {
    return null;
  }

  return {
    provider: "geohack",
    providerName: MAP_PROVIDER_NAMES.geohack,
    latitude: lat,
    longitude: lng,
    zoom: 14,
    label: decodePlusText(parsed.searchParams.get("pagename")),
    hasMarker: true,
    resolvedUrl: parsed.toString(),
  };
}

function parseDuckDuckGoMapsUrl(parsed: URL): MapLocationData | null {
  const bboxRaw = parsed.searchParams.get("bbox");
  if (!bboxRaw) {
    return null;
  }
  const parts = bboxRaw.split(",").map(Number.parseFloat);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [minLng = 0, minLat = 0, maxLng = 0, maxLat = 0] = parts;
  const lat = (minLat + maxLat) / 2;
  const lng = (minLng + maxLng) / 2;
  if (!isValidLatitudeLongitude(lat, lng)) {
    return null;
  }
  const label = decodePlusText(parsed.searchParams.get("q"));
  return {
    provider: "duckduckgo",
    providerName: MAP_PROVIDER_NAMES.duckduckgo,
    latitude: lat,
    longitude: lng,
    zoom: zoomFromSpanDegrees(
      Math.abs(maxLat - minLat),
      Math.abs(maxLng - minLng)
    ),
    label,
    hasMarker: Boolean(label),
    resolvedUrl: parsed.toString(),
  };
}

const MAP_URL_PARSERS: Record<
  MapProviderId,
  (parsed: URL) => MapLocationData | null
> = {
  google: parseGoogleMapsUrl,
  apple: parseAppleMapsUrl,
  bing: parseBingMapsUrl,
  openstreetmap: parseOpenStreetMapUrl,
  waze: parseWazeUrl,
  here: parseHereUrl,
  yandex: parseYandexMapsUrl,
  osmand: parseOsmAndUrl,
  "organic-maps": parseOrganicMapsUrl,
  geohack: parseGeoHackUrl,
  duckduckgo: parseDuckDuckGoMapsUrl,
};

export function getMapProviderName(provider: MapProviderId): string {
  return MAP_PROVIDER_NAMES[provider];
}

export function parseMapLocationFromUrl(
  rawUrl: string
): MapLocationData | null {
  try {
    const parsed = new URL(rawUrl);
    const provider = detectMapProvider(parsed);
    if (!provider) {
      return null;
    }
    return MAP_URL_PARSERS[provider](parsed);
  } catch {
    return null;
  }
}

export function extractMapLocationFromHtml(
  html: string,
  resolvedUrl: string
): MapLocationData | null {
  let provider: MapProviderId | null = null;
  try {
    provider = detectMapProvider(new URL(resolvedUrl));
  } catch {
    return null;
  }
  if (!provider) {
    return null;
  }

  const canonicalMatch = CANONICAL_LINK_REGEX.exec(html);
  if (canonicalMatch?.[1]) {
    const fromCanonical = parseMapLocationFromUrl(canonicalMatch[1]);
    if (fromCanonical) {
      return {
        ...fromCanonical,
        resolvedUrl,
      };
    }
  }

  const latMatch = META_PLACE_LAT_REGEX.exec(html);
  const lngMatch = META_PLACE_LNG_REGEX.exec(html);
  if (latMatch?.[1] && lngMatch?.[1]) {
    const lat = Number.parseFloat(latMatch[1]);
    const lng = Number.parseFloat(lngMatch[1]);
    if (isValidLatitudeLongitude(lat, lng)) {
      const ogTitleMatch = META_OG_TITLE_REGEX.exec(html);
      return {
        provider,
        providerName: getMapProviderName(provider),
        latitude: lat,
        longitude: lng,
        zoom: 15,
        label: ogTitleMatch?.[1]?.trim() || null,
        hasMarker: true,
        resolvedUrl,
      };
    }
  }

  const geoMatch = META_GEO_POSITION_REGEX.exec(html);
  if (geoMatch?.[1] && geoMatch[2]) {
    const lat = Number.parseFloat(geoMatch[1]);
    const lng = Number.parseFloat(geoMatch[2]);
    if (isValidLatitudeLongitude(lat, lng)) {
      const ogTitleMatch = META_OG_TITLE_REGEX.exec(html);
      return {
        provider,
        providerName: getMapProviderName(provider),
        latitude: lat,
        longitude: lng,
        zoom: 14,
        label: ogTitleMatch?.[1]?.trim() || null,
        hasMarker: true,
        resolvedUrl,
      };
    }
  }

  return null;
}
