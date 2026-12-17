import type { MusicPreviewKind, RichLinkMeta } from "./commerce";

const WWW_PREFIX_REGEX = /^www\./;
const SPOTIFY_LISTEN_PREFIX_REGEX = /^Listen to\s+/i;
const SPOTIFY_TITLE_SUFFIX_REGEX = /\s*\|\s*Spotify$/i;
const SPOTIFY_ALBUM_SUFFIX_REGEX = /\s*-\s*Album by\s+(.+)$/i;
const SPOTIFY_PLAYLIST_SUFFIX_REGEX = /\s*-\s*playlist by\s+(.+)$/i;
const DIGITS_ONLY_REGEX = /^\d+$/;
const APPLE_ID_REGEX = /^\d+$/;
const DEEZER_PATH_REGEX =
  /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(track|album)\/(\d+)/i;
const TWO_LETTER_COUNTRY_REGEX = /^[a-z]{2}$/;

const SPOTIFY_HOSTS = new Set([
  "open.spotify.com",
  "play.spotify.com",
  "spotify.link",
  "spotify.app.link",
]);

const APPLE_MUSIC_HOSTS = new Set([
  "music.apple.com",
  "geo.music.apple.com",
  "itunes.apple.com",
]);

const DEEZER_HOSTS = new Set(["deezer.com", "link.deezer.com"]);

const OTHER_MUSIC_HOSTS = new Set([
  "soundcloud.com",
  "m.soundcloud.com",
  "on.soundcloud.com",
  "tidal.com",
  "listen.tidal.com",
  "music.amazon.com",
  "music.amazon.in",
  "music.amazon.co.uk",
]);

const BANDCAMP_HOST_REGEX = /^[a-z0-9-]+\.bandcamp\.com$/i;

export function isSpotifyUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname
      .toLowerCase()
      .replace(WWW_PREFIX_REGEX, "");
    return SPOTIFY_HOSTS.has(host);
  } catch {
    return false;
  }
}

export function isMusicStreamingUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname
      .toLowerCase()
      .replace(WWW_PREFIX_REGEX, "");
    return (
      SPOTIFY_HOSTS.has(host) ||
      APPLE_MUSIC_HOSTS.has(host) ||
      DEEZER_HOSTS.has(host) ||
      OTHER_MUSIC_HOSTS.has(host) ||
      BANDCAMP_HOST_REGEX.test(host)
    );
  } catch {
    return false;
  }
}

export interface AppleMusicTarget {
  albumId?: string;
  country: string;
  trackId?: string;
}

export function parseAppleMusicUrl(rawUrl: string): AppleMusicTarget | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (!APPLE_MUSIC_HOSTS.has(host)) {
      return null;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length < 2) {
      return null;
    }

    const first = segments[0]?.toLowerCase() ?? "";
    const hasCountryPrefix = TWO_LETTER_COUNTRY_REGEX.test(first);
    const country = hasCountryPrefix ? first : "us";
    const pathSegments = hasCountryPrefix ? segments.slice(1) : segments;
    const kind = pathSegments[0]?.toLowerCase();
    const lastId = pathSegments.at(-1) ?? "";
    const queryTrackId = parsed.searchParams.get("i");

    if (kind === "song" && APPLE_ID_REGEX.test(lastId)) {
      return { country, trackId: lastId };
    }

    if (kind === "album") {
      if (queryTrackId && APPLE_ID_REGEX.test(queryTrackId)) {
        return {
          country,
          trackId: queryTrackId,
          albumId: APPLE_ID_REGEX.test(lastId) ? lastId : undefined,
        };
      }
      if (APPLE_ID_REGEX.test(lastId)) {
        return { country, albumId: lastId };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export interface DeezerTarget {
  id: string;
  type: "track" | "album";
}

export function parseDeezerUrl(rawUrl: string): DeezerTarget | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(WWW_PREFIX_REGEX, "");
    if (host !== "deezer.com") {
      return null;
    }
    const match = DEEZER_PATH_REGEX.exec(parsed.pathname);
    if (!(match?.[1] && match[2])) {
      return null;
    }
    const type = match[1].toLowerCase() as "track" | "album";
    return { type, id: match[2] };
  } catch {
    return null;
  }
}

function inferMusicKind(
  finalUrl: string,
  ogType: string | undefined
): MusicPreviewKind | null {
  const normalizedType = ogType?.toLowerCase();
  if (normalizedType === "music.song") {
    return "track";
  }
  if (normalizedType === "music.album") {
    return "album";
  }
  if (normalizedType === "music.playlist") {
    return "playlist";
  }

  try {
    const segments = new URL(finalUrl).pathname.split("/").filter(Boolean);
    for (const segment of segments) {
      const lower = segment.toLowerCase();
      if (
        lower === "track" ||
        lower === "album" ||
        lower === "playlist" ||
        lower === "episode" ||
        lower === "show" ||
        lower === "artist"
      ) {
        return lower;
      }
      if (lower === "song") {
        return "track";
      }
    }
  } catch {
    // Ignore invalid URL
  }
  return null;
}

function parseSpotifyDescription(
  description: string | undefined,
  musicKind: MusicPreviewKind | null
): { album: string | null; artist: string | null } {
  if (!description) {
    return { album: null, artist: null };
  }
  const parts = description
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { album: null, artist: null };
  }

  if (musicKind === "track") {
    return {
      artist: parts[0] ?? null,
      album: parts.length >= 3 ? (parts[1] ?? null) : null,
    };
  }

  if (musicKind === "album" || musicKind === "playlist") {
    return {
      artist: parts[0] ?? null,
      album: null,
    };
  }

  return {
    artist: parts[0] ?? null,
    album: null,
  };
}

export function cleanMusicTitle(
  title: string | null,
  finalUrl: string
): string | null {
  if (!title) {
    return null;
  }
  if (!isSpotifyUrl(finalUrl)) {
    return title;
  }
  return title
    .replace(SPOTIFY_LISTEN_PREFIX_REGEX, "")
    .replace(SPOTIFY_TITLE_SUFFIX_REGEX, "")
    .replace(SPOTIFY_ALBUM_SUFFIX_REGEX, "")
    .replace(SPOTIFY_PLAYLIST_SUFFIX_REGEX, "")
    .trim();
}

export interface ExtractedMusicMeta {
  richMeta: RichLinkMeta;
  title: string | null;
}

export function extractMusicMetaFromMetaTags(
  metaValues: ReadonlyMap<string, string>,
  finalUrl: string,
  resolvedAudioUrl: string | null,
  rawTitle: string | null
): ExtractedMusicMeta | null {
  const ogType = metaValues.get("og:type")?.toLowerCase();
  const isMusicOgType = Boolean(ogType?.startsWith("music."));
  const isMusicSite = isMusicStreamingUrl(finalUrl);

  if (!(resolvedAudioUrl || isMusicOgType || isMusicSite)) {
    return null;
  }

  const musicKind = inferMusicKind(finalUrl, ogType);
  const rawDescription =
    metaValues.get("og:description") ??
    metaValues.get("twitter:description") ??
    metaValues.get("description");
  const parsedSpotify = isSpotifyUrl(finalUrl)
    ? parseSpotifyDescription(rawDescription, musicKind)
    : { album: null, artist: null };

  const musicianDesc = metaValues.get("music:musician_description");
  const twitterArtist = metaValues.get("twitter:audio:artist_name");
  const artist =
    musicianDesc?.trim() ||
    twitterArtist?.trim() ||
    parsedSpotify.artist ||
    null;

  const rawDuration = metaValues.get("music:duration")?.trim();
  const durationSeconds =
    rawDuration && DIGITS_ONLY_REGEX.test(rawDuration)
      ? Number.parseInt(rawDuration, 10)
      : null;

  const releaseDate = metaValues.get("music:release_date")?.trim() || null;

  return {
    title: cleanMusicTitle(rawTitle, finalUrl),
    richMeta: {
      kind: "music",
      audioUrl: resolvedAudioUrl,
      artist,
      album: parsedSpotify.album,
      durationSeconds:
        durationSeconds && durationSeconds > 0 ? durationSeconds : null,
      releaseDate,
      musicKind,
    },
  };
}

export function formatMusicDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0:00";
  }
  const rounded = Math.floor(totalSeconds);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
