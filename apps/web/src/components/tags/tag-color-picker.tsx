import {
  getTagHexColor,
  type TAG_COLOR_IDS,
  TAG_COLORS,
  TAG_SWATCH_HEXES,
  type TagColor,
} from "@kiroku/shared/constants/tags";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerContent,
  ColorPickerEyeDropper,
  ColorPickerFields,
  ColorPickerPanel,
  ColorPickerSlider,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerTrigger,
} from "@kiroku/ui/components/reui/color-picker";
import { cn } from "@kiroku/ui/lib/utils";
import { SlidersHorizontal } from "lucide-react";
import { useCallback, useMemo } from "react";

interface TagColorSelectorProps {
  inline?: boolean;
  onChange: (color: TagColor) => void;
  value: TagColor;
}

const HEX_TO_PRESET = new Map<string, (typeof TAG_COLOR_IDS)[number]>(
  TAG_COLORS.map((preset) => [preset.hex.toLowerCase(), preset.id])
);

function normalizeSelectedColor(nextHex: string | null): TagColor {
  if (!nextHex) {
    return "sage";
  }
  const lower = nextHex.toLowerCase();
  const preset = HEX_TO_PRESET.get(lower);
  if (preset) {
    return preset;
  }
  return nextHex as `#${string}`;
}

export function TagColorSelector({
  value,
  onChange,
  inline = false,
}: TagColorSelectorProps) {
  const hexValue = useMemo(() => getTagHexColor(value), [value]);

  const handlePickerChange = useCallback(
    (next: string | null) => {
      onChange(normalizeSelectedColor(next));
    },
    [onChange]
  );

  const handlePresetClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { colorId } = event.currentTarget.dataset;
      if (colorId) {
        onChange(colorId as TagColor);
      }
    },
    [onChange]
  );

  if (inline) {
    return (
      <ColorPicker
        format="hex"
        onValueChange={handlePickerChange}
        swatches={TAG_SWATCH_HEXES}
        value={hexValue}
      >
        <ColorPickerPanel className="gap-2.5">
          <ColorPickerArea className="h-32" />
          <div className="flex items-center gap-2">
            <ColorPickerEyeDropper />
            <ColorPickerSlider channel="hue" className="flex-1" />
          </div>
          <ColorPickerFields formats={["hex", "oklch", "hsl"]} />
          <ColorPickerSwatches colors={TAG_SWATCH_HEXES} shape="circle" />
        </ColorPickerPanel>
      </ColorPicker>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {TAG_COLORS.map((preset) => {
            const isSelected =
              value === preset.id ||
              hexValue.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                aria-label={`Select ${preset.label} color`}
                aria-pressed={isSelected}
                className={cn(
                  "size-4.5 rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                  isSelected
                    ? "scale-110 ring-2 ring-foreground/60 ring-offset-2 ring-offset-card"
                    : undefined
                )}
                data-color-id={preset.id}
                key={preset.id}
                onClick={handlePresetClick}
                style={{ backgroundColor: preset.hex }}
                title={preset.label}
                type="button"
              />
            );
          })}
        </div>

        <ColorPicker
          format="hex"
          onValueChange={handlePickerChange}
          swatches={TAG_SWATCH_HEXES}
          value={hexValue}
        >
          <ColorPickerTrigger
            aria-label="Open custom color picker"
            className="h-7 gap-1.5 rounded-xl px-2 text-xs"
            size="xs"
            variant="outline"
          >
            <ColorPickerSwatch color={hexValue} shape="circle" />
            <SlidersHorizontal className="size-3 text-muted-foreground" />
          </ColorPickerTrigger>
          <ColorPickerContent align="start" side="right">
            <ColorPickerPanel>
              <ColorPickerArea />
              <div className="flex items-center gap-2">
                <ColorPickerEyeDropper />
                <ColorPickerSlider channel="hue" className="flex-1" />
              </div>
              <ColorPickerFields formats={["hex", "oklch", "hsl"]} />
              <ColorPickerSwatches colors={TAG_SWATCH_HEXES} shape="circle" />
            </ColorPickerPanel>
          </ColorPickerContent>
        </ColorPicker>
      </div>
    </div>
  );
}
