import type { AppRouterClient } from "@kiroku/api/routers/index";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const LOCAL_HOST_REGEX =
  /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|\[::1\]|[a-zA-Z0-9-]+\.local)(:\d+)?(\/|$)/i;
const TRAILING_SLASHES_REGEX = /\/+$/;
const SERVER_CHECK_TIMEOUT_MS = 8000;

export type NormalizedUrlResult =
  | { ok: true; url: string; hostname: string }
  | { ok: false; error: string };

export function normalizeServerUrl(rawInput: string): NormalizedUrlResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: "Server URL is required" };
  }

  let candidate = trimmed;
  if (!SCHEME_REGEX.test(candidate)) {
    const protocol = LOCAL_HOST_REGEX.test(candidate) ? "http://" : "https://";
    candidate = `${protocol}${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: "Enter a valid server URL" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "Server URL must use http:// or https://",
    };
  }

  if (parsed.protocol === "http:" && !LOCAL_HOST_REGEX.test(parsed.host)) {
    return {
      ok: false,
      error: "Remote Kiroku servers must use HTTPS",
    };
  }

  if (!parsed.hostname) {
    return { ok: false, error: "Enter a valid server hostname or IP" };
  }

  const cleanPath = parsed.pathname.replace(TRAILING_SLASHES_REGEX, "");
  const normalized = `${parsed.origin}${cleanPath}`;

  return {
    ok: true,
    url: normalized,
    hostname: parsed.hostname,
  };
}

export function deriveServerName(
  customName: string | undefined,
  normalizedUrl: string
): string {
  const trimmedName = customName?.trim();
  if (trimmedName) {
    return trimmedName;
  }

  try {
    const parsed = new URL(normalizedUrl);
    return parsed.host || normalizedUrl;
  } catch {
    return normalizedUrl;
  }
}

export type ServerValidationResult =
  | { ok: true; url: string; hostname: string }
  | { ok: false; error: string };

export async function validateServerConnection(
  rawUrl: string
): Promise<ServerValidationResult> {
  const normalized = normalizeServerUrl(rawUrl);
  if (!normalized.ok) {
    return normalized;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, SERVER_CHECK_TIMEOUT_MS);

  try {
    const { fetch } = await import("expo/fetch");
    const link = new RPCLink({
      url: `${normalized.url}/rpc`,
      fetch(request, init) {
        return fetch(request.url, {
          body: request.body ? request.body : undefined,
          headers: request.headers,
          method: request.method,
          signal: controller.signal,
          ...init,
          credentials: "omit",
        });
      },
    });

    const client: AppRouterClient = createORPCClient(link);
    const result = await client.healthCheck();

    if (result !== "OK") {
      return {
        ok: false,
        error:
          "Server responded, but does not appear to be a valid Kiroku instance.",
      };
    }

    return {
      ok: true,
      url: normalized.url,
      hostname: normalized.hostname,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        ok: false,
        error: "Connection timed out. Check the server URL and your network.",
      };
    }

    const message = error instanceof Error ? error.message : "";
    if (
      message.includes("Failed to fetch") ||
      message.includes("Network request failed") ||
      message.includes("ECONNREFUSED")
    ) {
      return {
        ok: false,
        error:
          "Could not reach server. Verify the URL and that the server is running.",
      };
    }

    return {
      ok: false,
      error:
        "Could not verify Kiroku server at this URL. Check the address and try again.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
