import type { LinkPreviewItem } from "@kiroku/shared/schemas/memo";
import {
  decodeHtmlEntities,
  extractUrlsFromMarkdown,
  getDomainFromUrl,
} from "@kiroku/shared/utils/urls";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Globe } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";

import { orpc } from "@/utils/orpc";

export function normalizePreviewUrlKey(rawUrl: string): string {
  try {
    return new URL(rawUrl).toString();
  } catch {
    return rawUrl;
  }
}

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

export function useResolvedLinkPreviews(content: string) {
  const urls = useMemo(() => extractUrlsFromMarkdown(content), [content]);

  const previewQuery = useQuery({
    ...orpc.linkPreviews.resolve.queryOptions({
      input: { urls },
    }),
    enabled: urls.length > 0,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const previews = useMemo(() => {
    const items = previewQuery.data ?? [];
    return items
      .filter(
        (item) => item.status === "ok" && (item.title || item.description)
      )
      .map((item) => ({
        ...item,
        title: item.title ? decodeHtmlEntities(item.title) : null,
        description: item.description
          ? decodeHtmlEntities(item.description)
          : null,
        siteName: item.siteName ? decodeHtmlEntities(item.siteName) : null,
      }));
  }, [previewQuery.data]);

  const resolvedUrlSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of previews) {
      set.add(normalizePreviewUrlKey(item.url));
    }
    return set;
  }, [previews]);

  const isLoading =
    previewQuery.fetchStatus === "fetching" && !previewQuery.data;

  return {
    urls,
    previews,
    resolvedUrlSet,
    isLoading,
  };
}

function LinkPreviewCard({ preview }: { preview: LinkPreviewItem }) {
  const faviconReady = useVerifiedImageSrc(preview.favicon);
  const imageReady = useVerifiedImageSrc(preview.image);

  const stopPropagation = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
  }, []);

  const publisher =
    preview.siteName || preview.domain || getDomainFromUrl(preview.url);

  return (
    <a
      className="group/preview flex items-stretch justify-between gap-3.5 overflow-hidden rounded-xl border border-border/75 bg-card/70 p-3 text-left transition-colors duration-150 hover:border-ring/50 hover:bg-card"
      href={preview.url}
      onClick={stopPropagation}
      rel="noopener noreferrer"
      target="_blank"
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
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
          <ArrowUpRight className="ml-auto size-3 shrink-0 opacity-0 transition-opacity duration-150 group-hover/preview:opacity-100" />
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
  );
}

export function LinkPreviewListView({
  urls,
  previews,
  isLoading,
}: {
  isLoading: boolean;
  previews: readonly LinkPreviewItem[];
  urls: readonly string[];
}) {
  if (urls.length === 0) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {urls.map((url) => (
          <div
            className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/50 p-3"
            key={url}
          >
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="hidden h-16 w-24 rounded-lg sm:block" />
          </div>
        ))}
      </div>
    );
  }

  if (previews.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {previews.map((preview) => (
        <LinkPreviewCard key={preview.url} preview={preview} />
      ))}
    </div>
  );
}

export const LinkPreviewList = memo(function LinkPreviewListInner({
  content,
}: {
  content: string;
}) {
  const { urls, previews, isLoading } = useResolvedLinkPreviews(content);
  return (
    <LinkPreviewListView
      isLoading={isLoading}
      previews={previews}
      urls={urls}
    />
  );
});
