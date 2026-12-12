import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import { getMediaFilenameFromUrl } from "@kiroku/shared/utils/urls";
import { Button } from "@kiroku/ui/components/button";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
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
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Loader2,
  Maximize2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

interface PinterestPreviewCardProps {
  onMediaError?: (url: string) => void;
  preview: LinkPreviewItem;
}

interface ImageDimensions {
  height: number;
  width: number;
}

async function downloadPinterestImage(imageUrl: string, filename: string) {
  try {
    const response = await fetch(imageUrl);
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
    anchor.href = imageUrl;
    anchor.download = filename;
    anchor.rel = "noopener noreferrer";
    anchor.target = "_blank";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    toast.info("Opened image in a new tab to save");
  }
}

export function PinterestPreviewSkeleton() {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-border/60 bg-card/60">
      <Skeleton className="h-60 w-full rounded-none" />
      <div className="space-y-2 border-border/60 border-t p-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
  );
}

export function PinterestPreviewCard({
  preview,
  onMediaError,
}: PinterestPreviewCardProps) {
  const imageUrl = preview.image;
  const [dimensions, setDimensions] = useState<ImageDimensions | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!imageUrl) {
      return;
    }

    let cancelled = false;
    setDimensions(null);
    setImageFailed(false);

    const img = new Image();
    img.onload = () => {
      if (cancelled) {
        return;
      }
      setDimensions({
        width: img.naturalWidth || 736,
        height: img.naturalHeight || 920,
      });
    };
    img.onerror = () => {
      if (!cancelled) {
        setImageFailed(true);
        onMediaError?.(preview.url);
      }
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, onMediaError, preview.url]);

  const title = preview.title?.trim() || "Pinterest Pin";
  const filename = imageUrl
    ? getMediaFilenameFromUrl(imageUrl, "pinterest-pin.jpg")
    : "pinterest-pin";
  const subtitle = preview.siteName || "Pinterest";

  const handleCopyLink = useCallback(
    async (event: React.MouseEvent) => {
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

  const handleDownload = useCallback(
    async (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!imageUrl || isDownloading) {
        return;
      }
      setIsDownloading(true);
      try {
        await downloadPinterestImage(imageUrl, filename);
      } finally {
        setIsDownloading(false);
      }
    },
    [filename, imageUrl, isDownloading]
  );

  const handleOpenFullscreen = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    setIsFullscreenOpen(true);
  }, []);

  const showImageStage = Boolean(imageUrl) && !imageFailed;

  return (
    <>
      <div
        className="group/pin flex w-full flex-col overflow-hidden rounded-xl border border-border/75 bg-card/80 shadow-2xs transition-colors duration-150 hover:border-border"
        data-memo-preview="true"
      >
        {showImageStage ? (
          <div className="relative flex w-full items-center justify-center bg-muted/25">
            {dimensions && imageUrl ? (
              <button
                aria-label={`Enlarge ${title}`}
                className="flex w-full cursor-zoom-in items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={handleOpenFullscreen}
                type="button"
              >
                <img
                  alt={title}
                  className="mx-auto block h-auto max-h-[28rem] w-auto max-w-full object-contain"
                  height={dimensions.height}
                  loading="lazy"
                  src={imageUrl}
                  width={dimensions.width}
                />
              </button>
            ) : (
              <div className="relative flex h-60 w-full items-center justify-center">
                <Skeleton className="absolute inset-0 rounded-none" />
                <Loader2 className="relative z-10 size-5 animate-spin text-muted-foreground" />
              </div>
            )}
          </div>
        ) : null}

        <div className="space-y-1.5 border-border/65 border-t bg-muted/25 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="inline-block size-1.5 shrink-0 rounded-full bg-rose-600" />
              <span className="truncate font-medium">{subtitle}</span>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="Copy Pinterest link"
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

              {showImageStage ? (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-label="Download pin image"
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
                          aria-label="View pin image full screen"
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
                </>
              ) : null}

              <Tooltip>
                <TooltipTrigger
                  render={
                    <a
                      aria-label="Open on Pinterest"
                      className="inline-flex size-6 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      href={preview.url}
                      rel="noopener noreferrer"
                      target="_blank"
                    />
                  }
                >
                  <ArrowUpRight className="size-3" />
                </TooltipTrigger>
                <TooltipContent>Open on Pinterest</TooltipContent>
              </Tooltip>
            </div>
          </div>

          <a
            className="block space-y-1 text-left"
            href={preview.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {preview.title ? (
              <p className="line-clamp-2 font-medium text-[13.5px] text-foreground leading-snug hover:underline">
                {preview.title}
              </p>
            ) : null}
            {preview.description ? (
              <p className="line-clamp-3 text-muted-foreground text-xs leading-relaxed">
                {preview.description}
              </p>
            ) : null}
          </a>
        </div>
      </div>

      {showImageStage && imageUrl ? (
        <Dialog onOpenChange={setIsFullscreenOpen} open={isFullscreenOpen}>
          <DialogContent
            className="flex max-h-[94vh] w-[95vw] max-w-5xl flex-col gap-3 overflow-hidden border-border/80 bg-background/95 p-3 sm:p-4"
            showCloseButton
          >
            <div className="flex items-center justify-between gap-4 pr-8">
              <DialogTitle className="truncate font-medium text-sm">
                {title}
              </DialogTitle>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  onClick={handleCopyLink}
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
                  onClick={handleDownload}
                  size="xs"
                  type="button"
                  variant="outline"
                >
                  <Download className="size-3.5" />
                  <span>Download</span>
                </Button>
                <a
                  className="inline-flex h-6 items-center gap-1 rounded-xl border border-input bg-background px-2 font-medium text-xs transition-colors hover:bg-muted"
                  href={preview.url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ArrowUpRight className="size-3.5" />
                  <span>Open</span>
                </a>
              </div>
            </div>

            <div className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-muted/30">
              <img
                alt={title}
                className="mx-auto block h-auto max-h-[78vh] w-auto max-w-full object-contain"
                height={dimensions?.height ?? 920}
                src={imageUrl}
                width={dimensions?.width ?? 736}
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
