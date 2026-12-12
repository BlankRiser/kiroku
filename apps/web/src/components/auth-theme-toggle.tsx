import { Button } from "@kiroku/ui/components/button";
import { Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme-provider";

export function AuthThemeToggle() {
  const { resolvedMode, setMode } = useTheme();
  const nextMode = resolvedMode === "light" ? "dark" : "light";

  return (
    <Button
      aria-label={`Switch to ${nextMode} mode`}
      className="rounded-full"
      onClick={() => setMode(nextMode)}
      size="icon"
      variant="ghost"
    >
      {resolvedMode === "light" ? (
        <Moon aria-hidden="true" className="size-4" />
      ) : (
        <Sun aria-hidden="true" className="size-4" />
      )}
    </Button>
  );
}
