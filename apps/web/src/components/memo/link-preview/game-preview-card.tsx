import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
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
  Copy,
  Gamepad2,
  MessageSquare,
  Users,
} from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

const MAX_VISIBLE_GENRES = 3;

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return String(count);
}

function getMetacriticBadgeClass(score: number): string {
  if (score >= 75) {
    return "border-emerald-500/35 bg-emerald-500/15 text-emerald-500";
  }
  if (score >= 50) {
    return "border-amber-500/35 bg-amber-500/15 text-amber-500";
  }
  return "border-rose-500/35 bg-rose-500/15 text-rose-500";
}

function GameStatsRow({
  metacriticScore,
  platforms,
  playerCount,
  reviewCount,
}: {
  metacriticScore: number | null | undefined;
  platforms: string[];
  playerCount: number | null | undefined;
  reviewCount: number | null | undefined;
}) {
  const hasAny =
    Boolean(playerCount) ||
    Boolean(reviewCount) ||
    Boolean(metacriticScore) ||
    platforms.length > 0;
  if (!hasAny) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
      {playerCount ? (
        <span className="inline-flex items-center gap-1 font-medium text-emerald-500 tabular-nums">
          <Users className="size-3" />
          {formatCompactCount(playerCount)} playing
        </span>
      ) : null}

      {reviewCount ? (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <MessageSquare className="size-3" />
          {formatCompactCount(reviewCount)} reviews
        </span>
      ) : null}

      {metacriticScore ? (
        <span
          className={cn(
            "inline-flex items-center rounded border px-1.5 py-0.5 font-semibold text-[10.5px] tabular-nums",
            getMetacriticBadgeClass(metacriticScore)
          )}
        >
          MC {metacriticScore}
        </span>
      ) : null}

      {platforms.length > 0 ? (
        <span className="text-muted-foreground/85">
          {platforms.join(" · ")}
        </span>
      ) : null}
    </div>
  );
}

function GameGenresRow({ genres }: { genres: string[] }) {
  if (genres.length === 0) {
    return null;
  }
  const visible = genres.slice(0, MAX_VISIBLE_GENRES);
  const hidden = genres.slice(MAX_VISIBLE_GENRES);

  return (
    <div className="flex flex-wrap items-center gap-1 pt-0.5">
      {visible.map((genre) => (
        <span
          className="rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
          key={genre}
        >
          {genre}
        </span>
      ))}
      {hidden.length > 0 ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span className="cursor-default rounded-md border border-border/60 bg-muted/35 px-1.5 py-0.5 text-[10.5px] text-muted-foreground tabular-nums" />
            }
          >
            +{hidden.length}
          </TooltipTrigger>
          <TooltipContent>{hidden.join(", ")}</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

interface GamePreviewCardProps {
  imageReady: boolean;
  preview: LinkPreviewItem;
}

export function GamePreviewCard({ imageReady, preview }: GamePreviewCardProps) {
  const { richMeta } = preview;
  const [isCopied, setIsCopied] = useState(false);

  const title = preview.title?.trim() || preview.domain;
  const isSteam = richMeta?.source === "steam";
  const providerLabel = isSteam ? "Steam" : "Epic Games";
  const providerDotClass = isSteam ? "bg-sky-500" : "bg-slate-400";
  const studioLine = [richMeta?.developer, richMeta?.publisher]
    .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
    .join(" · ");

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

  const stopProp = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
  }, []);

  return (
    <div
      className="group/game flex flex-col gap-3 overflow-hidden rounded-xl border border-border/75 bg-card/85 p-2.5 shadow-2xs transition-colors duration-150 hover:border-border sm:flex-row sm:items-stretch"
      data-memo-preview="true"
    >
      <a
        className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/60 sm:aspect-auto sm:min-h-28 sm:w-52 sm:self-stretch"
        href={preview.url}
        onClick={stopProp}
        rel="noopener noreferrer"
        target="_blank"
      >
        {preview.image && imageReady ? (
          <img
            alt={title}
            className="size-full object-cover"
            height={100}
            loading="lazy"
            src={preview.image}
            width={176}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Gamepad2 className="size-8" />
          </div>
        )}
      </a>

      <div className="flex min-w-0 flex-1 flex-col justify-start gap-1.5 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className={cn(
                  "inline-block size-1.5 shrink-0 rounded-full",
                  providerDotClass
                )}
              />
              <span className="font-medium text-foreground/85">
                {providerLabel}
              </span>
              {richMeta?.releaseYear ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{richMeta.releaseYear}</span>
                </>
              ) : null}
              {richMeta?.discountPercent ? (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-[10px] text-emerald-500">
                  -{richMeta.discountPercent}%
                </span>
              ) : null}
              {richMeta?.priceFormatted ? (
                <span className="font-medium text-foreground/85">
                  {richMeta.priceFormatted}
                </span>
              ) : null}
            </div>

            <a
              className="mt-0.5 block truncate font-medium text-[14px] text-foreground leading-snug hover:underline"
              href={preview.url}
              onClick={stopProp}
              rel="noopener noreferrer"
              target="_blank"
            >
              {title}
            </a>

            {studioLine ? (
              <p className="truncate text-muted-foreground text-xs">
                {studioLine}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Copy link"
                    className="size-7 text-muted-foreground hover:text-foreground"
                    onClick={handleCopyUrl}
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
                    href={preview.url}
                    onClick={stopProp}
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

        <GameStatsRow
          metacriticScore={richMeta?.metacriticScore}
          platforms={richMeta?.platforms ?? []}
          playerCount={richMeta?.playerCount}
          reviewCount={richMeta?.reviewCount}
        />

        {preview.description ? (
          <p className="line-clamp-2 text-muted-foreground text-xs leading-relaxed">
            {preview.description}
          </p>
        ) : null}

        <GameGenresRow genres={richMeta?.genres ?? []} />
      </div>
    </div>
  );
}
