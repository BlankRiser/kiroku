import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { cn } from "@kiroku/ui/lib/utils";
import { ArrowUpRight, Check, Copy, Play, Tv, Video } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

interface VideoEmbedPreviewCardProps {
  embedUrl: string;
  preview?: LinkPreviewItem;
  provider: "vimeo" | "twitch";
  providerLabel: string;
  url: string;
}

export function VideoEmbedPreviewCard({
  embedUrl,
  preview,
  provider,
  providerLabel,
  url,
}: VideoEmbedPreviewCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const isTwitch = provider === "twitch";
  const title = preview?.title?.trim() || providerLabel;
  const thumbnailUrl = preview?.image ?? null;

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
      <div className="relative aspect-video w-full overflow-hidden bg-black/90">
        {isPlaying ? (
          <iframe
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            className="h-full w-full border-0"
            src={embedUrl}
            title={title}
          />
        ) : (
          <button
            aria-label={`Play ${title}`}
            className="group/vid relative block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={handlePlay}
            type="button"
          >
            {thumbnailUrl ? (
              <img
                alt={title}
                className="h-full w-full object-cover transition-transform duration-200 group-hover/vid:scale-[1.015]"
                height={360}
                loading="lazy"
                src={thumbnailUrl}
                width={640}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-muted/20 text-white/60">
                {isTwitch ? (
                  <Tv className="size-10" />
                ) : (
                  <Video className="size-10" />
                )}
              </div>
            )}
            <div className="absolute inset-0 bg-black/25 transition-colors duration-150 group-hover/vid:bg-black/35" />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span
                className={cn(
                  "flex size-12 items-center justify-center rounded-full border border-white/25 bg-black/75 text-white shadow-lg backdrop-blur-xs transition-transform duration-150 group-hover/vid:scale-105",
                  isTwitch
                    ? "group-hover/vid:bg-purple-600"
                    : "group-hover/vid:bg-sky-500"
                )}
              >
                <Play className="ml-0.5 size-5 fill-current" />
              </span>
            </span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-border/65 border-t bg-muted/35 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className={cn(
                "inline-block size-1.5 shrink-0 rounded-full",
                isTwitch ? "bg-purple-500" : "bg-sky-500"
              )}
            />
            <span className="font-medium">{providerLabel}</span>
          </div>
          {preview?.title ? (
            <p className="truncate font-medium text-[13px] text-foreground leading-snug">
              {title}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={`Copy ${providerLabel} link`}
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
                  aria-label={`Open on ${providerLabel}`}
                  className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  href={url}
                  rel="noopener noreferrer"
                  target="_blank"
                />
              }
            >
              <ArrowUpRight className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>Open on {providerLabel}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}
