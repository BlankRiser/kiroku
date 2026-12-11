import {
  COLOR_MODES,
  type ColorMode,
  isColorMode,
  isKirokuTheme,
  KIROKU_THEMES,
} from "@kiroku/ui/lib/theme";
import { cn } from "@kiroku/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { type ChangeEvent, useCallback } from "react";

import { useTheme } from "@/components/theme-provider";

function ModeIcon({ modeId }: { modeId: ColorMode }) {
  if (modeId === "light") {
    return <Sun className="size-4 shrink-0" />;
  }
  if (modeId === "dark") {
    return <Moon className="size-4 shrink-0" />;
  }
  return <Monitor className="size-4 shrink-0" />;
}

function SyncStatus({
  isSyncedWithAccount,
  isSaving,
}: {
  isSyncedWithAccount: boolean;
  isSaving: boolean;
}) {
  if (isSyncedWithAccount) {
    return (
      <span>
        {isSaving ? "Saving to your account..." : "Saved to your account"}
      </span>
    );
  }

  return (
    <>
      Saved locally ·{" "}
      <Link
        className="font-medium text-primary underline-offset-4 hover:underline"
        to="/login"
      >
        Sign in to sync per user
      </Link>
    </>
  );
}

export function AppearanceSelector({
  headingLevel = "h1",
}: {
  headingLevel?: "h1" | "h2";
} = {}) {
  const {
    theme,
    mode,
    resolvedMode,
    setTheme,
    setMode,
    isSaving,
    isSyncedWithAccount,
  } = useTheme();

  const handleThemeChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const nextTheme = event.currentTarget.value;
      if (isKirokuTheme(nextTheme)) {
        setTheme(nextTheme);
      }
    },
    [setTheme]
  );

  const handleModeChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const nextMode = event.currentTarget.value;
      if (isColorMode(nextMode)) {
        setMode(nextMode);
      }
    },
    [setMode]
  );

  const activeThemeDefinition =
    KIROKU_THEMES.find((item) => item.id === theme) ?? KIROKU_THEMES[0];

  return (
    <section aria-labelledby="appearance-heading" className="space-y-6">
      <div className="space-y-1">
        {headingLevel === "h1" ? (
          <h1
            className="font-heading font-semibold text-2xl text-foreground tracking-tight"
            id="appearance-heading"
          >
            Appearance
          </h1>
        ) : (
          <h2
            className="font-heading font-semibold text-foreground text-lg tracking-tight"
            id="appearance-heading"
          >
            Appearance
          </h2>
        )}
        <p className="text-muted-foreground text-sm">
          Choose a theme and color mode for your Kiroku workspace.
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="sr-only">Theme palette</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {KIROKU_THEMES.map((item) => {
            const isSelected = theme === item.id;
            return (
              <label
                className={cn(
                  "group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition-all has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/30",
                  isSelected
                    ? "border-primary ring-2 ring-primary/30"
                    : "hover:border-ring hover:bg-accent/30"
                )}
                key={item.id}
              >
                <input
                  checked={isSelected}
                  className="sr-only"
                  name="kiroku-theme"
                  onChange={handleThemeChange}
                  type="radio"
                  value={item.id}
                />

                <div
                  className="w-full border-border border-b bg-background p-3 text-foreground"
                  data-theme-preview={item.id}
                >
                  <div className="flex items-center justify-between gap-2 pb-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="size-3 rounded-full border border-border bg-background"
                        data-preview-mode="light"
                        data-theme-preview={item.id}
                        title={`Light: ${item.lightLabel}`}
                      />
                      <span
                        aria-hidden="true"
                        className="size-3 rounded-full border border-border bg-background"
                        data-preview-mode="dark"
                        data-theme-preview={item.id}
                        title={`Dark: ${item.darkLabel}`}
                      />
                      <span
                        aria-hidden="true"
                        className="size-3 rounded-full border border-border bg-primary"
                        data-theme-preview={item.id}
                        title={`Accent: ${item.accentLabel}`}
                      />
                    </div>
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full border transition-colors",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-transparent"
                      )}
                    >
                      <Check className="size-3" />
                    </span>
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-border bg-card p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="h-2 w-12 rounded-full bg-foreground/75" />
                      <span className="h-2.5 w-6 rounded-full bg-primary" />
                    </div>
                    <div className="h-1.5 w-4/5 rounded-full bg-muted-foreground/45" />
                    <div className="flex items-center gap-1 pt-0.5">
                      <span className="h-2 w-8 rounded-md bg-accent" />
                      <span className="h-2 w-8 rounded-md bg-secondary" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-1 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-card-foreground text-sm">
                      {item.name}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {item.accentLabel}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {resolvedMode === "dark" ? item.darkLabel : item.lightLabel}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <div className="space-y-1">
          <legend className="font-medium text-foreground text-sm">
            Appearance mode
          </legend>
          <p className="text-muted-foreground text-xs">
            Each palette supports both light and dark variants independently.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {COLOR_MODES.map((item) => {
            const isSelected = mode === item.id;
            return (
              <label
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-all has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/30",
                  isSelected
                    ? "border-primary bg-accent/60 text-accent-foreground ring-2 ring-primary/25"
                    : "text-card-foreground hover:border-ring hover:bg-muted/60"
                )}
                key={item.id}
              >
                <input
                  checked={isSelected}
                  className="sr-only"
                  name="kiroku-color-mode"
                  onChange={handleModeChange}
                  type="radio"
                  value={item.id}
                />
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg border border-border",
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground"
                  )}
                >
                  <ModeIcon modeId={item.id} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-sm">
                    {item.label}
                  </span>
                  <span className="block truncate text-muted-foreground text-xs">
                    {item.description}
                  </span>
                </span>
                {isSelected ? (
                  <Check className="size-4 shrink-0 text-primary" />
                ) : null}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <p className="text-card-foreground">
          <span className="text-muted-foreground">Selected: </span>
          <span className="font-medium">{activeThemeDefinition.name}</span>
          <span className="text-muted-foreground"> · </span>
          <span className="font-medium">{mode}</span>
          {mode === "system" ? (
            <span className="text-muted-foreground"> ({resolvedMode})</span>
          ) : null}
        </p>

        <p className="text-muted-foreground text-xs">
          <SyncStatus
            isSaving={isSaving}
            isSyncedWithAccount={isSyncedWithAccount}
          />
        </p>
      </div>
    </section>
  );
}
