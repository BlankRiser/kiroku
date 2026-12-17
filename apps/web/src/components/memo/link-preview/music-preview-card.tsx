import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import type { MusicPreviewKind } from "@kiroku/shared/utils/commerce";
import { formatMusicDuration } from "@kiroku/shared/utils/music";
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
  Disc3,
  Pause,
  Play,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

let activeAudioElement: HTMLAudioElement | null = null;

function getProviderStyle(siteName: string | null, domain: string) {
  const lower = (siteName || domain).toLowerCase();
  if (lower.includes("spotify")) {
    return { dotClass: "bg-emerald-500", label: "Spotify" };
  }
  if (lower.includes("apple")) {
    return { dotClass: "bg-rose-500", label: "Apple Music" };
  }
  if (lower.includes("deezer")) {
    return { dotClass: "bg-violet-500", label: "Deezer" };
  }
  if (lower.includes("soundcloud")) {
    return { dotClass: "bg-orange-500", label: "SoundCloud" };
  }
  if (lower.includes("bandcamp")) {
    return { dotClass: "bg-cyan-500", label: "Bandcamp" };
  }
  if (lower.includes("tidal")) {
    return { dotClass: "bg-sky-500", label: "Tidal" };
  }
  return { dotClass: "bg-primary", label: siteName || domain };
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

function MusicArtwork({
  canPlay,
  image,
  imageReady,
  isPlaying,
  onTogglePlay,
  title,
}: {
  canPlay: boolean;
  image: string | null;
  imageReady: boolean;
  isPlaying: boolean;
  onTogglePlay: (event: React.MouseEvent) => void;
  title: string;
}) {
  return (
    <div className="relative size-20 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/60 sm:size-22">
      {image && imageReady ? (
        <img
          alt={title}
          className="size-full object-cover"
          height={88}
          loading="lazy"
          src={image}
          width={88}
        />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <Disc3
            className={cn("size-7", isPlaying && "animate-spin text-primary")}
          />
        </div>
      )}

      {canPlay ? (
        <button
          aria-label={isPlaying ? `Pause ${title}` : `Play ${title} preview`}
          className={cn(
            "absolute inset-0 flex cursor-pointer items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isPlaying
              ? "bg-black/40 opacity-100"
              : "bg-black/25 opacity-90 hover:bg-black/45 hover:opacity-100"
          )}
          onClick={onTogglePlay}
          type="button"
        >
          <span className="flex size-9 items-center justify-center rounded-full border border-white/25 bg-black/75 text-white shadow-md backdrop-blur-xs transition-transform duration-150 hover:scale-105">
            {isPlaying ? (
              <Pause className="size-4 fill-current" />
            ) : (
              <Play className="ml-0.5 size-4 fill-current" />
            )}
          </span>
        </button>
      ) : null}
    </div>
  );
}

function MusicProgressBar({
  currentTime,
  effectiveClipDuration,
  isPlaying,
  onSeek,
  onStopPropagation,
  onTogglePlay,
}: {
  currentTime: number;
  effectiveClipDuration: number;
  isPlaying: boolean;
  onSeek: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onStopPropagation: (event: React.MouseEvent) => void;
  onTogglePlay: (event: React.MouseEvent) => void;
}) {
  const progressPercent =
    effectiveClipDuration > 0
      ? Math.min(100, (currentTime / effectiveClipDuration) * 100)
      : 0;

  return (
    <div className="flex items-center gap-2 pt-0.5">
      <button
        aria-label={isPlaying ? "Pause preview" : "Play preview"}
        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary/12 text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onTogglePlay}
        type="button"
      >
        {isPlaying ? (
          <Pause className="size-3 fill-current" />
        ) : (
          <Play className="ml-0.5 size-3 fill-current" />
        )}
      </button>

      <div className="relative flex flex-1 items-center">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-100"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <input
          aria-label="Seek audio preview"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          max={effectiveClipDuration}
          min={0}
          onChange={onSeek}
          onClick={onStopPropagation}
          step={0.1}
          type="range"
          value={currentTime}
        />
      </div>

      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-muted-foreground tabular-nums">
        {isPlaying ? <Volume2 className="size-3 text-primary" /> : null}
        {formatMusicDuration(currentTime)} /{" "}
        {formatMusicDuration(effectiveClipDuration)}
      </span>
    </div>
  );
}

interface MusicPreviewCardProps {
  imageReady: boolean;
  preview: LinkPreviewItem;
}

export function MusicPreviewCard({
  imageReady,
  preview,
}: MusicPreviewCardProps) {
  const { richMeta } = preview;
  const audioUrl = richMeta?.audioUrl ?? null;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasAudioError, setHasAudioError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [clipDuration, setClipDuration] = useState(0);
  const [isCopied, setIsCopied] = useState(false);

  const title = preview.title?.trim() || preview.domain;
  const provider = useMemo(
    () => getProviderStyle(preview.siteName, preview.domain),
    [preview.domain, preview.siteName]
  );

  const subtitle = useMemo(() => {
    const parts: string[] = [];
    if (richMeta?.artist) {
      parts.push(richMeta.artist);
    }
    if (richMeta?.album && richMeta.album !== richMeta.artist) {
      parts.push(richMeta.album);
    }
    if (parts.length > 0) {
      return parts.join(" · ");
    }
    return preview.description?.trim() || null;
  }, [preview.description, richMeta?.album, richMeta?.artist]);

  const releaseYear = richMeta?.releaseDate?.slice(0, 4) ?? null;
  const kindLabel = getMusicKindLabel(richMeta?.musicKind);
  const canPlay = Boolean(audioUrl) && !hasAudioError;
  const effectiveClipDuration = clipDuration > 0 ? clipDuration : 30;

  useEffect(() => {
    if (!audioUrl) {
      return;
    }
    setIsPlaying(false);
    setHasAudioError(false);
    setCurrentTime(0);
    setClipDuration(0);
  }, [audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio && activeAudioElement === audio) {
        activeAudioElement = null;
      }
      audio?.pause();
    };
  }, []);

  const handleTogglePlay = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const audio = audioRef.current;
      if (!(audio && canPlay)) {
        return;
      }

      if (!audio.paused) {
        audio.pause();
        return;
      }

      if (activeAudioElement && activeAudioElement !== audio) {
        activeAudioElement.pause();
      }
      activeAudioElement = audio;

      try {
        await audio.play();
      } catch {
        setHasAudioError(true);
        setIsPlaying(false);
      }
    },
    [canPlay]
  );

  const handleSeek = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      event.stopPropagation();
      const audio = audioRef.current;
      if (!audio) {
        return;
      }
      const nextTime = Number(event.target.value);
      if (Number.isFinite(nextTime)) {
        audio.currentTime = nextTime;
        setCurrentTime(nextTime);
      }
    },
    []
  );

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

  const handleAudioEnded = useCallback(() => {
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const handleAudioError = useCallback(() => {
    setHasAudioError(true);
    setIsPlaying(false);
  }, []);

  const handleAudioLoadedMetadata = useCallback(
    (event: React.SyntheticEvent<HTMLAudioElement>) => {
      const { duration } = event.currentTarget;
      if (Number.isFinite(duration) && duration > 0) {
        setClipDuration(duration);
      }
    },
    []
  );

  const handleAudioPause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const handleAudioPlay = useCallback(() => {
    setIsPlaying(true);
  }, []);

  const handleAudioTimeUpdate = useCallback(
    (event: React.SyntheticEvent<HTMLAudioElement>) => {
      setCurrentTime(event.currentTarget.currentTime);
    },
    []
  );

  return (
    <div
      className="group/music relative flex items-stretch gap-3 overflow-hidden rounded-xl border border-border/75 bg-card/85 p-2.5 shadow-2xs transition-colors duration-150 hover:border-border"
      data-memo-preview="true"
    >
      {audioUrl ? (
        // biome-ignore lint/a11y/useMediaCaption: 30-second music preview clips do not have captions
        <audio
          onEnded={handleAudioEnded}
          onError={handleAudioError}
          onLoadedMetadata={handleAudioLoadedMetadata}
          onPause={handleAudioPause}
          onPlay={handleAudioPlay}
          onTimeUpdate={handleAudioTimeUpdate}
          preload="none"
          ref={audioRef}
          src={audioUrl}
        />
      ) : null}

      <MusicArtwork
        canPlay={canPlay}
        image={preview.image}
        imageReady={imageReady}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        title={title}
      />

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className={cn(
                  "inline-block size-1.5 shrink-0 rounded-full",
                  provider.dotClass
                )}
              />
              <span className="font-medium text-foreground/80">
                {provider.label}
              </span>
              <span aria-hidden="true">·</span>
              <span>{kindLabel}</span>
              {releaseYear ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{releaseYear}</span>
                </>
              ) : null}
              {richMeta?.durationSeconds ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatMusicDuration(richMeta.durationSeconds)}
                  </span>
                </>
              ) : null}
            </div>

            <a
              className="mt-0.5 block truncate font-medium text-[13.5px] text-foreground leading-snug hover:underline"
              href={preview.url}
              onClick={stopProp}
              rel="noopener noreferrer"
              target="_blank"
            >
              {title}
            </a>

            {subtitle ? (
              <p className="truncate text-muted-foreground text-xs leading-snug">
                {subtitle}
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
                    aria-label={`Open in ${provider.label}`}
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
              <TooltipContent>Open in {provider.label}</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {canPlay ? (
          <MusicProgressBar
            currentTime={currentTime}
            effectiveClipDuration={effectiveClipDuration}
            isPlaying={isPlaying}
            onSeek={handleSeek}
            onStopPropagation={stopProp}
            onTogglePlay={handleTogglePlay}
          />
        ) : null}
      </div>
    </div>
  );
}
