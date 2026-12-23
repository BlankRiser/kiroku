import type {
  LinkPreviewItem,
  LinkPreviewStyle,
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
import {
  appendDownloadParam,
  buildTwitchEmbedUrl,
  classifyMemoUrl,
  decodeHtmlEntities,
  extractTweetId,
  extractTwitchInfo,
  extractUrlsFromMarkdown,
  extractVimeoInfo,
  extractYouTubeInfo,
  getDomainFromUrl,
  getMediaFilenameFromUrl,
  type MemoUrlKind,
  resolveUploadUrlForServer,
} from "@kiroku/shared/utils/urls";
import { Button } from "@kiroku/ui/components/button";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { cn } from "@kiroku/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  MapPin,
  Mic,
  Star,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { GamePreviewCard } from "@/components/memo/link-preview/game-preview-card";
import { HardcoverPreviewCard } from "@/components/memo/link-preview/hardcover-preview-card";
import { ImdbPreviewCard } from "@/components/memo/link-preview/imdb-preview-card";
import {
  MapPreviewCard,
  type MapPreviewEntry,
  MapPreviewSkeleton,
} from "@/components/memo/link-preview/map-preview-card";
import {
  type MediaGalleryItem,
  MediaPreviewGallery,
} from "@/components/memo/link-preview/media-preview-card";
import { MusicPreviewCard } from "@/components/memo/link-preview/music-preview-card";
import {
  PinterestPreviewCard,
  PinterestPreviewSkeleton,
} from "@/components/memo/link-preview/pinterest-preview-card";
import { TweetPreviewCard } from "@/components/memo/link-preview/tweet-preview-card";
import { VideoEmbedPreviewCard } from "@/components/memo/link-preview/video-embed-preview-card";
import { YouTubePreviewCard } from "@/components/memo/link-preview/youtube-preview-card";
import { MemoMarkdown } from "@/components/memo/markdown/memo-markdown";
import { buildInlineMemoSegments } from "@/lib/memo-inline-segments";
import { normalizePreviewUrlKey } from "@/lib/preview-url-key";
import { getServerUrl } from "@/lib/runtime-env";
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
    entry.kind === "vimeo" ||
    entry.kind === "twitch" ||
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
  if (
    entry.kind === "image" ||
    entry.kind === "video" ||
    entry.kind === "audio" ||
    entry.kind === "file"
  ) {
    if (!failedMediaUrls.has(entry.url)) {
      return true;
    }
    return hasTextMetadata(previewsByUrl.get(entry.normalized));
  }
  if (
    entry.kind === "youtube" ||
    entry.kind === "vimeo" ||
    entry.kind === "twitch"
  ) {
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
            (entry.kind === "tweet" && unavailableTweetUrls.has(entry.url)) ||
            ((entry.kind === "image" || entry.kind === "video") &&
              failedMediaUrls.has(entry.url))
        )
        .map((entry) => entry.url),
    [classifiedUrls, failedMediaUrls, unavailableTweetUrls]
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
          ((entry.kind === "image" || entry.kind === "video") &&
            failedMediaUrls.has(entry.url)) ||
          (entry.kind === "map" && !resolveMapEntryForUrl(entry, previewsByUrl))
      ),
    [
      classifiedUrls,
      failedMediaUrls,
      previewQuery.data,
      previewQuery.fetchStatus,
      previewsByUrl,
    ]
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

function CopyLinkButton({
  className,
  isCopied,
  onClick,
}: {
  className?: string;
  isCopied: boolean;
  onClick: (event: React.MouseEvent) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label="Copy link"
            className={cn(
              "size-6 text-muted-foreground opacity-0 transition-opacity duration-150 hover:text-foreground group-focus-within/preview:opacity-100 group-hover/preview:opacity-100",
              className
            )}
            onClick={onClick}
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
  );
}

function PublisherMetaRow({
  favicon,
  faviconReady,
  padRight,
  publisherLabel,
}: {
  favicon: string | null;
  faviconReady: boolean;
  padRight?: boolean;
  publisherLabel: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-[11px] text-muted-foreground",
        padRight && "pr-7"
      )}
    >
      {favicon && faviconReady ? (
        <img
          alt=""
          className="size-3.5 shrink-0 rounded-xs object-contain"
          height={14}
          loading="lazy"
          src={favicon}
          width={14}
        />
      ) : (
        <Globe className="size-3.5 shrink-0 text-muted-foreground/80" />
      )}
      <span className="truncate font-medium">{publisherLabel}</span>
      <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity duration-150 group-hover/preview:opacity-80" />
    </div>
  );
}

function CompactRichChips({
  meta,
  publisherLabel,
}: {
  meta: RichLinkMeta | null;
  publisherLabel: string;
}) {
  const priceText = meta ? formatCommercePriceSummary(meta) : null;
  const eventDateLabel = meta ? formatEventDateLabel(meta.eventDate) : null;
  const availabilityBadge = meta?.availability
    ? AVAILABILITY_BADGES[meta.availability]
    : null;
  const hasRating = meta?.rating !== null && meta?.rating !== undefined;

  return (
    <>
      {priceText ? (
        <span className="shrink-0 font-semibold text-foreground text-xs tabular-nums">
          {priceText}
        </span>
      ) : null}
      {hasRating && meta ? (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-muted-foreground tabular-nums">
          <Star className="size-3 fill-amber-400 text-amber-500" />
          <span className="font-medium text-foreground/90">
            {meta.rating?.toFixed(1).replace(TRAILING_DECIMAL_ZERO_REGEX, "")}
          </span>
        </span>
      ) : null}
      {availabilityBadge ? (
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded border px-1 py-0.25 font-medium text-[10px] leading-tight",
            availabilityBadge.className
          )}
        >
          {availabilityBadge.label}
        </span>
      ) : null}
      {eventDateLabel ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
          <Calendar className="size-2.5 shrink-0" />
          <span>{eventDateLabel}</span>
        </span>
      ) : null}
      <span className="truncate text-[11px] text-muted-foreground">
        {publisherLabel}
      </span>
    </>
  );
}

function CompactLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: {
  faviconReady: boolean;
  imageReady: boolean;
  isCopied: boolean;
  onCopyUrl: (event: React.MouseEvent) => void;
  preview: LinkPreviewItem;
  publisherLabel: string;
  richMeta: RichLinkMeta | null;
}) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);
  const displayTitle =
    preview.title ?? preview.domain ?? getDomainFromUrl(preview.url);

  let thumbNode: React.ReactNode = (
    <Globe className="size-4 shrink-0 text-muted-foreground/80" />
  );
  if (preview.image && imageReady) {
    thumbNode = (
      <img
        alt=""
        className="size-5 shrink-0 rounded-sm border border-border/40 bg-muted object-cover"
        height={20}
        loading="lazy"
        src={preview.image}
        width={20}
      />
    );
  } else if (preview.favicon && faviconReady) {
    thumbNode = (
      <img
        alt=""
        className="size-4 shrink-0 rounded-xs object-contain"
        height={16}
        loading="lazy"
        src={preview.favicon}
        width={16}
      />
    );
  }

  return (
    <div className="group/preview relative overflow-hidden rounded-lg border border-border/75 bg-card/70 transition-colors duration-150 hover:border-border hover:bg-card">
      <div className="flex items-center gap-1.5 pr-1.5">
        <a
          className="flex min-w-0 flex-1 flex-col gap-1 px-2.5 py-2 text-left"
          href={preview.url}
          onClick={stopPropagation}
          rel="noopener noreferrer"
          target="_blank"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center">
              {thumbNode}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium text-[13.5px] text-foreground leading-5">
              {displayTitle}
            </span>
            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <CompactRichChips
                meta={hasRichSummary ? richMeta : null}
                publisherLabel={publisherLabel}
              />
            </div>
            <ArrowUpRight className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover/preview:opacity-80" />
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-7 sm:hidden">
            <CompactRichChips
              meta={hasRichSummary ? richMeta : null}
              publisherLabel={publisherLabel}
            />
          </div>
        </a>

        <CopyLinkButton
          className="shrink-0 opacity-70 sm:opacity-0"
          isCopied={isCopied}
          onClick={onCopyUrl}
        />
      </div>
    </div>
  );
}

interface LinkCardRenderProps {
  faviconReady: boolean;
  imageReady: boolean;
  isCopied: boolean;
  onCopyUrl: (event: React.MouseEvent) => void;
  preview: LinkPreviewItem;
  publisherLabel: string;
  richMeta: RichLinkMeta | null;
}

function BannerLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/80 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex flex-col text-left"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        {preview.image && imageReady ? (
          <div className="aspect-[2/1] max-h-52 w-full overflow-hidden border-border/50 border-b bg-muted">
            <img
              alt={preview.title ?? preview.domain}
              className="h-full w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
              height={208}
              loading="lazy"
              src={preview.image}
              width={416}
            />
          </div>
        ) : null}

        <div className="space-y-1.5 p-3.5">
          <PublisherMetaRow
            favicon={preview.favicon}
            faviconReady={faviconReady}
            padRight={!(preview.image && imageReady)}
            publisherLabel={publisherLabel}
          />

          {preview.title ? (
            <p className="line-clamp-2 font-medium text-[14px] text-foreground leading-snug">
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
      </a>

      <CopyLinkButton
        className={cn(
          "absolute top-2.5 right-2.5",
          preview.image && imageReady
            ? "border border-border/60 bg-background/95 hover:bg-background"
            : ""
        )}
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function ThumbLeftLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/80 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex items-stretch gap-3 p-3 text-left sm:gap-3.5"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        {preview.image && imageReady ? (
          <div className="size-20 shrink-0 overflow-hidden rounded-lg border border-border/50 bg-muted sm:size-22">
            <img
              alt={preview.title ?? preview.domain}
              className="h-full w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
              height={88}
              loading="lazy"
              src={preview.image}
              width={88}
            />
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
          <PublisherMetaRow
            favicon={preview.favicon}
            faviconReady={faviconReady}
            padRight
            publisherLabel={publisherLabel}
          />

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
      </a>

      <CopyLinkButton
        className="absolute top-2.5 right-2.5"
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function MinimalLinkPreviewCard({
  faviconReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);
  const displayTitle =
    preview.title ?? preview.domain ?? getDomainFromUrl(preview.url);

  return (
    <div className="group/preview flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-muted/60">
      <a
        className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        <div className="flex min-w-0 items-center gap-2">
          {preview.favicon && faviconReady ? (
            <img
              alt=""
              className="size-4 shrink-0 rounded-xs object-contain"
              height={16}
              loading="lazy"
              src={preview.favicon}
              width={16}
            />
          ) : (
            <Globe className="size-4 shrink-0 text-muted-foreground/80" />
          )}
          <span className="min-w-0 flex-1 truncate font-medium text-[13.5px] text-foreground leading-5 underline-offset-4 group-hover/preview:underline">
            {displayTitle}
          </span>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <CompactRichChips
              meta={hasRichSummary ? richMeta : null}
              publisherLabel={publisherLabel}
            />
          </div>
          <ArrowUpRight className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover/preview:opacity-80" />
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 sm:hidden">
          <CompactRichChips
            meta={hasRichSummary ? richMeta : null}
            publisherLabel={publisherLabel}
          />
        </div>
      </a>

      <CopyLinkButton
        className="shrink-0 opacity-60 sm:opacity-0"
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function MagazineLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/80 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex flex-col text-left sm:flex-row sm:items-stretch"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        {preview.image && imageReady ? (
          <div className="aspect-[2/1] w-full shrink-0 overflow-hidden border-border/50 border-b bg-muted sm:aspect-auto sm:w-36 sm:border-r sm:border-b-0">
            <img
              alt={preview.title ?? preview.domain}
              className="h-full w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
              height={144}
              loading="lazy"
              src={preview.image}
              width={144}
            />
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 p-3.5">
          <PublisherMetaRow
            favicon={preview.favicon}
            faviconReady={faviconReady}
            padRight
            publisherLabel={publisherLabel}
          />

          {preview.title ? (
            <p className="line-clamp-2 font-medium text-[14px] text-foreground leading-snug">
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
      </a>

      <CopyLinkButton
        className={cn(
          "absolute top-2.5 right-2.5",
          preview.image && imageReady
            ? "border border-border/60 bg-background/95 hover:bg-background sm:border-0 sm:bg-transparent"
            : ""
        )}
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function PillLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  richMeta,
}: LinkCardRenderProps) {
  const displayTitle =
    preview.title ?? preview.domain ?? getDomainFromUrl(preview.url);
  const priceText = richMeta ? formatCommercePriceSummary(richMeta) : null;

  let iconNode: React.ReactNode = (
    <Globe className="size-3.5 shrink-0 text-muted-foreground/80" />
  );
  if (preview.favicon && faviconReady) {
    iconNode = (
      <img
        alt=""
        className="size-3.5 shrink-0 rounded-full object-contain"
        height={14}
        loading="lazy"
        src={preview.favicon}
        width={14}
      />
    );
  } else if (preview.image && imageReady) {
    iconNode = (
      <img
        alt=""
        className="size-3.5 shrink-0 rounded-full object-cover"
        height={14}
        loading="lazy"
        src={preview.image}
        width={14}
      />
    );
  }

  return (
    <div className="group/preview inline-flex max-w-full items-center gap-1 rounded-full border border-border/80 bg-card/80 pr-1.5 pl-3 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex min-w-0 items-center gap-2 py-1.5 text-left"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        {iconNode}
        <span className="truncate font-medium text-[13px] text-foreground leading-4">
          {displayTitle}
        </span>
        {priceText ? (
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 font-semibold text-[11px] text-foreground tabular-nums">
            {priceText}
          </span>
        ) : null}
        <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
          {preview.domain}
        </span>
        <ArrowUpRight className="size-3 shrink-0 text-muted-foreground opacity-70" />
      </a>
      <CopyLinkButton
        className="size-5 shrink-0 rounded-full opacity-70 sm:opacity-0"
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function CommerceLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/80 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex flex-col text-left"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        <div className="flex items-stretch justify-between gap-3 p-3 sm:gap-3.5">
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
            <PublisherMetaRow
              favicon={preview.favicon}
              faviconReady={faviconReady}
              padRight
              publisherLabel={publisherLabel}
            />

            {preview.title ? (
              <p className="line-clamp-2 font-medium text-[13.5px] text-foreground leading-snug">
                {preview.title}
              </p>
            ) : null}

            {preview.description ? (
              <p className="line-clamp-2 text-muted-foreground text-xs leading-relaxed">
                {preview.description}
              </p>
            ) : null}
          </div>

          {preview.image && imageReady ? (
            <div className="size-20 shrink-0 overflow-hidden rounded-lg border border-border/50 bg-muted sm:size-22">
              <img
                alt={preview.title ?? preview.domain}
                className="h-full w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
                height={88}
                loading="lazy"
                src={preview.image}
                width={88}
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-border/60 border-t bg-muted/35 px-3 py-2">
          {hasRichSummary && richMeta ? (
            <RichMetaSummaryRow meta={richMeta} />
          ) : (
            <span className="truncate text-[11px] text-muted-foreground">
              {preview.domain}
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-medium text-[11px] text-primary">
            <span>Open</span>
            <ArrowUpRight className="size-3" />
          </span>
        </div>
      </a>

      <CopyLinkButton
        className="absolute top-2.5 right-2.5"
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function TextOnlyLinkPreviewCard({
  faviconReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/70 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex flex-col gap-1.5 p-3 text-left"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        <PublisherMetaRow
          favicon={preview.favicon}
          faviconReady={faviconReady}
          padRight
          publisherLabel={publisherLabel}
        />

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
      </a>

      <CopyLinkButton
        className="absolute top-2.5 right-2.5"
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

function DefaultLinkPreviewCard({
  faviconReady,
  imageReady,
  isCopied,
  onCopyUrl,
  preview,
  publisherLabel,
  richMeta,
}: LinkCardRenderProps) {
  const isProductOrEvent =
    richMeta?.kind === "product" || richMeta?.kind === "event";
  const hasRichSummary = hasVisibleRichSummary(richMeta);

  return (
    <div className="group/preview relative overflow-hidden rounded-xl border border-border/75 bg-card/80 transition-colors duration-150 hover:border-border hover:bg-card">
      <a
        className="flex items-stretch justify-between gap-3 p-3 text-left sm:gap-3.5"
        href={preview.url}
        onClick={stopPropagation}
        rel="noopener noreferrer"
        target="_blank"
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
          <PublisherMetaRow
            favicon={preview.favicon}
            faviconReady={faviconReady}
            padRight
            publisherLabel={publisherLabel}
          />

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
                : "h-16 w-22 sm:h-20 sm:w-28"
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

      <CopyLinkButton
        className="absolute top-2.5 right-2.5"
        isCopied={isCopied}
        onClick={onCopyUrl}
      />
    </div>
  );
}

const LINK_CARD_RENDERERS: Record<
  LinkPreviewStyle,
  (props: LinkCardRenderProps) => React.ReactNode
> = {
  card: DefaultLinkPreviewCard,
  compact: CompactLinkPreviewCard,
  banner: BannerLinkPreviewCard,
  "thumb-left": ThumbLeftLinkPreviewCard,
  minimal: MinimalLinkPreviewCard,
  magazine: MagazineLinkPreviewCard,
  pill: PillLinkPreviewCard,
  commerce: CommerceLinkPreviewCard,
  "text-only": TextOnlyLinkPreviewCard,
};

function LinkPreviewCard({
  linkPreviewStyle = "card",
  preview,
}: {
  linkPreviewStyle?: LinkPreviewStyle;
  preview: LinkPreviewItem;
}) {
  const faviconReady = useVerifiedImageSrc(preview.favicon);
  const imageReady = useVerifiedImageSrc(preview.image);
  const [isCopied, setIsCopied] = useState(false);

  const richMeta = preview.richMeta ?? null;
  const publisherLabel = getPublisherLabel(preview, richMeta);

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

  if (richMeta?.kind === "music" && linkPreviewStyle !== "text-only") {
    return <MusicPreviewCard imageReady={imageReady} preview={preview} />;
  }

  if (richMeta?.kind === "imdb" && linkPreviewStyle !== "text-only") {
    return <ImdbPreviewCard imageReady={imageReady} preview={preview} />;
  }

  if (richMeta?.kind === "book" && linkPreviewStyle !== "text-only") {
    return <HardcoverPreviewCard imageReady={imageReady} preview={preview} />;
  }

  if (richMeta?.kind === "game" && linkPreviewStyle !== "text-only") {
    return <GamePreviewCard imageReady={imageReady} preview={preview} />;
  }

  const Renderer =
    LINK_CARD_RENDERERS[linkPreviewStyle] ?? DefaultLinkPreviewCard;
  return (
    <Renderer
      faviconReady={faviconReady}
      imageReady={imageReady}
      isCopied={isCopied}
      onCopyUrl={handleCopyUrl}
      preview={preview}
      publisherLabel={publisherLabel}
      richMeta={richMeta}
    />
  );
}

interface LinkPreviewListViewProps {
  classifiedUrls: readonly ClassifiedMemoUrl[];
  failedMediaUrls: ReadonlySet<string>;
  hasLoadingGenericLinks: boolean;
  linkPreviewStyle?: LinkPreviewStyle;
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
    <LinkPreviewCard
      key={entry.normalized}
      linkPreviewStyle={options.linkPreviewStyle}
      preview={fallbackPreview}
    />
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
    <LinkPreviewCard
      key={entry.normalized}
      linkPreviewStyle={options.linkPreviewStyle}
      preview={preview}
    />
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
    <LinkPreviewCard
      key={entry.normalized}
      linkPreviewStyle={options.linkPreviewStyle}
      preview={preview}
    />
  ) : null;
}

function AudioAttachmentCard({ url }: { url: string }) {
  const filename = getMediaFilenameFromUrl(url, "Voice memo");
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/75 bg-card/80 px-3 py-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-primary">
        <Mic className="size-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate font-medium text-foreground text-xs">
          {filename}
        </p>
        {/* biome-ignore lint/a11y/useMediaCaption: user-recorded voice memos do not have captions */}
        <audio
          className="h-8 w-full"
          controls
          onClick={stopPropagation}
          preload="metadata"
          src={resolveUploadUrlForServer(url, getServerUrl())}
        />
      </div>
    </div>
  );
}

function FileAttachmentCard({ url }: { url: string }) {
  const resolvedUrl = resolveUploadUrlForServer(url, getServerUrl());
  const downloadUrl = appendDownloadParam(resolvedUrl);
  const filename = getMediaFilenameFromUrl(resolvedUrl, "Attachment");

  const handleClick = useCallback(
    async (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.stopPropagation();
      event.preventDefault();
      try {
        const response = await fetch(resolvedUrl);
        if (!response.ok) {
          throw new Error("Download failed");
        }
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } catch {
        window.open(downloadUrl, "_blank", "noopener,noreferrer");
      }
    },
    [downloadUrl, filename, resolvedUrl]
  );

  return (
    <a
      className="group/preview flex items-center justify-between gap-3 rounded-xl border border-border/75 bg-card/80 px-3 py-2.5 text-left transition-colors hover:border-border hover:bg-card"
      download={filename}
      href={downloadUrl}
      onClick={handleClick}
      rel="noopener noreferrer"
      target="_blank"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
          <FileText className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-medium text-[13px] text-foreground">
            {filename}
          </p>
          <p className="text-[11px] text-muted-foreground">Attached file</p>
        </div>
      </div>
      <Download className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/preview:text-foreground" />
    </a>
  );
}

function getTwitchKindLabel(kind: "channel" | "video" | "clip"): string {
  if (kind === "clip") {
    return "Twitch Clip";
  }
  if (kind === "video") {
    return "Twitch Video";
  }
  return "Twitch";
}

function renderTwitchEntry(
  entry: ClassifiedMemoUrl,
  preview: LinkPreviewItem | undefined
): React.ReactNode {
  const info = extractTwitchInfo(entry.url);
  if (!info) {
    return null;
  }
  const parentHost =
    typeof window === "undefined" ? "localhost" : window.location.hostname;
  return (
    <VideoEmbedPreviewCard
      embedUrl={buildTwitchEmbedUrl(info, parentHost)}
      key={entry.normalized}
      preview={preview}
      provider="twitch"
      providerLabel={getTwitchKindLabel(info.kind)}
      url={entry.url}
    />
  );
}

function renderNonMediaEntry(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
  if (entry.kind === "audio") {
    return <AudioAttachmentCard key={entry.normalized} url={entry.url} />;
  }

  if (entry.kind === "file") {
    return <FileAttachmentCard key={entry.normalized} url={entry.url} />;
  }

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

  if (entry.kind === "vimeo") {
    const info = extractVimeoInfo(entry.url);
    const preview = options.previewsByUrl.get(entry.normalized);
    return info ? (
      <VideoEmbedPreviewCard
        embedUrl={info.embedUrl}
        key={entry.normalized}
        preview={preview}
        provider="vimeo"
        providerLabel={preview?.siteName || "Vimeo"}
        url={entry.url}
      />
    ) : null;
  }

  if (entry.kind === "twitch") {
    return renderTwitchEntry(
      entry,
      options.previewsByUrl.get(entry.normalized)
    );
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
  linkPreviewStyle = "card",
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
    linkPreviewStyle,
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
  linkPreviewStyle = "card",
}: {
  content: string;
  linkPreviewStyle?: LinkPreviewStyle;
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
      linkPreviewStyle={linkPreviewStyle}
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
  hasLoadingGenericLinks: boolean,
  failedMediaUrls: ReadonlySet<string>
): Set<string> {
  const next = new Set(resolvedUrlSet);
  if (!hasLoadingGenericLinks) {
    return next;
  }
  for (const entry of classifiedUrls) {
    const isPendingMap =
      entry.kind === "map" && !resolveMapEntryForUrl(entry, previewsByUrl);
    const isPendingFailedMedia =
      (entry.kind === "image" || entry.kind === "video") &&
      failedMediaUrls.has(entry.url);
    const isPendingLink =
      entry.kind === "link" ||
      entry.kind === "pinterest" ||
      isPendingMap ||
      isPendingFailedMedia;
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
  linkPreviewStyle = "card",
  onToggleCheckbox,
  previewLayout = "inline",
}: {
  className?: string;
  content: string;
  linkPreviewStyle?: LinkPreviewStyle;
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
        hasLoadingGenericLinks,
        failedMediaUrls
      ),
    [
      classifiedUrls,
      failedMediaUrls,
      hasLoadingGenericLinks,
      previewsByUrl,
      resolvedUrlSet,
    ]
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
          linkPreviewStyle={linkPreviewStyle}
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
      linkPreviewStyle,
      onMediaError: markMediaFailed,
      onTweetUnavailable: markTweetUnavailable,
      previewsByUrl,
      unavailableTweetUrls,
    },
  });

  return <div className={cn("space-y-3", className)}>{inlineNodes}</div>;
});
