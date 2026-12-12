import { ENV } from "@/env";

const TRAILING_SLASH_REGEX = /\/$/;
const LOCALHOST_HOSTNAMES = new Set(["localhost", "127.0.0.1"]);

declare global {
  interface Window {
    __KIROKU_ENV__?: {
      VITE_SERVER_URL?: string;
    };
  }
}

/**
 * Returns the API base URL, preferring the runtime container env over the build-time value.
 * When accessed from a non-localhost origin (e.g. a phone on LAN) while configured for
 * localhost, rewrites the hostname to match `window.location.hostname`.
 */
export function getServerUrl(): string {
  const runtimeUrl =
    typeof window === "undefined"
      ? undefined
      : window.__KIROKU_ENV__?.VITE_SERVER_URL?.trim();
  const rawUrl = (runtimeUrl || ENV.VITE_SERVER_URL).replace(
    TRAILING_SLASH_REGEX,
    ""
  );

  if (typeof window === "undefined") {
    return rawUrl;
  }

  const currentHost = window.location.hostname;
  if (!currentHost || LOCALHOST_HOSTNAMES.has(currentHost)) {
    return rawUrl;
  }

  try {
    const parsed = new URL(rawUrl);
    if (LOCALHOST_HOSTNAMES.has(parsed.hostname)) {
      parsed.hostname = currentHost;
      return parsed.toString().replace(TRAILING_SLASH_REGEX, "");
    }
  } catch {
    // Return rawUrl if it is not a valid absolute URL.
  }

  return rawUrl;
}
