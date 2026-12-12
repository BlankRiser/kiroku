import type { MapStyleId } from "@kiroku/shared/schemas/memo";
import type { StyleSpecification } from "maplibre-gl";

export interface MapStylePreset {
  description: string;
  id: MapStyleId;
  isDefault: boolean;
  label: string;
  shortLabel: string;
}

export const MAP_STYLE_PRESETS: readonly MapStylePreset[] = [
  {
    id: "osm",
    label: "OpenStreetMap",
    shortLabel: "OSM",
    isDefault: true,
    description:
      "Classic OpenStreetMap street tiles with dense neighborhood shops, footpaths, house numbers, and landmark detail.",
  },
  {
    id: "versatiles",
    label: "VersaTiles",
    shortLabel: "VersaTiles",
    isDefault: false,
    description:
      "Detailed vector street tiles showing shops, cafés, parks, buildings, and amenities from zoom 14. Auto-adapts to light and dark mode.",
  },
  {
    id: "liberty",
    label: "OpenFreeMap Liberty",
    shortLabel: "Liberty",
    isDefault: false,
    description:
      "Minimal OpenFreeMap street vector style emphasizing roads, parks, and major places.",
  },
];

const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm",
    },
  ],
};

export function resolveMapLibreStyle(
  styleId: MapStyleId,
  resolvedMode: "light" | "dark"
): string | StyleSpecification {
  if (styleId === "osm") {
    return OSM_RASTER_STYLE;
  }
  if (styleId === "liberty") {
    return "https://tiles.openfreemap.org/styles/liberty";
  }
  return resolvedMode === "dark"
    ? "https://tiles.versatiles.org/assets/styles/eclipse/style.json"
    : "https://tiles.versatiles.org/assets/styles/colorful/style.json";
}
