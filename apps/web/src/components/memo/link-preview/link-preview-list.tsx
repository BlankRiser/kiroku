import type {
  LinkPreviewItem,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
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
import { ArrowUpRight, Check, Copy, Globe } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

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
    preview?.status === "ok" && (preview.title || preview.description)
  );
}

function hasPinterestMetadata(preview: LinkPreviewItem | undefined): boolean {
  return Boolean(
    preview?.status === "ok" &&
      (preview.image || preview.title || preview.description)
  );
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
            entry.kind === "link" ||
            entry.kind === "youtube" ||
            entry.kind === "pinterest" ||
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
        (entry) => entry.kind === "link" || entry.kind === "pinterest"
      ),
    [classifiedUrls, previewQuery.data, previewQuery.fetchStatus]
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

function LinkPreviewCard({ preview }: { preview: LinkPreviewItem }) {
  const faviconReady = useVerifiedImageSrc(preview.favicon);
  const imageReady = useVerifiedImageSrc(preview.image);
  const [isCopied, setIsCopied] = useState(false);

  const publisher =
    preview.siteName || preview.domain || getDomainFromUrl(preview.url);

  const handleCopyUrl = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await navigator.clipboard.writeText(preview.url);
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
            <span className="truncate font-medium">{publisher}</span>
            <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity duration-150 group-hover/preview:opacity-80" />
          </div>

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
          <div className="hidden h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-border/50 bg-muted sm:block">
            <img
              alt={preview.title ?? preview.domain}
              className="h-full w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
              height={80}
              loading="lazy"
              src={preview.image}
              width={112}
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

function renderNonMediaEntry(
  entry: ClassifiedMemoUrl,
  options: Omit<LinkPreviewListViewProps, "classifiedUrls">
): React.ReactNode {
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

  if (entry.kind === "pinterest") {
    const preview = options.previewsByUrl.get(entry.normalized);
    if (!preview) {
      return options.hasLoadingGenericLinks ? (
        <PinterestPreviewSkeleton key={entry.normalized} />
      ) : null;
    }
    return hasPinterestMetadata(preview) ? (
      <PinterestPreviewCard key={entry.normalized} preview={preview} />
    ) : null;
  }

  const preview = options.previewsByUrl.get(entry.normalized);
  if (!preview) {
    return options.hasLoadingGenericLinks
      ? renderPreviewSkeleton(entry.normalized)
      : null;
  }

  return hasTextMetadata(preview) ? (
    <LinkPreviewCard key={entry.normalized} preview={preview} />
  ) : null;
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

  const mediaItems: MediaGalleryItem[] = [];
  let firstMediaNormalized: string | null = null;

  for (const entry of classifiedUrls) {
    const mediaItem = resolveMediaGalleryItem(
      entry,
      previewsByUrl,
      failedMediaUrls
    );
    if (mediaItem) {
      mediaItems.push(mediaItem);
      if (!firstMediaNormalized) {
        firstMediaNormalized = entry.normalized;
      }
    }
  }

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
    const isMediaEntry = Boolean(
      resolveMediaGalleryItem(entry, previewsByUrl, failedMediaUrls)
    );
    if (isMediaEntry) {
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

  const visibleInlineUrls = useMemo(() => {
    const next = new Set(resolvedUrlSet);
    if (hasLoadingGenericLinks) {
      for (const entry of classifiedUrls) {
        if (
          (entry.kind === "link" || entry.kind === "pinterest") &&
          !previewsByUrl.has(entry.normalized)
        ) {
          next.add(entry.normalized);
        }
      }
    }
    return next;
  }, [classifiedUrls, hasLoadingGenericLinks, previewsByUrl, resolvedUrlSet]);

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

  const options: Omit<LinkPreviewListViewProps, "classifiedUrls"> = {
    failedMediaUrls,
    hasLoadingGenericLinks,
    onMediaError: markMediaFailed,
    onTweetUnavailable: markTweetUnavailable,
    previewsByUrl,
    unavailableTweetUrls,
  };

  return (
    <div className={cn("space-y-3", className)}>
      {inlineSegments.map((segment) => {
        if (segment.type === "markdown") {
          return (
            <MemoMarkdown
              checkboxOffset={segment.checkboxOffset}
              content={segment.text}
              hiddenBareUrls={resolvedUrlSet}
              key={segment.key}
              onToggleCheckbox={onToggleCheckbox}
            />
          );
        }

        const entry = entryByNormalized.get(segment.normalizedUrl);
        if (!entry) {
          return null;
        }
        return (
          <div key={segment.key}>
            {renderStandaloneInlinePreview(entry, options)}
          </div>
        );
      })}
    </div>
  );
});
