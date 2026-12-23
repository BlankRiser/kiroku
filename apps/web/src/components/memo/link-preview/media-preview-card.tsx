import {
  appendDownloadParam,
  getDomainFromUrl,
  getMediaFilenameFromUrl,
  resolveUploadUrlForServer,
} from "@kiroku/shared/utils/urls";
import { Button } from "@kiroku/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@kiroku/ui/components/dialog";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { cn } from "@kiroku/ui/lib/utils";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  ImageIcon,
  Loader2,
  Maximize2,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { getServerUrl } from "@/lib/runtime-env";

export interface MediaGalleryItem {
  kind: "image" | "video";
  rawUrl?: string;
  url: string;
}

interface MediaPreviewGalleryProps {
  items: readonly MediaGalleryItem[];
  onError?: (url: string) => void;
}

interface MediaDimensions {
  height: number;
  width: number;
}

const SLIDE_TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

async function downloadMediaFromUrl(url: string, filename: string) {
  const resolvedUrl = resolveUploadUrlForServer(url, getServerUrl());
  const downloadUrl = appendDownloadParam(resolvedUrl);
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
    toast.success("Download started");
  } catch {
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = filename;
    anchor.rel = "noopener noreferrer";
    anchor.target = "_blank";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    toast.info("Opened media in a new tab to save");
  }
}

function useMediaPreloader(
  items: readonly MediaGalleryItem[],
  onError?: (url: string) => void
) {
  const [imageDimensions, setImageDimensions] = useState<
    Record<string, MediaDimensions>
  >({});
  const [videoDimensions, setVideoDimensions] = useState<
    Record<string, MediaDimensions>
  >({});
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const startedUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    for (const item of items) {
      if (startedUrlsRef.current.has(item.url)) {
        continue;
      }
      startedUrlsRef.current.add(item.url);

      if (item.kind === "image") {
        const img = new Image();
        img.onload = () => {
          if (cancelled) {
            return;
          }
          setImageDimensions((prev) => ({
            ...prev,
            [item.url]: {
              width: img.naturalWidth || 800,
              height: img.naturalHeight || 600,
            },
          }));
        };
        img.onerror = () => {
          if (!cancelled) {
            onErrorRef.current?.(item.rawUrl ?? item.url);
          }
        };
        img.src = item.url;
        cleanups.push(() => {
          img.onload = null;
          img.onerror = null;
        });
      } else {
        const video = document.createElement("video");
        video.preload = "metadata";
        const handleMeta = () => {
          if (cancelled) {
            return;
          }
          setVideoDimensions((prev) => ({
            ...prev,
            [item.url]: {
              width: video.videoWidth || 1280,
              height: video.videoHeight || 720,
            },
          }));
        };
        const handleErr = () => {
          if (!cancelled) {
            onErrorRef.current?.(item.rawUrl ?? item.url);
          }
        };
        video.addEventListener("loadedmetadata", handleMeta, { once: true });
        video.addEventListener("error", handleErr, { once: true });
        video.src = item.url;
        cleanups.push(() => {
          video.removeEventListener("loadedmetadata", handleMeta);
          video.removeEventListener("error", handleErr);
          video.src = "";
          video.load();
        });
      }
    }

    return () => {
      cancelled = true;
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, [items]);

  return { imageDimensions, videoDimensions };
}

function CarouselArrows({
  onPrev,
  onNext,
}: {
  onNext: (event: React.MouseEvent) => void;
  onPrev: (event: React.MouseEvent) => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-y-0 right-2.5 left-2.5 z-10 flex items-center justify-between">
      <Button
        aria-label="Previous media item"
        className="pointer-events-auto size-8 rounded-full border border-border/75 bg-background/85 text-foreground shadow-sm backdrop-blur-xs transition-all duration-150 hover:scale-105 hover:bg-background active:scale-95"
        onClick={onPrev}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        aria-label="Next media item"
        className="pointer-events-auto size-8 rounded-full border border-border/75 bg-background/85 text-foreground shadow-sm backdrop-blur-xs transition-all duration-150 hover:scale-105 hover:bg-background active:scale-95"
        onClick={onNext}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

function MediaStageLoader({ minHeight }: { minHeight: number | null }) {
  return (
    <div
      className="relative flex w-full items-center justify-center bg-muted/30"
      style={{ height: minHeight ? `${minHeight}px` : "14rem" }}
    >
      <Skeleton className="absolute inset-0 rounded-none" />
      <Loader2
        aria-label="Loading media"
        className="relative z-10 size-5 animate-spin text-muted-foreground"
      />
    </div>
  );
}

function MediaFullscreenDialog({
  activeDimensions,
  currentItem,
  filename,
  hasMultiple,
  isCopied,
  isDownloading,
  itemCount,
  onCopyLink,
  onDialogKeyDown,
  onDownload,
  onNext,
  onOpenChange,
  onPrev,
  open,
  safeIndex,
}: {
  activeDimensions: MediaDimensions | undefined;
  currentItem: MediaGalleryItem;
  filename: string;
  hasMultiple: boolean;
  isCopied: boolean;
  isDownloading: boolean;
  itemCount: number;
  onCopyLink: (event: React.MouseEvent) => void;
  onDialogKeyDown: (event: React.KeyboardEvent) => void;
  onDownload: (event: React.MouseEvent) => void;
  onNext: (event: React.MouseEvent) => void;
  onOpenChange: (open: boolean) => void;
  onPrev: (event: React.MouseEvent) => void;
  open: boolean;
  safeIndex: number;
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="flex max-h-[94vh] w-[95vw] max-w-5xl flex-col gap-3 overflow-hidden border-border/80 bg-background/95 p-3 sm:p-4"
        onKeyDown={onDialogKeyDown}
        showCloseButton
      >
        <div className="flex items-center justify-between gap-4 pr-8">
          <div className="flex min-w-0 items-center gap-2">
            <DialogTitle className="truncate font-medium text-sm">
              {filename}
            </DialogTitle>
            {hasMultiple ? (
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                {safeIndex + 1} / {itemCount}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              onClick={onCopyLink}
              size="xs"
              type="button"
              variant="outline"
            >
              {isCopied ? (
                <Check className="size-3.5 text-primary" />
              ) : (
                <Copy className="size-3.5" />
              )}
              <span>{isCopied ? "Copied" : "Copy link"}</span>
            </Button>
            <Button
              disabled={isDownloading}
              onClick={onDownload}
              size="xs"
              type="button"
              variant="outline"
            >
              <Download className="size-3.5" />
              <span>Download</span>
            </Button>
            <a
              className="inline-flex h-6 items-center gap-1 rounded-xl border border-input bg-background px-2 font-medium text-xs transition-colors hover:bg-muted"
              href={currentItem.url}
              rel="noopener noreferrer"
              target="_blank"
            >
              <ArrowUpRight className="size-3.5" />
              <span>Open</span>
            </a>
          </div>
        </div>

        <div className="relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-muted/30">
          {currentItem.kind === "image" ? (
            <img
              alt={filename}
              className="mx-auto block h-auto max-h-[78vh] w-auto max-w-full object-contain"
              height={activeDimensions?.height ?? 720}
              src={currentItem.url}
              width={activeDimensions?.width ?? 1280}
            />
          ) : (
            <video
              autoPlay
              className="mx-auto block h-auto max-h-[78vh] w-auto max-w-full bg-black"
              controls
              key={`fullscreen:${currentItem.url}`}
              playsInline
              src={currentItem.url}
            >
              <track kind="captions" />
            </video>
          )}

          {hasMultiple ? (
            <CarouselArrows onNext={onNext} onPrev={onPrev} />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SlideMediaBody({
  activeDimensions,
  currentItem,
  filename,
  isMediaReady,
  lockedStageHeight,
  onOpenFullscreen,
  onVideoError,
  onVideoReady,
}: {
  activeDimensions: MediaDimensions | undefined;
  currentItem: MediaGalleryItem;
  filename: string;
  isMediaReady: boolean;
  lockedStageHeight: number | null;
  onOpenFullscreen: (event: React.MouseEvent) => void;
  onVideoError: () => void;
  onVideoReady: () => void;
}) {
  if (currentItem.kind === "image") {
    return isMediaReady && activeDimensions ? (
      <button
        aria-label={`Enlarge image ${filename}`}
        className="flex w-full cursor-zoom-in items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onOpenFullscreen}
        type="button"
      >
        <img
          alt={filename}
          className="mx-auto block h-auto max-h-[26rem] w-auto max-w-full object-contain"
          height={activeDimensions.height}
          loading="eager"
          src={currentItem.url}
          width={activeDimensions.width}
        />
      </button>
    ) : (
      <MediaStageLoader minHeight={lockedStageHeight} />
    );
  }

  return (
    <div className="relative flex w-full items-center justify-center bg-black/95">
      {isMediaReady ? null : <MediaStageLoader minHeight={lockedStageHeight} />}
      <video
        className={
          isMediaReady
            ? "mx-auto block h-auto max-h-[26rem] w-auto max-w-full bg-black/95"
            : "sr-only"
        }
        controls
        onError={onVideoError}
        onLoadedData={onVideoReady}
        onLoadedMetadata={onVideoReady}
        playsInline
        preload="auto"
        src={currentItem.url}
      >
        <track kind="captions" />
      </video>
    </div>
  );
}

export function MediaPreviewGallery({
  items,
  onError,
}: MediaPreviewGalleryProps) {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [lockedStageHeight, setLockedStageHeight] = useState<number | null>(
    null
  );
  const [readyVideoUrls, setReadyVideoUrls] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [isCopied, setIsCopied] = useState(false);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const safeIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;
  const currentItem = items[safeIndex];
  const hasMultiple = items.length > 1;

  useEffect(() => {
    if (activeIndex !== safeIndex) {
      setActiveIndex(safeIndex);
    }
  }, [activeIndex, safeIndex]);

  const { imageDimensions, videoDimensions } = useMediaPreloader(
    items,
    onError
  );

  const activeDimensions = currentItem
    ? (imageDimensions[currentItem.url] ?? videoDimensions[currentItem.url])
    : undefined;
  const isImageReady =
    currentItem?.kind === "image" && Boolean(imageDimensions[currentItem.url]);
  const isVideoReady =
    currentItem?.kind === "video" &&
    (readyVideoUrls.has(currentItem.url) ||
      Boolean(videoDimensions[currentItem.url]));
  const isMediaReady =
    currentItem?.kind === "image" ? isImageReady : isVideoReady;

  useEffect(() => {
    if (isMediaReady) {
      setLockedStageHeight(null);
    }
  }, [isMediaReady]);

  const domain = currentItem ? getDomainFromUrl(currentItem.url) : "";
  const filename = currentItem
    ? getMediaFilenameFromUrl(
        currentItem.url,
        currentItem.kind === "image" ? "image" : "video"
      )
    : "";

  const navigateToIndex = useCallback((nextIndex: number, dir: 1 | -1) => {
    const height = stageRef.current?.clientHeight;
    if (height && height > 40) {
      setLockedStageHeight(height);
    }
    setDirection(dir);
    setActiveIndex(nextIndex);
  }, []);

  const stepSlide = useCallback(
    (delta: 1 | -1) => {
      if (items.length <= 1) {
        return;
      }
      const nextIndex = (safeIndex + delta + items.length) % items.length;
      navigateToIndex(nextIndex, delta);
    },
    [items.length, navigateToIndex, safeIndex]
  );

  const handlePrev = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      stepSlide(-1);
    },
    [stepSlide]
  );

  const handleNext = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      stepSlide(1);
    },
    [stepSlide]
  );

  const handleDotClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      const index = Number(event.currentTarget.dataset.slideIndex);
      if (Number.isNaN(index) || index === safeIndex) {
        return;
      }
      navigateToIndex(index, index > safeIndex ? 1 : -1);
    },
    [navigateToIndex, safeIndex]
  );

  const handleCopyLink = useCallback(
    async (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!currentItem) {
        return;
      }
      try {
        await copyTextToClipboard(currentItem.url);
        setIsCopied(true);
        toast.success("Link copied");
        setTimeout(() => setIsCopied(false), 1600);
      } catch {
        toast.error("Failed to copy link");
      }
    },
    [currentItem]
  );

  const handleDownload = useCallback(
    async (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!currentItem || isDownloading) {
        return;
      }
      setIsDownloading(true);
      try {
        await downloadMediaFromUrl(currentItem.url, filename);
      } finally {
        setIsDownloading(false);
      }
    },
    [currentItem, filename, isDownloading]
  );

  const handleOpenFullscreen = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    setIsFullscreenOpen(true);
  }, []);

  const handleVideoReady = useCallback(() => {
    if (!currentItem) {
      return;
    }
    setReadyVideoUrls((prev) => {
      if (prev.has(currentItem.url)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(currentItem.url);
      return next;
    });
  }, [currentItem]);

  const handleVideoError = useCallback(() => {
    if (currentItem) {
      onError?.(currentItem.rawUrl ?? currentItem.url);
    }
  }, [currentItem, onError]);

  const handleDialogKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (!hasMultiple) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepSlide(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepSlide(1);
      }
    },
    [hasMultiple, stepSlide]
  );

  if (!currentItem) {
    return null;
  }

  const slideOffset = prefersReducedMotion ? 0 : 22 * direction;
  const exitOffset = prefersReducedMotion ? 0 : -22 * direction;

  return (
    <>
      <div
        className="group/media flex w-full flex-col overflow-hidden rounded-xl border border-border/75 bg-card/80 shadow-2xs transition-colors duration-150 hover:border-border"
        data-memo-preview="true"
      >
        <div
          className="relative flex w-full items-center justify-center overflow-hidden bg-muted/25"
          ref={stageRef}
          style={
            lockedStageHeight
              ? { minHeight: `${lockedStageHeight}px` }
              : undefined
          }
        >
          <AnimatePresence custom={direction} initial={false} mode="popLayout">
            <motion.div
              animate={{ opacity: 1, x: 0 }}
              className="flex w-full items-center justify-center"
              exit={{ opacity: 0, x: exitOffset }}
              initial={{ opacity: 0, x: slideOffset }}
              key={currentItem.url}
              transition={{
                duration: prefersReducedMotion ? 0.08 : 0.18,
                ease: SLIDE_TRANSITION_EASE,
              }}
            >
              <SlideMediaBody
                activeDimensions={activeDimensions}
                currentItem={currentItem}
                filename={filename}
                isMediaReady={isMediaReady}
                lockedStageHeight={lockedStageHeight}
                onOpenFullscreen={handleOpenFullscreen}
                onVideoError={handleVideoError}
                onVideoReady={handleVideoReady}
              />
            </motion.div>
          </AnimatePresence>

          {hasMultiple ? (
            <CarouselArrows onNext={handleNext} onPrev={handlePrev} />
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-border/65 border-t bg-muted/35 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
            {currentItem.kind === "image" ? (
              <ImageIcon className="size-3 shrink-0" />
            ) : (
              <Film className="size-3 shrink-0" />
            )}
            <span className="max-w-44 truncate font-medium text-foreground/85">
              {filename}
            </span>
            <span aria-hidden="true" className="text-muted-foreground/50">
              ·
            </span>
            <span className="truncate text-muted-foreground/80">{domain}</span>
          </div>

          {hasMultiple ? (
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1">
                {items.map((item, index) => (
                  <button
                    aria-label={`View media ${index + 1} of ${items.length}`}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-200 ease-out",
                      index === safeIndex
                        ? "w-4 bg-primary"
                        : "w-1.5 bg-muted-foreground/35 hover:bg-muted-foreground/60"
                    )}
                    data-slide-index={index}
                    key={item.url}
                    onClick={handleDotClick}
                    type="button"
                  />
                ))}
              </div>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {safeIndex + 1}/{items.length}
              </span>
            </div>
          ) : null}

          <div className="flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Copy media link"
                    className="size-6 text-muted-foreground transition-colors hover:text-foreground"
                    onClick={handleCopyLink}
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

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Download media"
                    className="size-6 text-muted-foreground transition-colors hover:text-foreground"
                    disabled={isDownloading}
                    onClick={handleDownload}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <Download className="size-3" />
              </TooltipTrigger>
              <TooltipContent>Download</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="View full screen"
                    className="size-6 text-muted-foreground transition-colors hover:text-foreground"
                    onClick={handleOpenFullscreen}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <Maximize2 className="size-3" />
              </TooltipTrigger>
              <TooltipContent>Full screen</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <a
                    aria-label="Open original in new tab"
                    className="inline-flex size-6 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    href={currentItem.url}
                    rel="noopener noreferrer"
                    target="_blank"
                  />
                }
              >
                <ArrowUpRight className="size-3" />
              </TooltipTrigger>
              <TooltipContent>Open original</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>

      <MediaFullscreenDialog
        activeDimensions={activeDimensions}
        currentItem={currentItem}
        filename={filename}
        hasMultiple={hasMultiple}
        isCopied={isCopied}
        isDownloading={isDownloading}
        itemCount={items.length}
        onCopyLink={handleCopyLink}
        onDialogKeyDown={handleDialogKeyDown}
        onDownload={handleDownload}
        onNext={handleNext}
        onOpenChange={setIsFullscreenOpen}
        onPrev={handlePrev}
        open={isFullscreenOpen}
        safeIndex={safeIndex}
      />
    </>
  );
}

export function MediaPreviewCard({
  url,
  kind,
  onError,
}: {
  kind: "image" | "video";
  onError?: (url: string) => void;
  url: string;
}) {
  const items = useMemo<MediaGalleryItem[]>(() => [{ kind, url }], [kind, url]);
  return <MediaPreviewGallery items={items} onError={onError} />;
}
