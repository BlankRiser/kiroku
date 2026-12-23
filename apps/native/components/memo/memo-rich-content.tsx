import { Ionicons } from "@expo/vector-icons";
import type {
  LinkPreviewItem,
  LinkPreviewStyle,
  MemoDisplayLength,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
import {
  formatCommercePriceSummary,
  isBlockedPageTitle,
} from "@kiroku/shared/utils/commerce";
import { parseMapLocationFromUrl } from "@kiroku/shared/utils/maps";
import {
  appendDownloadParam,
  classifyMemoUrl,
  extractTweetId,
  extractUrlsFromMarkdown,
  extractYouTubeInfo,
  getDomainFromUrl,
  getMediaFilenameFromUrl,
  resolveUploadUrlForServer,
} from "@kiroku/shared/utils/urls";
import { useQuery } from "@tanstack/react-query";
import { openBrowserAsync } from "expo-web-browser";
import { useThemeColor } from "heroui-native";
import { useCallback, useMemo, useState } from "react";
import {
  Image,
  type LayoutChangeEvent,
  Linking,
  Pressable,
  Text,
  View,
} from "react-native";

import { MemoMarkdown } from "@/components/memo/memo-markdown";
import {
  NativeGameCard,
  NativeHardcoverCard,
  NativeImdbCard,
  NativeMusicCard,
  NativeVideoEmbedCard,
} from "@/components/memo/rich-link-cards";
import {
  buildInlineMemoSegments,
  normalizePreviewUrlKey,
  stripBarePreviewUrls,
} from "@/lib/memo-inline-segments";
import { useServer } from "@/stores/server-store";

const MAX_CROPPED_HEIGHT = 280;

async function openExternalUrl(url: string) {
  try {
    await openBrowserAsync(url);
  } catch {
    try {
      await Linking.openURL(url);
    } catch {
      // Ignore open URL failures
    }
  }
}

function MediaItem({ url }: { url: string }) {
  const { activeServer } = useServer();
  const resolvedUrl = resolveUploadUrlForServer(url, activeServer?.url);
  const handlePress = useCallback(() => {
    openExternalUrl(resolvedUrl);
  }, [resolvedUrl]);

  return (
    <Pressable
      className="overflow-hidden rounded-xl border border-border bg-default active:opacity-85"
      onPress={handlePress}
    >
      <Image
        className="h-48 w-full"
        resizeMode="cover"
        source={{ uri: resolvedUrl }}
      />
    </Pressable>
  );
}

function MediaGallery({ urls }: { urls: readonly string[] }) {
  if (urls.length === 0) {
    return null;
  }

  return (
    <View className="mt-2.5 gap-2">
      {urls.map((url) => (
        <MediaItem key={url} url={url} />
      ))}
    </View>
  );
}

function VideoAttachmentCard({ url }: { url: string }) {
  const { activeServer } = useServer();
  const resolvedUrl = resolveUploadUrlForServer(url, activeServer?.url);
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const filename = getMediaFilenameFromUrl(resolvedUrl) || "Video attachment";

  const handlePress = useCallback(() => {
    openExternalUrl(resolvedUrl);
  }, [resolvedUrl]);

  return (
    <Pressable
      className="mt-2.5 flex-row items-center gap-3 rounded-xl border border-border bg-default/60 p-3 active:opacity-75"
      onPress={handlePress}
    >
      <View className="h-10 w-10 items-center justify-center rounded-lg bg-surface">
        <Ionicons color={foregroundColor} name="videocam-outline" size={20} />
      </View>
      <View className="flex-1">
        <Text className="font-medium text-foreground text-sm" numberOfLines={1}>
          {filename}
        </Text>
        <Text className="text-muted text-xs">Tap to open video</Text>
      </View>
      <Ionicons color={mutedColor} name="open-outline" size={16} />
    </Pressable>
  );
}

function YouTubeCard({
  url,
  preview,
}: {
  url: string;
  preview?: LinkPreviewItem;
}) {
  const handlePress = useCallback(() => {
    openExternalUrl(url);
  }, [url]);

  const info = extractYouTubeInfo(url);
  if (!info) {
    return null;
  }
  const thumbnailUrl =
    preview?.image ?? `https://i.ytimg.com/vi/${info.videoId}/hqdefault.jpg`;
  const title = preview?.title || "YouTube Video";

  return (
    <Pressable
      className="mt-2.5 overflow-hidden rounded-xl border border-border bg-default/50 active:opacity-80"
      onPress={handlePress}
    >
      <View className="relative h-44 w-full bg-black">
        <Image
          className="h-full w-full"
          resizeMode="cover"
          source={{ uri: thumbnailUrl }}
        />
        <View className="absolute inset-0 items-center justify-center bg-black/25">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-black/75">
            <Ionicons color="#fff" name="play" size={22} />
          </View>
        </View>
      </View>
      <View className="p-3">
        <Text className="font-medium text-foreground text-sm" numberOfLines={2}>
          {title}
        </Text>
        <Text className="mt-0.5 text-muted text-xs">youtube.com</Text>
      </View>
    </Pressable>
  );
}

interface TweetApiResponse {
  data?: {
    text?: string;
    user?: {
      name?: string;
      screen_name?: string;
    };
  } | null;
}

function TweetCard({ url }: { url: string }) {
  const { activeServer } = useServer();
  const mutedColor = useThemeColor("muted");
  const tweetId = extractTweetId(url);
  const serverUrl = activeServer?.url ?? "";

  const handlePress = useCallback(() => {
    openExternalUrl(url);
  }, [url]);

  const tweetQuery = useQuery({
    queryKey: ["tweet", serverUrl, tweetId],
    enabled: Boolean(serverUrl && tweetId),
    staleTime: 1000 * 60 * 10,
    queryFn: async () => {
      const { fetch } = await import("expo/fetch");
      const res = await fetch(`${serverUrl}/api/tweet/${tweetId}`);
      if (!res.ok) {
        return null;
      }
      return (await res.json()) as TweetApiResponse;
    },
  });

  const tweet = tweetQuery.data?.data;

  return (
    <Pressable
      className="mt-2.5 rounded-xl border border-border bg-default/50 p-3.5 active:opacity-80"
      onPress={handlePress}
    >
      <View className="mb-1.5 flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <Ionicons color={mutedColor} name="logo-twitter" size={14} />
          <Text className="font-medium text-foreground text-xs">
            {tweet?.user?.name ?? "Post on X"}
          </Text>
          {tweet?.user?.screen_name ? (
            <Text className="text-muted text-xs">
              @{tweet.user.screen_name}
            </Text>
          ) : null}
        </View>
        <Ionicons color={mutedColor} name="open-outline" size={14} />
      </View>
      {tweet?.text ? (
        <Text className="text-foreground text-sm leading-5" numberOfLines={4}>
          {tweet.text}
        </Text>
      ) : (
        <Text className="text-muted text-xs" numberOfLines={1}>
          {url}
        </Text>
      )}
    </Pressable>
  );
}

function MapCard({ url, preview }: { url: string; preview?: LinkPreviewItem }) {
  const accentColor = useThemeColor("accent");
  const mutedColor = useThemeColor("muted");
  const parsed = parseMapLocationFromUrl(url);
  const location = preview?.location ?? parsed;

  const handlePress = useCallback(() => {
    openExternalUrl(url);
  }, [url]);

  const title =
    location?.label || preview?.title || location?.address || "Shared Location";
  const coords = location
    ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
    : getDomainFromUrl(url);

  return (
    <Pressable
      className="mt-2.5 flex-row items-center gap-3 rounded-xl border border-border bg-default/50 p-3 active:opacity-80"
      onPress={handlePress}
    >
      <View className="h-10 w-10 items-center justify-center rounded-lg bg-surface">
        <Ionicons color={accentColor} name="location" size={20} />
      </View>
      <View className="flex-1">
        <Text className="font-medium text-foreground text-sm" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-muted text-xs" numberOfLines={1}>
          {coords}
        </Text>
      </View>
      <Ionicons color={mutedColor} name="navigate-outline" size={16} />
    </Pressable>
  );
}

function resolvePreviewDisplay(url: string, preview?: LinkPreviewItem) {
  const domain = preview?.domain || getDomainFromUrl(url);
  const hasValidTitle =
    preview?.status === "ok" &&
    preview.title &&
    !isBlockedPageTitle(preview.title);
  const title = hasValidTitle && preview.title ? preview.title : domain;
  const description = preview?.status === "ok" ? preview.description : null;
  const image = preview?.status === "ok" ? preview.image : null;
  const priceSummary = preview?.richMeta
    ? formatCommercePriceSummary(preview.richMeta)
    : null;
  const domainMeta = priceSummary ? `${priceSummary} · ${domain}` : domain;

  return { description, domain, domainMeta, image, priceSummary, title };
}

function BannerLinkCard({
  title,
  description,
  domainMeta,
  image,
  onPress,
}: {
  title: string;
  description: string | null;
  domainMeta: string;
  image: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      className="mt-2.5 overflow-hidden rounded-xl border border-border bg-default/40 active:opacity-80"
      onPress={onPress}
    >
      {image ? (
        <Image
          className="h-36 w-full bg-default"
          resizeMode="cover"
          source={{ uri: image }}
        />
      ) : null}
      <View className="p-3">
        <Text className="font-medium text-foreground text-sm" numberOfLines={2}>
          {title}
        </Text>
        {description ? (
          <Text className="mt-1 text-muted text-xs" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
        <Text className="mt-1.5 text-[11px] text-muted">{domainMeta}</Text>
      </View>
    </Pressable>
  );
}

function SideImageLinkCard({
  title,
  description,
  domain,
  priceSummary,
  image,
  onPress,
}: {
  title: string;
  description: string | null;
  domain: string;
  priceSummary: string | null;
  image: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      className="mt-2.5 flex-row overflow-hidden rounded-xl border border-border bg-default/40 active:opacity-80"
      onPress={onPress}
    >
      {image ? (
        <Image
          className="h-24 w-24 bg-default"
          resizeMode="cover"
          source={{ uri: image }}
        />
      ) : null}
      <View className="flex-1 justify-center p-3">
        <Text className="font-medium text-foreground text-sm" numberOfLines={2}>
          {title}
        </Text>
        {priceSummary ? (
          <Text className="mt-0.5 font-semibold text-accent text-xs">
            {priceSummary}
          </Text>
        ) : null}
        {description ? (
          <Text className="mt-0.5 text-muted text-xs" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
        <Text className="mt-1 text-[11px] text-muted">{domain}</Text>
      </View>
    </Pressable>
  );
}

function WebLinkPreviewCard({
  url,
  preview,
  style,
}: {
  url: string;
  preview?: LinkPreviewItem;
  style: LinkPreviewStyle;
}) {
  const accentColor = useThemeColor("accent");
  const mutedColor = useThemeColor("muted");

  const handlePress = useCallback(() => {
    openExternalUrl(url);
  }, [url]);

  const { description, domain, domainMeta, image, priceSummary, title } =
    resolvePreviewDisplay(url, preview);

  if (style === "text-only") {
    return (
      <Pressable
        className="mt-1.5 flex-row items-center gap-1.5 active:opacity-70"
        onPress={handlePress}
      >
        <Ionicons color={accentColor} name="link-outline" size={14} />
        <Text
          className="flex-1 text-xs underline"
          numberOfLines={1}
          style={{ color: accentColor }}
        >
          {title}
        </Text>
      </Pressable>
    );
  }

  if (style === "pill") {
    return (
      <Pressable
        className="mt-2 flex-row items-center gap-1.5 self-start rounded-full border border-border bg-default/70 px-3 py-1.5 active:opacity-75"
        onPress={handlePress}
      >
        <Ionicons color={mutedColor} name="globe-outline" size={13} />
        <Text className="font-medium text-foreground text-xs" numberOfLines={1}>
          {title}
        </Text>
        {priceSummary ? (
          <Text className="font-medium text-accent text-xs">
            · {priceSummary}
          </Text>
        ) : null}
      </Pressable>
    );
  }

  if (style === "minimal") {
    return (
      <Pressable
        className="mt-2 flex-row items-center justify-between gap-2 py-1 active:opacity-70"
        onPress={handlePress}
      >
        <View className="flex-1 flex-row items-center gap-2">
          <Ionicons color={mutedColor} name="globe-outline" size={14} />
          <Text
            className="flex-1 font-medium text-foreground text-sm underline"
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
        <Text className="text-muted text-xs">{priceSummary || domain}</Text>
      </Pressable>
    );
  }

  if (style === "compact") {
    return (
      <Pressable
        className="mt-2 flex-row items-center gap-2.5 rounded-xl border border-border bg-default/50 p-2.5 active:opacity-75"
        onPress={handlePress}
      >
        {image ? (
          <Image
            className="h-8 w-8 rounded-md bg-default"
            resizeMode="cover"
            source={{ uri: image }}
          />
        ) : (
          <View className="h-8 w-8 items-center justify-center rounded-md bg-surface">
            <Ionicons color={mutedColor} name="globe-outline" size={16} />
          </View>
        )}
        <Text
          className="flex-1 font-medium text-foreground text-sm"
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text className="text-muted text-xs">{priceSummary || domain}</Text>
      </Pressable>
    );
  }

  if (style === "banner") {
    return (
      <BannerLinkCard
        description={description}
        domainMeta={domainMeta}
        image={image}
        onPress={handlePress}
        title={title}
      />
    );
  }

  if (style === "thumb-left" || style === "magazine" || style === "commerce") {
    return (
      <SideImageLinkCard
        description={description}
        domain={domain}
        image={image}
        onPress={handlePress}
        priceSummary={priceSummary}
        title={title}
      />
    );
  }

  // Default: "card" (Rich card)
  return (
    <Pressable
      className="mt-2.5 flex-row items-center gap-3 rounded-xl border border-border bg-default/40 p-3 active:opacity-80"
      onPress={handlePress}
    >
      <View className="flex-1">
        <Text className="font-medium text-foreground text-sm" numberOfLines={2}>
          {title}
        </Text>
        {description ? (
          <Text className="mt-1 text-muted text-xs" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
        <Text className="mt-1.5 text-[11px] text-muted">{domainMeta}</Text>
      </View>
      {image ? (
        <Image
          className="h-16 w-16 rounded-lg bg-default"
          resizeMode="cover"
          source={{ uri: image }}
        />
      ) : null}
    </Pressable>
  );
}

function FileAttachmentCard({ url }: { url: string }) {
  const { activeServer } = useServer();
  const resolvedUrl = resolveUploadUrlForServer(url, activeServer?.url);
  const downloadUrl = appendDownloadParam(resolvedUrl);
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const filename = getMediaFilenameFromUrl(resolvedUrl) || "File attachment";

  const handlePress = useCallback(async () => {
    try {
      await Linking.openURL(downloadUrl);
    } catch {
      await openExternalUrl(downloadUrl);
    }
  }, [downloadUrl]);

  return (
    <Pressable
      accessibilityHint="Opens file in preview"
      accessibilityLabel={`Preview ${filename}`}
      accessibilityRole="button"
      className="mt-2.5 min-h-12 flex-row items-center gap-3 rounded-xl border border-border bg-default/60 p-3 active:opacity-75"
      onPress={handlePress}
    >
      <View className="h-10 w-10 items-center justify-center rounded-lg bg-surface">
        <Ionicons
          color={foregroundColor}
          name="document-text-outline"
          size={20}
        />
      </View>
      <View className="flex-1">
        <Text className="font-medium text-foreground text-sm" numberOfLines={1}>
          {filename}
        </Text>
        <Text className="text-muted text-xs">Tap to preview file</Text>
      </View>
      <Ionicons color={mutedColor} name="open-outline" size={16} />
    </Pressable>
  );
}

function PreviewCardByKind({
  url,
  kind,
  preview,
  linkPreviewStyle,
}: {
  url: string;
  kind: ReturnType<typeof classifyMemoUrl>;
  preview?: LinkPreviewItem;
  linkPreviewStyle: LinkPreviewStyle;
}) {
  if (kind === "image") {
    return <MediaGallery urls={[url]} />;
  }
  if (kind === "video") {
    return <VideoAttachmentCard url={url} />;
  }
  if (kind === "file") {
    return <FileAttachmentCard url={url} />;
  }
  if (kind === "youtube") {
    return <YouTubeCard preview={preview} url={url} />;
  }
  if (kind === "vimeo" || kind === "twitch") {
    return <NativeVideoEmbedCard preview={preview} provider={kind} url={url} />;
  }
  if (kind === "tweet") {
    return <TweetCard url={url} />;
  }
  if (kind === "map") {
    return <MapCard preview={preview} url={url} />;
  }
  if (preview?.richMeta?.kind === "music") {
    return <NativeMusicCard preview={preview} />;
  }
  if (preview?.richMeta?.kind === "imdb") {
    return <NativeImdbCard preview={preview} />;
  }
  if (preview?.richMeta?.kind === "book") {
    return <NativeHardcoverCard preview={preview} />;
  }
  if (preview?.richMeta?.kind === "game") {
    return <NativeGameCard preview={preview} />;
  }
  return (
    <WebLinkPreviewCard preview={preview} style={linkPreviewStyle} url={url} />
  );
}

export function MemoRichContent({
  content,
  displayLength = "cropped",
  linkPreviewStyle = "card",
  previewLayout = "inline",
  onToggleCheckbox,
}: {
  content: string;
  displayLength?: MemoDisplayLength;
  linkPreviewStyle?: LinkPreviewStyle;
  previewLayout?: MemoPreviewLayout;
  onToggleCheckbox?: (lineIndex: number) => void;
}) {
  const { orpc } = useServer();
  const [expanded, setExpanded] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);

  const handleContentLayout = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setContentHeight((prev) =>
      Math.abs(prev - nextHeight) > 2 ? nextHeight : prev
    );
  }, []);

  const handleToggleExpand = useCallback(() => {
    setExpanded((prev) => !prev);
  }, []);

  const classifiedUrls = useMemo(() => {
    const urls = extractUrlsFromMarkdown(content);
    return urls.map((url) => ({
      url,
      normalized: normalizePreviewUrlKey(url),
      kind: classifyMemoUrl(url),
    }));
  }, [content]);

  const urlEntryByNormalized = useMemo(() => {
    const map = new Map<
      string,
      { url: string; kind: ReturnType<typeof classifyMemoUrl> }
    >();
    for (const item of classifiedUrls) {
      if (!map.has(item.normalized)) {
        map.set(item.normalized, { url: item.url, kind: item.kind });
      }
    }
    return map;
  }, [classifiedUrls]);

  const visiblePreviewUrls = useMemo(
    () => new Set(classifiedUrls.map((item) => item.normalized)),
    [classifiedUrls]
  );

  const previewableUrls = useMemo(
    () =>
      classifiedUrls
        .filter((item) => item.kind !== "image" && item.kind !== "video")
        .map((item) => item.url),
    [classifiedUrls]
  );

  const previewsQuery = useQuery({
    ...(orpc
      ? orpc.linkPreviews.resolve.queryOptions({
          input: { urls: previewableUrls },
        })
      : {
          queryKey: ["linkPreviews", "disabled"],
          queryFn: async () => [] as LinkPreviewItem[],
        }),
    enabled: Boolean(orpc && previewableUrls.length > 0),
    staleTime: 1000 * 60 * 5,
  });

  const previewsByNormalizedUrl = useMemo(() => {
    const map = new Map<string, LinkPreviewItem>();
    for (const item of previewsQuery.data ?? []) {
      map.set(normalizePreviewUrlKey(item.url), item);
    }
    return map;
  }, [previewsQuery.data]);

  const inlineSegments = useMemo(
    () =>
      previewLayout === "inline"
        ? buildInlineMemoSegments(content, visiblePreviewUrls)
        : [],
    [content, previewLayout, visiblePreviewUrls]
  );

  const bottomMarkdownText = useMemo(
    () =>
      previewLayout === "bottom"
        ? stripBarePreviewUrls(content, visiblePreviewUrls)
        : "",
    [content, previewLayout, visiblePreviewUrls]
  );

  const imageUrls = classifiedUrls
    .filter((item) => item.kind === "image")
    .map((item) => item.url);
  const videoUrls = classifiedUrls
    .filter((item) => item.kind === "video")
    .map((item) => item.url);
  const richItems = classifiedUrls.filter(
    (item) => item.kind !== "image" && item.kind !== "video"
  );

  const isCroppedMode = displayLength === "cropped";
  const isOverflowing = isCroppedMode && contentHeight > MAX_CROPPED_HEIGHT + 8;
  const shouldClip = isOverflowing && !expanded;

  return (
    <View>
      <View
        style={
          shouldClip
            ? { maxHeight: MAX_CROPPED_HEIGHT, overflow: "hidden" }
            : undefined
        }
      >
        <View onLayout={handleContentLayout}>
          {previewLayout === "inline" ? (
            <View className="gap-1.5">
              {inlineSegments.map((segment) => {
                if (segment.type === "markdown") {
                  return (
                    <MemoMarkdown
                      checkboxOffset={segment.checkboxOffset}
                      content={segment.text}
                      key={segment.key}
                      onToggleCheckbox={onToggleCheckbox}
                    />
                  );
                }

                const entry = urlEntryByNormalized.get(segment.normalizedUrl);
                if (!entry) {
                  return null;
                }
                const preview = previewsByNormalizedUrl.get(
                  segment.normalizedUrl
                );
                return (
                  <PreviewCardByKind
                    key={segment.key}
                    kind={entry.kind}
                    linkPreviewStyle={linkPreviewStyle}
                    preview={preview}
                    url={entry.url}
                  />
                );
              })}
            </View>
          ) : (
            <View>
              {bottomMarkdownText ? (
                <MemoMarkdown
                  content={bottomMarkdownText}
                  onToggleCheckbox={onToggleCheckbox}
                />
              ) : null}
              <MediaGallery urls={imageUrls} />
              {videoUrls.map((url) => (
                <VideoAttachmentCard key={url} url={url} />
              ))}
              {richItems.map(({ url, normalized, kind }) => (
                <PreviewCardByKind
                  key={url}
                  kind={kind}
                  linkPreviewStyle={linkPreviewStyle}
                  preview={previewsByNormalizedUrl.get(normalized)}
                  url={url}
                />
              ))}
            </View>
          )}
        </View>
      </View>

      {isOverflowing ? (
        <Pressable
          className="mt-2 self-start active:opacity-70"
          onPress={handleToggleExpand}
        >
          <Text className="font-medium text-accent text-xs">
            {expanded ? "Show less" : "Show more"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
