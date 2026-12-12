import type {
  LinkPreviewItem,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
import {
  formatCommercePriceSummary,
  formatEventDateLabel,
  isBlockedPageTitle,
  type RichLinkAvailability,
  type RichLinkMeta,
} from "@kiroku/shared/utils/commerce";
import {
  isShortMapUrl,
  parseMapLocationFromUrl,
} from "@kiroku/shared/utils/maps";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import {
  classifyMemoUrl,
  decodeHtmlEntities,
  extractTweetId,
  extractUrlsFromMarkdown,
  extractYouTubeInfo,
  getDomainFromUrl,
  type MemoUrlKind,
} from "@kiroku/shared/utils/urls";
import { Button } from "@kiroku/ui/components/button";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { cn } from "@kiroku/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Calendar,
  Check,
  Copy,
  Globe,
  MapPin,
  Star,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  MapPreviewCard,
  type MapPreviewEntry,
  MapPreviewSkeleton,
} from "@/components/memo/link-preview/map-preview-card";
import {
  type MediaGalleryItem,
  MediaPreviewGallery,
} from "@/components/memo/link-preview/media-preview-card";
import {
  PinterestPreviewCard,
  PinterestPreviewSkeleton,
} from "@/components/memo/link-preview/pinterest-preview-card";
import { TweetPreviewCard } from "@/components/memo/link-preview/tweet-preview-card";
import { YouTubePreviewCard } from "@/components/memo/link-preview/youtube-preview-card";
import { MemoMarkdown } from "@/components/memo/markdown/memo-markdown";
import { buildInlineMemoSegments } from "@/lib/memo-inline-segments";
import { normalizePreviewUrlKey } from "@/lib/preview-url-key";
import { orpc } from "@/utils/orpc";

const IMAGE_MIME_REGEX = /^image\/[a-z0-9.+-]+$/i;
const VIDEO_MIME_REGEX = /^video\/[a-z0-9.+-]+$/i;

function useVerifiedImageSrc(src: string | null): boolean {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!src) {
      setLoaded(false);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoaded(true);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoaded(false);
      }
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  return loaded;
}

interface ClassifiedMemoUrl {
  kind: MemoUrlKind;
  normalized: string;
  url: string;
}

function getPreviewMimeMediaKind(
  preview: LinkPreviewItem | undefined
): "image" | "video" | null {
  if (preview?.status !== "ok") {
    return null;
  }
  const mime = preview.description?.trim() ?? "";
  if (IMAGE_MIME_REGEX.test(mime) && preview.image) {
    return "image";
  }
  if (VIDEO_MIME_REGEX.test(mime)) {
    return "video";
  }
  return null;
}

function hasTextMetadata(preview: LinkPreviewItem | undefined): boolean {
  return Boolean(
    preview?.status === "ok" &&
      !isBlockedPageTitle(preview.title) &&
      (preview.title || preview.description || preview.richMeta)
  );
}

function hasPinterestMetadata(preview: LinkPreviewItem | undefined): boolean {
  return Boolean(
    preview?.status === "ok" &&
      (preview.image || preview.title || preview.description)
  );
}

function resolveMapEntryForUrl(
  entry: ClassifiedMemoUrl,
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>
): MapPreviewEntry | null {
  if (entry.kind !== "map") {
    return null;
  }
  const serverLocation = previewsByUrl.get(entry.normalized)?.location;
  if (serverLocation) {
    return {
      ...serverLocation,
      originalUrl: entry.url,
    };
  }
  if (!isShortMapUrl(entry.url)) {
    const direct = parseMapLocationFromUrl(entry.url);
    if (direct) {
      return {
        ...direct,
        originalUrl: entry.url,
      };
    }
  }
  return null;
}

function needsServerResolution(entry: ClassifiedMemoUrl): boolean {
  if (
    entry.kind === "link" ||
    entry.kind === "youtube" ||
    entry.kind === "pinterest"
  ) {
    return true;
  }
  if (entry.kind === "map") {
    return (
      isShortMapUrl(entry.url) || parseMapLocationFromUrl(entry.url) === null
    );
  }
  return false;
}

function isPreviewEntryActive(
  entry: ClassifiedMemoUrl,
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>,
  failedMediaUrls: ReadonlySet<string>,
  unavailableTweetUrls: ReadonlySet<string>
): boolean {
  if (entry.kind === "image" || entry.kind === "video") {
    return !failedMediaUrls.has(entry.url);
  }
  if (entry.kind === "youtube") {
    return true;
  }
  if (entry.kind === "pinterest") {
    return hasPinterestMetadata(previewsByUrl.get(entry.normalized));
  }
  if (entry.kind === "map") {
    if (resolveMapEntryForUrl(entry, previewsByUrl)) {
      return true;
    }
    return hasTextMetadata(previewsByUrl.get(entry.normalized));
  }
  if (entry.kind === "tweet") {
    if (!unavailableTweetUrls.has(entry.url)) {
      return true;
    }
    return hasTextMetadata(previewsByUrl.get(entry.normalized));
  }
  const preview = previewsByUrl.get(entry.normalized);
  const mimeMedia = getPreviewMimeMediaKind(preview);
  if (mimeMedia && !failedMediaUrls.has(entry.url)) {
    return true;
  }
  return hasTextMetadata(preview);
}

export function useResolvedLinkPreviews(content: string) {
  const urls = useMemo(() => extractUrlsFromMarkdown(content), [content]);
  const [failedMediaUrls, setFailedMediaUrls] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [unavailableTweetUrls, setUnavailableTweetUrls] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const classifiedUrls = useMemo<ClassifiedMemoUrl[]>(
    () =>
      urls.map((url) => ({
        url,
        normalized: normalizePreviewUrlKey(url),
        kind: classifyMemoUrl(url),
      })),
    [urls]
  );

  const metadataUrls = useMemo(
    () =>
      classifiedUrls
        .filter(
          (entry) =>
            needsServerResolution(entry) ||
            (entry.kind === "tweet" && unavailableTweetUrls.has(entry.url))
        )
        .map((entry) => entry.url),
    [classifiedUrls, unavailableTweetUrls]
  );

  const previewQuery = useQuery({
    ...orpc.linkPreviews.resolve.queryOptions({
      input: { urls: metadataUrls },
    }),
    enabled: metadataUrls.length > 0,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const previewsByUrl = useMemo(() => {
    const map = new Map<string, LinkPreviewItem>();
    for (const item of previewQuery.data ?? []) {
      map.set(normalizePreviewUrlKey(item.url), {
        ...item,
        title: item.title ? decodeHtmlEntities(item.title) : null,
        description: item.description
          ? decodeHtmlEntities(item.description)
          : null,
        siteName: item.siteName ? decodeHtmlEntities(item.siteName) : null,
      });
    }
    return map;
  }, [previewQuery.data]);

  const markMediaFailed = useCallback((url: string) => {
    setFailedMediaUrls((prev) => {
      if (prev.has(url)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const markTweetUnavailable = useCallback((url: string) => {
    setUnavailableTweetUrls((prev) => {
      if (prev.has(url)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const resolvedUrlSet = useMemo(() => {
    const set = new Set<string>();
    for (const entry of classifiedUrls) {
      if (
        isPreviewEntryActive(
          entry,
          previewsByUrl,
          failedMediaUrls,
          unavailableTweetUrls
        )
      ) {
        set.add(entry.normalized);
      }
    }
    return set;
  }, [classifiedUrls, failedMediaUrls, previewsByUrl, unavailableTweetUrls]);

  const hasLoadingGenericLinks = useMemo(
    () =>
      previewQuery.fetchStatus === "fetching" &&
      !previewQuery.data &&
      classifiedUrls.some(
        (entry) =>
          entry.kind === "link" ||
          entry.kind === "pinterest" ||
          (entry.kind === "map" && !resolveMapEntryForUrl(entry, previewsByUrl))
      ),
    [classifiedUrls, previewQuery.data, previewQuery.fetchStatus, previewsByUrl]
  );

  return {
    classifiedUrls,
    failedMediaUrls,
    hasLoadingGenericLinks,
    markMediaFailed,
    markTweetUnavailable,
    previewsByUrl,
    resolvedUrlSet,
    unavailableTweetUrls,
  };
}

function stopPropagation(event: React.MouseEvent) {
  event.stopPropagation();
}

const TRAILING_DECIMAL_ZERO_REGEX = /\.0$/;

const AVAILABILITY_BADGES: Record<
  RichLinkAvailability,
  { className: string; label: string }
> = {
  in_stock: {
    label: "In stock",
    className:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  out_of_stock: {
    label: "Out of stock",
    className:
      "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  preorder: {
    label: "Pre-order",
    className:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
};

function formatCompactReviewCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(TRAILING_DECIMAL_ZERO_REGEX, "")}k`;
  }
  return String(count);
}

function RichMetaSummaryRow({ meta }: { meta: RichLinkMeta }) {
  const priceText = formatCommercePriceSummary(meta);
  const eventDateLabel = formatEventDateLabel(meta.eventDate);
  const availabilityBadge = meta.availability
    ? AVAILABILITY_BADGES[meta.availability]
    : null;
  const hasRating = meta.rating !== null && meta.rating !== undefined;
  const hasDetails = Boolean(
    priceText || hasRating || availabilityBadge || eventDateLabel || meta.venue
  );

  if (!hasDetails) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11.5px]">
      {priceText ? (
        <span className="font-semibold text-[13px] text-foreground tabular-nums tracking-tight">
          {priceText}
        </span>
      ) : null}

      {hasRating ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 font-medium text-foreground/90 tabular-nums">
          <Star className="size-3 fill-amber-400 text-amber-500" />
          <span>
            {meta.rating?.toFixed(1).replace(TRAILING_DECIMAL_ZERO_REGEX, "")}
          </span>
          {meta.reviewCount !== null &&
          meta.reviewCount !== undefined &&
          meta.reviewCount > 0 ? (
            <span className="text-muted-foreground">
              ({formatCompactReviewCount(meta.reviewCount)})
            </span>
          ) : null}
        </span>
      ) : null}

      {availabilityBadge ? (
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-1.5 py-0.5 font-medium text-[10.5px]",
            availabilityBadge.className
          )}
        >
          {availabilityBadge.label}
        </span>
      ) : null}

      {eventDateLabel ? (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <Calendar className="size-3 shrink-0" />
          <span>{eventDateLabel}</span>
        </span>
      ) : null}

      {meta.venue ? (
        <span className="inline-flex max-w-48 items-center gap-1 text-muted-foreground">
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">{meta.venue}</span>
        </span>
      ) : null}
    </div>
  );
}

function getPublisherLabel(
  preview: LinkPreviewItem,
  richMeta: RichLinkMeta | null
): string {
  const publisher =
    preview.siteName || preview.domain || getDomainFromUrl(preview.url);
  const brand = richMeta?.brand?.trim();
  if (brand && brand.toLowerCase() !== publisher.toLowerCase()) {
    return `${brand} · ${publisher}`;
  }
  return publisher;
}

function hasVisibleRichSummary(richMeta: RichLinkMeta | null): boolean {
  if (!richMeta) {
    return false;
  }
  return Boolean(
    (richMeta.price !== null && richMeta.price !== undefined) ||
      (richMeta.rating !== null && richMeta.rating !== undefined) ||
      richMeta.availability ||
      richMeta.eventDate ||
      richMeta.venue
  );
}

function LinkPreviewCard({ preview }: { preview: LinkPreviewItem }) {
  const faviconReady = useVerifiedImageSrc(preview.favicon);
  const imageReady = useVerifiedImageSrc(preview.image);
  const [isCopied, setIsCopied] = useState(false);

  const richMeta = preview.richMeta ?? null;
  const publisherLabel = getPublisherLabel(preview, richMeta);
  const isProductOrEvent =
    richMeta?.kind === "product" || richMeta?.kind === "event";
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  const handleCopyUrl = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await copyTextToClipboard(preview.url);
        setIsCopied(true);
        toast.success("Link copied");
        setTimeout(() => setIsCopied(false), 1600);
      } catch {
        toast.error("Failed to copy link");
      }
    },
    [preview.url]
  );

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/80 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex items-stretch justify-between gap-3.5 p-3 text-left"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
          <div className="flex items-center gap-1.5 pr-7 text-[11px] text-muted-foreground">
            {preview.favicon && faviconReady ? (
              <img
                alt=""
                className="size-3.5 shrink-0 rounded-xs object-contain"
                height={14}
                loading="lazy"
                src={preview.favicon}
                width={14}
              />
            ) : (
              <Globe className="size-3.5 shrink-0 text-muted-foreground/80" />
            )}
            <span className="truncate font-medium">{publisherLabel}</span>
            <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity duration-150 group-hover/preview:opacity-80" />
          </div>

          {preview.title ? (
            <p className="line-clamp-2 font-medium text-[13.5px] text-foreground leading-snug">
              {preview.title}
            </p>
          ) : null}

          {richMeta ? <RichMetaSummaryRow meta={richMeta} /> : null}

          {preview.description ? (
            <p
              className={cn(
                "text-muted-foreground text-xs leading-relaxed",
                hasRichSummary ? "line-clamp-1" : "line-clamp-2"
              )}
            >
              {preview.description}
            </p>
          ) : null}
        </div>

        {preview.image && imageReady ? (
          <div
            className={cn(
              "shrink-0 overflow-hidden rounded-lg border border-border/50 bg-muted",
              isProductOrEvent
                ? "size-20 sm:size-24"
                : "hidden h-20 w-28 sm:block"
            )}
          >
            <img
              alt={preview.title ?? preview.domain}
              className="h-full w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
              height={isProductOrEvent ? 96 : 80}
              loading="lazy"
              src={preview.image}
              width={isProductOrEvent ? 96 : 112}
            />
          </div>
        ) : null}
      </a>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Copy link"
              className="absolute top-2.5 right-2.5 size-6 text-muted-foreground opacity-0 transition-opacity duration-150 hover:text-foreground group-focus-within/preview:opacity-100 group-hover/preview:opacity-100"
              onClick={handleCopyUrl}
              size="icon-xs"
              type="button"
              variant="ghost"
            />
          }
        >
          {isCopied ? (
            <Check className="size-3 text-primary" />
          ) : (
            <Copy className="size-3" />
          )}
        </TooltipTrigger>
        <TooltipContent>Copy link</TooltipContent>
      </Tooltip>
    </div>
  );
}

interface LinkPreviewListViewProps {
  classifiedUrls: readonly ClassifiedMemoUrl[];
  failedMediaUrls: ReadonlySet<string>;
  hasLoadingGenericLinks: boolean;
  onMediaError: (url: string) => void;
  onTweetUnavailable: (url: string) => void;
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>;
  unavailableTweetUrls: ReadonlySet<string>;
}

function renderPreviewSkeleton(key: string) {
  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/50 p-3"
      key={key}
    >
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="hidden h-16 w-24 rounded-lg sm:block" />
    </div>
  );
}

function resolveMediaGalleryItem(
  entry: ClassifiedMemoUrl,
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>,
  failedMediaUrls: ReadonlySet<string>
): MediaGalleryItem | null {
  if (failedMediaUrls.has(entry.url)) {
    return null;
  }
  if (entry.kind === "image" || entry.kind === "video") {
    return { kind: entry.kind, rawUrl: entry.url, url: entry.url };
  }
  if (entry.kind === "link") {
    const preview = previewsByUrl.get(entry.normalized);
    const mimeMediaKind = getPreviewMimeMediaKind(preview);
    if (mimeMediaKind) {
      return {
        kind: mimeMediaKind,
        rawUrl: entry.url,
        url: preview?.image ?? entry.url,
      };
    }
  }
  return null;
}

function renderTweetEntry(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
  const tweetId = extractTweetId(entry.url);
  if (tweetId && !options.unavailableTweetUrls.has(entry.url)) {
    return (
      <TweetPreviewCard
        key={entry.normalized}
        onUnavailable={options.onTweetUnavailable}
        tweetId={tweetId}
        url={entry.url}
      />
    );
  }
  const fallbackPreview = options.previewsByUrl.get(entry.normalized);
  return hasTextMetadata(fallbackPreview) && fallbackPreview ? (
    <LinkPreviewCard key={entry.normalized} preview={fallbackPreview} />
  ) : null;
}

function renderMapFallbackEntry(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
  const mapEntry = resolveMapEntryForUrl(entry, options.previewsByUrl);
  if (mapEntry) {
    return <MapPreviewCard key={entry.normalized} locations={[mapEntry]} />;
  }
  const preview = options.previewsByUrl.get(entry.normalized);
  if (!preview) {
    return options.hasLoadingGenericLinks ? (
      <MapPreviewSkeleton key={entry.normalized} keyId={entry.normalized} />
    ) : null;
  }
  return hasTextMetadata(preview) ? (
    <LinkPreviewCard key={entry.normalized} preview={preview} />
  ) : null;
}

function renderPinterestOrGenericEntry(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
  const preview = options.previewsByUrl.get(entry.normalized);
  if (entry.kind === "pinterest") {
    if (!preview) {
      return options.hasLoadingGenericLinks ? (
        <PinterestPreviewSkeleton key={entry.normalized} />
      ) : null;
    }
    return hasPinterestMetadata(preview) ? (
      <PinterestPreviewCard key={entry.normalized} preview={preview} />
    ) : null;
  }

  if (!preview) {
    return options.hasLoadingGenericLinks
      ? renderPreviewSkeleton(entry.normalized)
      : null;
  }
  return hasTextMetadata(preview) ? (
    <LinkPreviewCard key={entry.normalized} preview={preview} />
  ) : null;
}

function renderNonMediaEntry(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
  if (entry.kind === "map") {
    return renderMapFallbackEntry(entry, options);
  }

  if (entry.kind === "youtube") {
    const info = extractYouTubeInfo(entry.url);
    return info ? (
      <YouTubePreviewCard
        info={info}
        key={entry.normalized}
        preview={options.previewsByUrl.get(entry.normalized)}
        url={entry.url}
      />
    ) : null;
  }

  if (entry.kind === "tweet") {
    return renderTweetEntry(entry, options);
  }

  return renderPinterestOrGenericEntry(entry, options);
}

function collectGroupedMediaAndMaps(
  classifiedUrls: readonly ClassifiedMemoUrl[],
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>,
  failedMediaUrls: ReadonlySet<string>
) {
  const mediaItems: MediaGalleryItem[] = [];
  let firstMediaNormalized: string | null = null;
  const mapEntries: MapPreviewEntry[] = [];
  let firstMapNormalized: string | null = null;

  for (const entry of classifiedUrls) {
    const mediaItem = resolveMediaGalleryItem(
      entry,
      previewsByUrl,
      failedMediaUrls
    );
    if (mediaItem) {
      mediaItems.push(mediaItem);
      firstMediaNormalized ??= entry.normalized;
      continue;
    }

    const mapItem = resolveMapEntryForUrl(entry, previewsByUrl);
    if (mapItem) {
      mapEntries.push(mapItem);
      firstMapNormalized ??= entry.normalized;
    }
  }

  return { firstMapNormalized, firstMediaNormalized, mapEntries, mediaItems };
}

export function LinkPreviewListView({
  classifiedUrls,
  failedMediaUrls,
  hasLoadingGenericLinks,
  onMediaError,
  onTweetUnavailable,
  previewsByUrl,
  unavailableTweetUrls,
}: LinkPreviewListViewProps) {
  if (classifiedUrls.length === 0) {
    return null;
  }

  const { firstMapNormalized, firstMediaNormalized, mapEntries, mediaItems } =
    collectGroupedMediaAndMaps(classifiedUrls, previewsByUrl, failedMediaUrls);

  const options = {
    failedMediaUrls,
    hasLoadingGenericLinks,
    onMediaError,
    onTweetUnavailable,
    previewsByUrl,
    unavailableTweetUrls,
  };

  const renderedEntries: React.ReactNode[] = [];
  for (const entry of classifiedUrls) {
    if (resolveMediaGalleryItem(entry, previewsByUrl, failedMediaUrls)) {
      if (entry.normalized === firstMediaNormalized) {
        renderedEntries.push(
          <MediaPreviewGallery
            items={mediaItems}
            key="media-gallery"
            onError={onMediaError}
          />
        );
      }
      continue;
    }

    if (resolveMapEntryForUrl(entry, previewsByUrl)) {
      if (entry.normalized === firstMapNormalized) {
        renderedEntries.push(
          <MapPreviewCard key="map-gallery" locations={mapEntries} />
        );
      }
      continue;
    }

    const node = renderNonMediaEntry(entry, options);
    if (node) {
      renderedEntries.push(node);
    }
  }

  if (renderedEntries.length === 0) {
    return null;
  }

  return <div className="space-y-2.5">{renderedEntries}</div>;
}

export const LinkPreviewList = memo(function LinkPreviewListInner({
  content,
}: {
  content: string;
}) {
  const {
    classifiedUrls,
    failedMediaUrls,
    hasLoadingGenericLinks,
    markMediaFailed,
    markTweetUnavailable,
    previewsByUrl,
    unavailableTweetUrls,
  } = useResolvedLinkPreviews(content);

  return (
    <LinkPreviewListView
      classifiedUrls={classifiedUrls}
      failedMediaUrls={failedMediaUrls}
      hasLoadingGenericLinks={hasLoadingGenericLinks}
      onMediaError={markMediaFailed}
      onTweetUnavailable={markTweetUnavailable}
      previewsByUrl={previewsByUrl}
      unavailableTweetUrls={unavailableTweetUrls}
    />
  );
});

function renderStandaloneInlinePreview(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
  const mediaItem = resolveMediaGalleryItem(
    entry,
    options.previewsByUrl,
    options.failedMediaUrls
  );
  if (mediaItem) {
    return (
      <MediaPreviewGallery
        items={[mediaItem]}
        key={entry.normalized}
        onError={options.onMediaError}
      />
    );
  }
  return renderNonMediaEntry(entry, options);
}

function collectPendingInlineUrls(
  classifiedUrls: readonly ClassifiedMemoUrl[],
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>,
  resolvedUrlSet: ReadonlySet<string>,
  hasLoadingGenericLinks: boolean
): Set<string> {
  const next = new Set(resolvedUrlSet);
  if (!hasLoadingGenericLinks) {
    return next;
  }
  for (const entry of classifiedUrls) {
    const isPendingMap =
      entry.kind === "map" && !resolveMapEntryForUrl(entry, previewsByUrl);
    const isPendingLink =
      entry.kind === "link" || entry.kind === "pinterest" || isPendingMap;
    if (isPendingLink && !previewsByUrl.has(entry.normalized)) {
      next.add(entry.normalized);
    }
  }
  return next;
}

function collectConsecutiveMapEntries(
  inlineSegments: ReturnType<typeof buildInlineMemoSegments>,
  startIndex: number,
  entryByNormalized: ReadonlyMap<string, ClassifiedMemoUrl>,
  previewsByUrl: ReadonlyMap<string, LinkPreviewItem>
): { groupedMaps: MapPreviewEntry[]; nextIndex: number } {
  const groupedMaps: MapPreviewEntry[] = [];
  let cursor = startIndex;

  while (cursor < inlineSegments.length) {
    const candidateSeg = inlineSegments[cursor];
    if (candidateSeg?.type !== "preview") {
      break;
    }
    const candidateEntry = entryByNormalized.get(candidateSeg.normalizedUrl);
    const candidateMap = candidateEntry
      ? resolveMapEntryForUrl(candidateEntry, previewsByUrl)
      : null;
    if (!candidateMap) {
      break;
    }
    groupedMaps.push(candidateMap);
    cursor += 1;
  }

  return { groupedMaps, nextIndex: cursor };
}

function renderInlineSegmentsList(params: {
  entryByNormalized: ReadonlyMap<string, ClassifiedMemoUrl>;
  inlineSegments: ReturnType<typeof buildInlineMemoSegments>;
  onToggleCheckbox?: (checkboxIndex: number) => void;
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">;
  resolvedUrlSet: ReadonlySet<string>;
}): React.ReactNode[] {
  const {
    entryByNormalized,
    inlineSegments,
    onToggleCheckbox,
    options,
    resolvedUrlSet,
  } = params;
  const inlineNodes: React.ReactNode[] = [];
  let idx = 0;

  while (idx < inlineSegments.length) {
    const segment = inlineSegments[idx];
    if (!segment) {
      idx += 1;
      continue;
    }

    if (segment.type === "markdown") {
      inlineNodes.push(
        <MemoMarkdown
          checkboxOffset={segment.checkboxOffset}
          content={segment.text}
          hiddenBareUrls={resolvedUrlSet}
          key={segment.key}
          onToggleCheckbox={onToggleCheckbox}
        />
      );
      idx += 1;
      continue;
    }

    const entry = entryByNormalized.get(segment.normalizedUrl);
    const { groupedMaps, nextIndex } = collectConsecutiveMapEntries(
      inlineSegments,
      idx,
      entryByNormalized,
      options.previewsByUrl
    );
    if (groupedMaps.length > 0) {
      inlineNodes.push(
        <div key={`map-group:${segment.key}`}>
          <MapPreviewCard locations={groupedMaps} />
        </div>
      );
      idx = nextIndex;
      continue;
    }

    if (entry) {
      inlineNodes.push(
        <div key={segment.key}>
          {renderStandaloneInlinePreview(entry, options)}
        </div>
      );
    }
    idx += 1;
  }

  return inlineNodes;
}

export const MemoRichContent = memo(function MemoRichContentInner({
  className,
  content,
  onToggleCheckbox,
  previewLayout = "inline",
}: {
  className?: string;
  content: string;
  onToggleCheckbox?: (checkboxIndex: number) => void;
  previewLayout?: MemoPreviewLayout;
}) {
  const {
    classifiedUrls,
    failedMediaUrls,
    hasLoadingGenericLinks,
    markMediaFailed,
    markTweetUnavailable,
    previewsByUrl,
    resolvedUrlSet,
    unavailableTweetUrls,
  } = useResolvedLinkPreviews(content);

  const visibleInlineUrls = useMemo(
    () =>
      collectPendingInlineUrls(
        classifiedUrls,
        previewsByUrl,
        resolvedUrlSet,
        hasLoadingGenericLinks
      ),
    [classifiedUrls, hasLoadingGenericLinks, previewsByUrl, resolvedUrlSet]
  );

  const entryByNormalized = useMemo(
    () =>
      new Map<string, ClassifiedMemoUrl>(
        classifiedUrls.map((entry) => [entry.normalized, entry])
      ),
    [classifiedUrls]
  );

  const inlineSegments = useMemo(
    () =>
      previewLayout === "inline"
        ? buildInlineMemoSegments(content, visibleInlineUrls)
        : [],
    [content, previewLayout, visibleInlineUrls]
  );

  if (previewLayout === "bottom") {
    return (
      <div className={cn("space-y-3", className)}>
        <MemoMarkdown
          content={content}
          hiddenBareUrls={resolvedUrlSet}
          onToggleCheckbox={onToggleCheckbox}
        />

        <LinkPreviewListView
          classifiedUrls={classifiedUrls}
          failedMediaUrls={failedMediaUrls}
          hasLoadingGenericLinks={hasLoadingGenericLinks}
          onMediaError={markMediaFailed}
          onTweetUnavailable={markTweetUnavailable}
          previewsByUrl={previewsByUrl}
          unavailableTweetUrls={unavailableTweetUrls}
        />
      </div>
    );
  }

  const inlineNodes = renderInlineSegmentsList({
    inlineSegments,
    entryByNormalized,
    resolvedUrlSet,
    onToggleCheckbox,
    options: {
      failedMediaUrls,
      hasLoadingGenericLinks,
      onMediaError: markMediaFailed,
      onTweetUnavailable: markTweetUnavailable,
      previewsByUrl,
      unavailableTweetUrls,
    },
  });

  return <div className={cn("space-y-3", className)}>{inlineNodes}</div>;
});
