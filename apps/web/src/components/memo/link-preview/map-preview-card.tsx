import type { MapStyleId } from "@kiroku/shared/schemas/memo";
import {
  formatCoordinates,
  type MapLocationData,
} from "@kiroku/shared/utils/maps";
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
  AttributionControl,
  Map as MapLibreMap,
  type MapRef,
  Marker,
  NavigationControl,
} from "@vis.gl/react-maplibre";
import {
  ArrowUpRight,
  Check,
  Compass,
  Copy,
  LocateFixed,
  MapPin,
  Maximize2,
} from "lucide-react";
import { LngLatBounds } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useTheme } from "@/components/theme-provider";
import { resolveMapLibreStyle } from "@/lib/map-styles";
import { orpc } from "@/utils/orpc";

export interface MapPreviewEntry extends MapLocationData {
  originalUrl: string;
}

function stopPropagation(event: React.SyntheticEvent) {
  event.stopPropagation();
}

export function MapPreviewSkeleton({ keyId }: { keyId?: string }) {
  return (
    <div
      className="overflow-hidden rounded-xl border border-border/75 bg-card/70"
      data-memo-preview="true"
      key={keyId}
    >
      <Skeleton className="h-60 w-full rounded-none" />
      <div className="flex items-center justify-between gap-3 border-border/60 border-t px-3.5 py-2.5">
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-7 w-16 rounded-lg" />
      </div>
    </div>
  );
}

function getLocationDisplayTitle(entry: MapPreviewEntry): string {
  return (
    entry.label?.trim() || formatCoordinates(entry.latitude, entry.longitude)
  );
}

function getLocationTypeText(entry: MapPreviewEntry): string {
  return entry.hasMarker ? "Pinned place" : "Coordinates";
}

function MapMarkerPin({
  entry,
  index,
  isActive,
  showIndex,
  onSelect,
}: {
  entry: MapPreviewEntry;
  index: number;
  isActive: boolean;
  onSelect: (index: number) => void;
  showIndex: boolean;
}) {
  const handleMarkerClick = useCallback(
    (event: { originalEvent: MouseEvent }) => {
      event.originalEvent.stopPropagation();
      onSelect(index);
    },
    [index, onSelect]
  );

  if (entry.hasMarker) {
    return (
      <Marker
        anchor="bottom"
        latitude={entry.latitude}
        longitude={entry.longitude}
        onClick={handleMarkerClick}
      >
        <div
          className={cn(
            "flex cursor-pointer flex-col items-center transition-transform duration-150",
            isActive ? "z-10 scale-110" : "opacity-85 hover:scale-105"
          )}
          title={getLocationDisplayTitle(entry)}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-full border-2 border-background shadow-md",
              showIndex ? "size-7 font-semibold text-[11px]" : "size-7",
              isActive
                ? "bg-primary text-primary-foreground ring-4 ring-primary/25"
                : "bg-foreground text-background"
            )}
          >
            {showIndex ? index + 1 : <MapPin className="size-3.5" />}
          </span>
          <span
            className={cn(
              "-mt-1 size-2 rotate-45 border-background border-r-2 border-b-2",
              isActive ? "bg-primary" : "bg-foreground"
            )}
          />
        </div>
      </Marker>
    );
  }

  if (!isActive) {
    return null;
  }

  return (
    <Marker
      anchor="center"
      latitude={entry.latitude}
      longitude={entry.longitude}
      onClick={handleMarkerClick}
    >
      <span
        aria-hidden="true"
        className="flex size-5 items-center justify-center rounded-full border-2 border-primary bg-primary/20 shadow-xs"
      >
        <span className="size-1.5 rounded-full bg-primary" />
      </span>
    </Marker>
  );
}

function MapLocationSidebar({
  activeIndex,
  locations,
  onFitAll,
  onSelectIndex,
}: {
  activeIndex: number;
  locations: readonly MapPreviewEntry[];
  onFitAll: () => void;
  onSelectIndex: (index: number) => void;
}) {
  const handleItemClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      const raw = event.currentTarget.dataset.locationIndex;
      const idx = raw ? Number.parseInt(raw, 10) : Number.NaN;
      if (!Number.isNaN(idx)) {
        onSelectIndex(idx);
      }
    },
    [onSelectIndex]
  );

  const handleFitClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      onFitAll();
    },
    [onFitAll]
  );

  return (
    <aside
      aria-label="Map locations"
      className="flex max-h-56 flex-col border-border/70 border-t bg-muted/20 sm:h-72 sm:max-h-none sm:border-t-0 sm:border-l"
    >
      <div className="flex items-center justify-between gap-2 border-border/60 border-b px-3 py-2">
        <span className="font-medium text-muted-foreground text-xs">
          Locations ({locations.length})
        </span>
        <Button
          className="h-6 px-2 text-[11px]"
          onClick={handleFitClick}
          size="xs"
          type="button"
          variant="ghost"
        >
          <Maximize2 className="size-3" />
          <span>Fit all</span>
        </Button>
      </div>

      <div className="flex-1 divide-y divide-border/50 overflow-y-auto">
        {locations.map((entry, idx) => {
          const isActive = idx === activeIndex;
          const title = getLocationDisplayTitle(entry);
          return (
            <button
              aria-current={isActive ? "true" : undefined}
              className={cn(
                "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors",
                isActive
                  ? "bg-accent/70 text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
              data-location-index={idx}
              key={entry.originalUrl}
              onClick={handleItemClick}
              type="button"
            >
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full font-medium text-[11px] tabular-nums",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background text-muted-foreground"
                )}
              >
                {idx + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block font-medium text-foreground text-xs leading-snug">
                  {title}
                </span>
                <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                  {entry.hasMarker ? (
                    <MapPin className="size-2.5 shrink-0" />
                  ) : (
                    <LocateFixed className="size-2.5 shrink-0" />
                  )}
                  <span className="truncate">{entry.providerName}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

export const MapPreviewCard = memo(function MapPreviewCardInner({
  locations,
}: {
  locations: readonly MapPreviewEntry[];
}) {
  const mapRef = useRef<MapRef | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedType, setCopiedType] = useState<"coords" | "link" | null>(null);

  const { resolvedMode } = useTheme();
  const memoDefaultsQuery = useQuery({
    ...orpc.preferences.getMemoDefaults.queryOptions(),
    staleTime: 30_000,
  });

  const activeMapStyleId: MapStyleId =
    memoDefaultsQuery.data?.mapStyle ?? "osm";
  const resolvedMapStyle = useMemo(
    () => resolveMapLibreStyle(activeMapStyleId, resolvedMode),
    [activeMapStyleId, resolvedMode]
  );

  const safeIndex =
    locations.length > 0 ? Math.min(activeIndex, locations.length - 1) : 0;
  const active = locations[safeIndex];
  const hasMultiple = locations.length > 1;

  useEffect(() => {
    if (activeIndex !== safeIndex) {
      setActiveIndex(safeIndex);
    }
  }, [activeIndex, safeIndex]);

  const flyToLocation = useCallback((entry: MapPreviewEntry) => {
    mapRef.current?.flyTo({
      center: [entry.longitude, entry.latitude],
      zoom: entry.zoom ?? (entry.hasMarker ? 15 : 13),
      duration: 650,
      essential: true,
    });
  }, []);

  const handleSelectIndex = useCallback(
    (index: number) => {
      const target = locations[index];
      if (!target) {
        return;
      }
      setActiveIndex(index);
      flyToLocation(target);
    },
    [flyToLocation, locations]
  );

  const handleFitAll = useCallback(() => {
    if (locations.length === 0) {
      return;
    }
    if (locations.length === 1 && locations[0]) {
      flyToLocation(locations[0]);
      return;
    }
    const bounds = new LngLatBounds();
    for (const item of locations) {
      bounds.extend([item.longitude, item.latitude]);
    }
    mapRef.current?.fitBounds(bounds, {
      padding: 48,
      maxZoom: 15,
      duration: 700,
    });
  }, [flyToLocation, locations]);

  const handleCopyCoordinates = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (!active) {
        return;
      }
      try {
        await copyTextToClipboard(
          `${active.latitude}, ${active.longitude}`
        );
        setCopiedType("coords");
        toast.success("Coordinates copied");
        setTimeout(() => setCopiedType(null), 1600);
      } catch {
        toast.error("Failed to copy coordinates");
      }
    },
    [active]
  );

  const handleCopyUrl = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (!active) {
        return;
      }
      try {
        await copyTextToClipboard(active.originalUrl);
        setCopiedType("link");
        toast.success("Map link copied");
        setTimeout(() => setCopiedType(null), 1600);
      } catch {
        toast.error("Failed to copy link");
      }
    },
    [active]
  );

  const initialViewState = useMemo(() => {
    const focus = active ?? locations[0];
    return {
      latitude: focus?.latitude ?? 0,
      longitude: focus?.longitude ?? 0,
      zoom: focus?.zoom ?? (focus?.hasMarker ? 15 : 13),
    };
  }, [active, locations]);

  if (!active) {
    return null;
  }

  const displayTitle = getLocationDisplayTitle(active);
  const coordsLabel = formatCoordinates(active.latitude, active.longitude);

  return (
    <div
      className="group/preview overflow-hidden rounded-xl border border-border/75 bg-card/85 shadow-2xs transition-colors hover:border-border"
      data-memo-preview="true"
    >
      <div
        className={cn(
          "grid grid-cols-1",
          hasMultiple ? "sm:grid-cols-[minmax(0,1fr)_216px]" : undefined
        )}
      >
        <div
          className={cn(
            "relative w-full overflow-hidden bg-muted/30",
            hasMultiple ? "h-60 sm:h-72" : "h-64"
          )}
        >
          <MapLibreMap
            attributionControl={false}
            initialViewState={initialViewState}
            key={activeMapStyleId}
            mapStyle={resolvedMapStyle}
            ref={mapRef}
            style={{ width: "100%", height: "100%" }}
          >
            <NavigationControl position="top-right" showCompass showZoom />
            <AttributionControl compact position="bottom-right" />
            {locations.map((entry, idx) => (
              <MapMarkerPin
                entry={entry}
                index={idx}
                isActive={idx === safeIndex}
                key={entry.originalUrl}
                onSelect={handleSelectIndex}
                showIndex={hasMultiple}
              />
            ))}
          </MapLibreMap>
        </div>

        {hasMultiple ? (
          <MapLocationSidebar
            activeIndex={safeIndex}
            locations={locations}
            onFitAll={handleFitAll}
            onSelectIndex={handleSelectIndex}
          />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-border/65 border-t bg-card/90 px-3.5 py-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            {active.hasMarker ? (
              <MapPin className="size-3.5 shrink-0 text-primary" />
            ) : (
              <Compass className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <p className="truncate font-medium text-[13px] text-foreground">
              {displayTitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span>{active.providerName}</span>
            <span aria-hidden="true">·</span>
            <span>{getLocationTypeText(active)}</span>
            <span aria-hidden="true">·</span>
            <button
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono transition-colors hover:bg-muted hover:text-foreground"
              onClick={handleCopyCoordinates}
              title="Copy latitude, longitude"
              type="button"
            >
              <span>{coordsLabel}</span>
              {copiedType === "coords" ? (
                <Check className="size-2.5 text-primary" />
              ) : null}
            </button>
          </div>

          {active.address ? (
            <p className="truncate text-[11px] text-muted-foreground/85">
              {active.address}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Copy map link"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={handleCopyUrl}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              {copiedType === "link" ? (
                <Check className="size-3.5 text-primary" />
              ) : (
                <Copy className="size-3.5" />
              )}
            </TooltipTrigger>
            <TooltipContent>Copy map link</TooltipContent>
          </Tooltip>

          <Button
            className="h-7 gap-1 px-2.5 text-xs"
            render={
              <a
                href={active.originalUrl}
                onClick={stopPropagation}
                rel="noopener noreferrer"
                target="_blank"
              />
            }
            size="xs"
            variant="outline"
          >
            <span>Open</span>
            <ArrowUpRight className="size-3" />
          </Button>
        </div>
      </div>
    </div>
  );
});
