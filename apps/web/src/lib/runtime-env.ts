import { ENV } from "@/env";

const TRAILING_SLASH_REGEX = /\/$/;

declare global {
  interface Window {
    __KIROKU_ENV__?: {
      VITE_SERVER_URL?: string;
    };
  }
}

/**
 * Returns the API base URL, preferring the runtime container env over the build-time value.
 */
export function getServerUrl(): string {
  const runtimeUrl =
    typeof window === "undefined"
      ? undefined
      : window.__KIROKU_ENV__?.VITE_SERVER_URL?.trim();
  return (runtimeUrl || ENV.VITE_SERVER_URL).replace(TRAILING_SLASH_REGEX, "");
}
