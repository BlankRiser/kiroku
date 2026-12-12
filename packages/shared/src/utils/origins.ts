const TRAILING_SLASHES_REGEX = /\/+$/;
const PRIVATE_IPV4_REGEX =
  /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})$/;

/**
 * Parses a comma-separated `CORS_ORIGIN` value into normalized origin strings.
 */
export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(TRAILING_SLASHES_REGEX, ""))
    .filter(Boolean);
}

/**
 * Returns true if the hostname is localhost, mDNS `.local`, or a private/CGNAT IPv4 address.
 */
export function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local")
  ) {
    return true;
  }
  return PRIVATE_IPV4_REGEX.test(lower);
}

/**
 * Checks whether `origin` is explicitly configured or (when `allowLocalHttp` is true)
 * is a local/LAN HTTP origin.
 */
export function isAllowedOrigin(
  origin: string,
  configuredOrigins: readonly string[],
  allowLocalHttp: boolean
): boolean {
  const normalized = origin.trim().replace(TRAILING_SLASHES_REGEX, "");
  if (!normalized) {
    return false;
  }
  if (configuredOrigins.includes(normalized)) {
    return true;
  }
  if (!allowLocalHttp) {
    return false;
  }
  try {
    const parsed = new URL(normalized);
    return (
      parsed.protocol === "http:" && isPrivateOrLocalHostname(parsed.hostname)
    );
  } catch {
    return false;
  }
}
