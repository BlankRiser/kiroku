import { Button } from "@kiroku/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kiroku/ui/components/dropdown-menu";
import { COLOR_MODES, type ColorMode, isColorMode } from "@kiroku/ui/lib/theme";
import { Link } from "@tanstack/react-router";
import { Monitor, Moon, Palette, Sun } from "lucide-react";
import { useCallback } from "react";

import { useTheme } from "@/components/theme-provider";

function ModeIcon({ modeId }: { modeId: ColorMode }) {
  if (modeId === "light") {
    return <Sun className="size-4" />;
  }
  if (modeId === "dark") {
    return <Moon className="size-4" />;
  }
  return <Monitor className="size-4" />;
}

export function ModeToggle() {
  const { mode, setMode } = useTheme();

  const handleModeChange = useCallback(
    (value: string) => {
      if (isColorMode(value)) {
        setMode(value);
      }
    },
    [setMode]
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon" variant="outline" />}>
        <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
        <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        <span className="sr-only">Toggle appearance mode</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Appearance mode</DropdownMenuLabel>
          <DropdownMenuRadioGroup onValueChange={handleModeChange} value={mode}>
            {COLOR_MODES.map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id}>
                <ModeIcon modeId={item.id} />
                <span>{item.label}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link to="/appearance" />}>
          <Palette className="size-4" />
          <span>Themes &amp; appearance</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
