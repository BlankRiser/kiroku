import { Ionicons } from "@expo/vector-icons";
import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import type { MusicPreviewKind } from "@kiroku/shared/utils/commerce";
import { formatRuntimeMinutes } from "@kiroku/shared/utils/media-titles";
import { formatMusicDuration } from "@kiroku/shared/utils/music";
import { openBrowserAsync } from "expo-web-browser";
import { useThemeColor } from "heroui-native";
import { useCallback } from "react";
import { Image, Pressable, Text, View } from "react-native";

const MAX_VISIBLE_GENRES = 3;

function openExternalUrl(url: string) {
  openBrowserAsync(url).catch(() => undefined);
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return String(count);
}

function NativeGenrePills({ genres }: { genres: string[] }) {
  if (genres.length === 0) {
    return null;
  }
  const visible = genres.slice(0, MAX_VISIBLE_GENRES);
  const hiddenCount = genres.length - visible.length;

  return (
    <View className="mt-1.5 flex-row flex-wrap items-center gap-1">
      {visible.map((genre) => (
        <View
          className="rounded-md border border-border bg-surface px-1.5 py-0.5"
          key={genre}
        >
          <Text className="text-[10px] text-muted">{genre}</Text>
        </View>
      ))}
      {hiddenCount > 0 ? (
        <View className="rounded-md border border-border bg-surface/60 px-1.5 py-0.5">
          <Text className="text-[10px] text-muted">+{hiddenCount}</Text>
        </View>
      ) : null}
    </View>
  );
}

function getMusicProviderDotColor(
  siteName: string | null,
  domain: string
): { color: string; label: string } {
  const lower = (siteName || domain).toLowerCase();
  if (lower.includes("spotify")) {
    return { color: "#10b981", label: "Spotify" };
  }
  if (lower.includes("apple")) {
    return { color: "#f43f5e", label: "Apple Music" };
  }
  if (lower.includes("deezer")) {
    return { color: "#8b5cf6", label: "Deezer" };
  }
  if (lower.includes("soundcloud")) {
    return { color: "#f97316", label: "SoundCloud" };
  }
  if (lower.includes("bandcamp")) {
    return { color: "#06b6d4", label: "Bandcamp" };
  }
  return { color: "#22c55e", label: siteName || domain };
}

function getMusicKindLabel(kind: MusicPreviewKind | null | undefined): string {
  switch (kind) {
    case "track":
      return "Song";
    case "album":
      return "Album";
    case "playlist":
      return "Playlist";
    case "episode":
      return "Episode";
    case "show":
      return "Podcast";
    case "artist":
      return "Artist";
    default:
      return "Audio";
  }
}

export function NativeMusicCard({ preview }: { preview: LinkPreviewItem }) {
  const mutedColor = useThemeColor("muted");
  const { richMeta } = preview;
  const provider = getMusicProviderDotColor(preview.siteName, preview.domain);
  const title = preview.title?.trim() || preview.domain;
  const subtitleParts = [richMeta?.artist, richMeta?.album].filter(
    (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
  );
  const subtitle =
    subtitleParts.length > 0
      ? subtitleParts.join(" · ")
      : (preview.description?.trim() ?? null);
  const releaseYear = richMeta?.releaseDate?.slice(0, 4) ?? null;
  const audioUrl = richMeta?.audioUrl ?? null;

  const handleOpen = useCallback(() => {
    openExternalUrl(preview.url);
  }, [preview.url]);

  const handlePlayPreview = useCallback(() => {
    if (audioUrl) {
      openExternalUrl(audioUrl);
    }
  }, [audioUrl]);

  return (
    <Pressable
      className="mt-2.5 flex-row items-center gap-3 overflow-hidden rounded-xl border border-border bg-default/50 p-2.5 active:opacity-80"
      onPress={handleOpen}
    >
      <View className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-surface">
        {preview.image ? (
          <Image
            className="h-full w-full"
            resizeMode="cover"
            source={{ uri: preview.image }}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Ionicons color={mutedColor} name="disc-outline" size={28} />
          </View>
        )}
        {audioUrl ? (
          <Pressable
            accessibilityLabel={`Play ${title} preview`}
            className="absolute inset-0 items-center justify-center bg-black/30"
            onPress={handlePlayPreview}
          >
            <View className="h-8 w-8 items-center justify-center rounded-full bg-black/75">
              <Ionicons color="#fff" name="play" size={16} />
            </View>
          </Pressable>
        ) : null}
      </View>

      <View className="min-w-0 flex-1">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: provider.color }}
          />
          <Text className="font-medium text-[11px] text-foreground">
            {provider.label}
          </Text>
          <Text className="text-[11px] text-muted">
            · {getMusicKindLabel(richMeta?.musicKind)}
            {releaseYear ? ` · ${releaseYear}` : ""}
            {richMeta?.durationSeconds
              ? ` · ${formatMusicDuration(richMeta.durationSeconds)}`
              : ""}
          </Text>
        </View>
        <Text
          className="mt-0.5 font-semibold text-foreground text-sm"
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text className="mt-0.5 text-muted text-xs" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {audioUrl ? (
          <Text className="mt-1 text-[11px] text-muted">
            Tap play for 30s audio clip
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function NativeImdbCard({ preview }: { preview: LinkPreviewItem }) {
  const mutedColor = useThemeColor("muted");
  const { richMeta } = preview;
  const title = preview.title?.trim() || "IMDb Title";
  const isTv = richMeta?.mediaType === "tv";
  const runtimeLabel = richMeta?.runtimeMinutes
    ? formatRuntimeMinutes(richMeta.runtimeMinutes)
    : null;
  const castLine = richMeta?.cast?.slice(0, 3).join(", ") ?? null;
  const creditsLine = [
    richMeta?.director ? `Dir. ${richMeta.director}` : null,
    castLine,
  ]
    .filter(Boolean)
    .join(" · ");

  const handleOpen = useCallback(() => {
    openExternalUrl(preview.url);
  }, [preview.url]);

  return (
    <Pressable
      className="mt-2.5 flex-row items-start gap-3 overflow-hidden rounded-xl border border-border bg-default/50 p-2.5 active:opacity-80"
      onPress={handleOpen}
    >
      <View className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-surface">
        {preview.image ? (
          <Image
            className="h-full w-full"
            resizeMode="cover"
            source={{ uri: preview.image }}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Ionicons
              color={mutedColor}
              name={isTv ? "tv-outline" : "film-outline"}
              size={26}
            />
          </View>
        )}
      </View>

      <View className="min-w-0 flex-1">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "#f59e0b" }}
          />
          <Text className="font-medium text-[11px] text-foreground">IMDb</Text>
          <Text className="text-[11px] text-muted">
            · {isTv ? "TV Series" : "Movie"}
            {richMeta?.releaseYear ? ` · ${richMeta.releaseYear}` : ""}
            {runtimeLabel ? ` · ${runtimeLabel}` : ""}
          </Text>
          {richMeta?.rating ? (
            <View className="flex-row items-center gap-0.5">
              <Ionicons color="#f59e0b" name="star" size={11} />
              <Text className="font-semibold text-[11px] text-amber-500">
                {richMeta.rating}
              </Text>
            </View>
          ) : null}
        </View>

        <Text
          className="mt-0.5 font-semibold text-foreground text-sm"
          numberOfLines={1}
        >
          {title}
        </Text>
        {creditsLine ? (
          <Text className="mt-0.5 text-muted text-xs" numberOfLines={1}>
            {creditsLine}
          </Text>
        ) : null}
        {preview.description ? (
          <Text className="mt-1 text-muted text-xs leading-4" numberOfLines={2}>
            {preview.description}
          </Text>
        ) : null}
        <NativeGenrePills genres={richMeta?.genres ?? []} />
      </View>
    </Pressable>
  );
}

export function NativeHardcoverCard({ preview }: { preview: LinkPreviewItem }) {
  const mutedColor = useThemeColor("muted");
  const { richMeta } = preview;
  const title = preview.title?.trim() || "Hardcover Book";
  const authorsLine = richMeta?.authors?.join(", ") ?? null;

  const handleOpen = useCallback(() => {
    openExternalUrl(preview.url);
  }, [preview.url]);

  return (
    <Pressable
      className="mt-2.5 flex-row items-start gap-3 overflow-hidden rounded-xl border border-border bg-default/50 p-2.5 active:opacity-80"
      onPress={handleOpen}
    >
      <View className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-surface">
        {preview.image ? (
          <Image
            className="h-full w-full"
            resizeMode="cover"
            source={{ uri: preview.image }}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Ionicons color={mutedColor} name="book-outline" size={26} />
          </View>
        )}
      </View>

      <View className="min-w-0 flex-1">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "#6366f1" }}
          />
          <Text className="font-medium text-[11px] text-foreground">
            Hardcover
          </Text>
          <Text className="text-[11px] text-muted">
            · Book
            {richMeta?.releaseYear ? ` · ${richMeta.releaseYear}` : ""}
            {richMeta?.pages ? ` · ${richMeta.pages}p` : ""}
          </Text>
          {richMeta?.rating ? (
            <View className="flex-row items-center gap-0.5">
              <Ionicons color="#f59e0b" name="star" size={11} />
              <Text className="font-semibold text-[11px] text-amber-500">
                {richMeta.rating}
              </Text>
            </View>
          ) : null}
        </View>

        <Text
          className="mt-0.5 font-semibold text-foreground text-sm"
          numberOfLines={1}
        >
          {title}
        </Text>
        {authorsLine ? (
          <Text className="text-muted text-xs" numberOfLines={1}>
            by {authorsLine}
          </Text>
        ) : null}
        {preview.description ? (
          <Text className="mt-1 text-muted text-xs leading-4" numberOfLines={3}>
            {preview.description}
          </Text>
        ) : null}
        <NativeGenrePills genres={richMeta?.genres ?? []} />
      </View>
    </Pressable>
  );
}

export function NativeGameCard({ preview }: { preview: LinkPreviewItem }) {
  const mutedColor = useThemeColor("muted");
  const { richMeta } = preview;
  const title = preview.title?.trim() || preview.domain;
  const isSteam = richMeta?.source === "steam";
  const providerLabel = isSteam ? "Steam" : "Epic Games";
  const studioLine = [richMeta?.developer, richMeta?.publisher]
    .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
    .join(" · ");

  const handleOpen = useCallback(() => {
    openExternalUrl(preview.url);
  }, [preview.url]);

  return (
    <Pressable
      className="mt-2.5 overflow-hidden rounded-xl border border-border bg-default/50 active:opacity-80"
      onPress={handleOpen}
    >
      <View className="h-44 w-full bg-surface">
        {preview.image ? (
          <Image
            className="h-full w-full"
            resizeMode="cover"
            source={{ uri: preview.image }}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Ionicons
              color={mutedColor}
              name="game-controller-outline"
              size={34}
            />
          </View>
        )}
      </View>

      <View className="p-3">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: isSteam ? "#0ea5e9" : "#94a3b8" }}
          />
          <Text className="font-medium text-[11px] text-foreground">
            {providerLabel}
          </Text>
          <Text className="text-[11px] text-muted">
            {richMeta?.releaseYear ? `· ${richMeta.releaseYear}` : ""}
          </Text>
          {richMeta?.discountPercent ? (
            <View className="rounded bg-emerald-500/20 px-1.5 py-0.5">
              <Text className="font-semibold text-[10px] text-emerald-500">
                -{richMeta.discountPercent}%
              </Text>
            </View>
          ) : null}
          {richMeta?.priceFormatted ? (
            <Text className="font-medium text-[11px] text-foreground">
              {richMeta.priceFormatted}
            </Text>
          ) : null}
        </View>

        <Text
          className="mt-0.5 font-semibold text-foreground text-sm"
          numberOfLines={1}
        >
          {title}
        </Text>
        {studioLine ? (
          <Text className="text-muted text-xs" numberOfLines={1}>
            {studioLine}
          </Text>
        ) : null}

        <View className="mt-1.5 flex-row flex-wrap items-center gap-2.5">
          {richMeta?.playerCount ? (
            <Text className="font-medium text-[11px] text-emerald-500">
              {formatCompactCount(richMeta.playerCount)} playing
            </Text>
          ) : null}
          {richMeta?.reviewCount ? (
            <Text className="text-[11px] text-muted">
              {formatCompactCount(richMeta.reviewCount)} reviews
            </Text>
          ) : null}
          {richMeta?.metacriticScore ? (
            <Text className="font-semibold text-[11px] text-emerald-500">
              MC {richMeta.metacriticScore}
            </Text>
          ) : null}
          {richMeta?.platforms?.length ? (
            <Text className="text-[11px] text-muted">
              {richMeta.platforms.join(" · ")}
            </Text>
          ) : null}
        </View>

        {preview.description ? (
          <Text className="mt-1 text-muted text-xs leading-4" numberOfLines={2}>
            {preview.description}
          </Text>
        ) : null}

        <NativeGenrePills genres={richMeta?.genres ?? []} />
      </View>
    </Pressable>
  );
}

export function NativeVideoEmbedCard({
  preview,
  provider,
  url,
}: {
  preview?: LinkPreviewItem;
  provider: "vimeo" | "twitch";
  url: string;
}) {
  const mutedColor = useThemeColor("muted");
  const isTwitch = provider === "twitch";
  const label = preview?.siteName || (isTwitch ? "Twitch" : "Vimeo");
  const title = preview?.title?.trim() || label;

  const handleOpen = useCallback(() => {
    openExternalUrl(url);
  }, [url]);

  return (
    <Pressable
      className="mt-2.5 overflow-hidden rounded-xl border border-border bg-default/50 active:opacity-80"
      onPress={handleOpen}
    >
      <View className="relative h-44 w-full bg-black">
        {preview?.image ? (
          <Image
            className="h-full w-full"
            resizeMode="cover"
            source={{ uri: preview.image }}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Ionicons
              color={mutedColor}
              name={isTwitch ? "tv-outline" : "videocam-outline"}
              size={34}
            />
          </View>
        )}
        <View className="absolute inset-0 items-center justify-center bg-black/25">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-black/75">
            <Ionicons color="#fff" name="play" size={22} />
          </View>
        </View>
      </View>

      <View className="p-3">
        <View className="flex-row items-center gap-1.5">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: isTwitch ? "#a855f7" : "#0ea5e9" }}
          />
          <Text className="text-muted text-xs">{label}</Text>
        </View>
        <Text
          className="mt-0.5 font-medium text-foreground text-sm"
          numberOfLines={2}
        >
          {title}
        </Text>
      </View>
    </Pressable>
  );
}
