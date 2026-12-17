export const INTEGRATION_PROVIDER_IDS = ["hardcover", "tmdb"] as const;

export type IntegrationProviderId = (typeof INTEGRATION_PROVIDER_IDS)[number];

export interface IntegrationProviderDefinition {
  description: string;
  docsUrl: string;
  id: IntegrationProviderId;
  keyLabel: string;
  name: string;
  placeholder: string;
}

export const INTEGRATION_PROVIDERS: readonly IntegrationProviderDefinition[] = [
  {
    id: "hardcover",
    name: "Hardcover",
    description:
      "Enrich hardcover.app book links with author, page count, community rating, genres, and publication year.",
    docsUrl: "https://docs.hardcover.app/api/getting-started/",
    keyLabel: "Bearer API Token",
    placeholder: "Paste your Hardcover API token",
  },
  {
    id: "tmdb",
    name: "TMDB",
    description:
      "Enrich IMDb movie and TV links with high-res posters, runtime, genres, cast, director, and ratings.",
    docsUrl: "https://developer.themoviedb.org/docs/getting-started",
    keyLabel: "API Key or Read Access Token",
    placeholder: "Paste your TMDB API key or v4 token",
  },
] as const;

const BEARER_PREFIX_REGEX = /^bearer\s+/i;

export function normalizeIntegrationApiKey(rawKey: string): string {
  return rawKey.trim().replace(BEARER_PREFIX_REGEX, "").trim();
}

export function maskIntegrationApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 4) {
    return "••••";
  }
  return `••••${trimmed.slice(-4)}`;
}
