import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import type { YouTubeVideoInfo } from "@kiroku/shared/utils/urls";
import { Button } from "@kiroku/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { cn } from "@kiroku/ui/lib/utils";
import { ArrowUpRight, Check, Copy, Play } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

interface YouTubePreviewCardProps {
  info: YouTubeVideoInfo;
  preview?: LinkPreviewItem;
  url: string;
}

export function YouTubePreviewCard({
  url,
  info,
  preview,
}: YouTubePreviewCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [thumbSrc, setThumbSrc] = useState(info.thumbnailUrl);
  const [isCopied, setIsCopied] = useState(false);

  const videoTitle = preview?.title?.trim() || "YouTube video";

  useEffect(() => {
    let cancelled = false;
    setThumbSrc(info.thumbnailUrl);

    const img = new Image();
    img.onload = () => {
      if (cancelled) {
        return;
      }
      // YouTube returns a 120x90 grey placeholder when maxresdefault does not exist
      if (img.naturalWidth <= 120) {
        setThumbSrc(info.fallbackThumbnailUrl);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setThumbSrc(info.fallbackThumbnailUrl);
      }
    };
    img.src = info.thumbnailUrl;

    return () => {
      cancelled = true;
    };
  }, [info.fallbackThumbnailUrl, info.thumbnailUrl]);

  const handlePlay = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    setIsPlaying(true);
  }, []);

  const handleCopyLink = useCallback(
    async (event: React.MouseEvent) => {
      event.stopPropagation();
      try {
        await copyTextToClipboard(url);
        setIsCopied(true);
        toast.success("Link copied");
        setTimeout(() => setIsCopied(false), 1600);
      } catch {
        toast.error("Failed to copy link");
      }
    },
    [url]
  );

  return (
    <div
      className="w-full overflow-hidden rounded-xl border border-border/75 bg-card/80 shadow-2xs transition-colors duration-150 hover:border-border"
      data-memo-preview="true"
    >
      <div
        className={cn(
          "relative w-full overflow-hidden bg-black/90",
          info.isShort ? "flex justify-center" : "aspect-video"
        )}
      >
        <div
          className={cn(
            "relative h-full w-full",
            info.isShort ? "aspect-[9/16] max-h-[28rem] max-w-[18rem]" : ""
          )}
        >
          {isPlaying ? (
            <iframe
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="h-full w-full border-0"
              src={info.embedUrl}
              title={videoTitle}
            />
          ) : (
            <button
              aria-label={`Play ${videoTitle}`}
              className="group/yt relative block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={handlePlay}
              type="button"
            >
              <img
                alt={videoTitle}
                className="h-full w-full object-cover transition-transform duration-200 group-hover/yt:scale-[1.015]"
                height={info.isShort ? 640 : 360}
                loading="lazy"
                src={thumbSrc}
                width={info.isShort ? 360 : 640}
              />
              <div className="absolute inset-0 bg-black/20 transition-colors duration-150 group-hover/yt:bg-black/30" />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex size-12 items-center justify-center rounded-full border border-white/25 bg-black/75 text-white shadow-lg backdrop-blur-xs transition-transform duration-150 group-hover/yt:scale-105 group-hover/yt:bg-red-600">
                  <Play className="ml-0.5 size-5 fill-current" />
                </span>
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-border/65 border-t bg-muted/35 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="inline-block size-1.5 shrink-0 rounded-full bg-red-500" />
            <span className="font-medium">
              {info.isShort ? "YouTube Shorts" : "YouTube"}
            </span>
          </div>
          {preview?.title ? (
            <p className="truncate font-medium text-[13px] text-foreground leading-snug">
              {videoTitle}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Copy YouTube link"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={handleCopyLink}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              {isCopied ? (
                <Check className="size-3.5 text-primary" />
              ) : (
                <Copy className="size-3.5" />
              )}
            </TooltipTrigger>
            <TooltipContent>Copy link</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <a
                  aria-label="Open video on YouTube"
                  className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  href={url}
                  rel="noopener noreferrer"
                  target="_blank"
                />
              }
            >
              <ArrowUpRight className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>Open on YouTube</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}
