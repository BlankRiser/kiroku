import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kiroku/ui/components/dialog";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";

import { useMemoWorkspace } from "@/hooks/use-memo-workspace";

export const SHORTCUT_ITEMS = [
  { key: "N", description: "Focus new memo composer" },
  { key: "Enter", description: "Save memo (compact) or newline (expanded)" },
  { key: "Shift+Enter", description: "Insert newline with list continuation" },
  { key: "Mod+Enter", description: "Save current memo / edit" },
  { key: "Mod+B", description: "Bold selected text" },
  { key: "Mod+I", description: "Italicize selected text" },
  { key: "Mod+K", description: "Insert Markdown link" },
  { key: "Mod+Shift+P", description: "Toggle live Markdown preview" },
  { key: "Escape", description: "Exit current interaction" },
  { key: "/", description: "Focus search (or block menu in composer)" },
  { key: "J", description: "Move to next memo" },
  { key: "K", description: "Move to previous memo" },
  { key: "E", description: "Edit selected memo" },
  { key: "Delete", description: "Delete selected memo" },
  { sequence: ["G", "T"] as const, description: "Filter tags" },
  { key: "?", description: "Show keyboard shortcuts" },
] as const;

export function KeyboardShortcutsDialog() {
  const { isShortcutsOpen, setIsShortcutsOpen } = useMemoWorkspace();
  const formatForDisplay = useFormatForDisplay();

  return (
    <Dialog onOpenChange={setIsShortcutsOpen} open={isShortcutsOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Navigate and capture without leaving the keyboard.
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-border/60 rounded-xl border border-border/80 bg-muted/20">
          {SHORTCUT_ITEMS.map((item) => {
            const label =
              "sequence" in item
                ? `${formatForDisplay(item.sequence[0])} then ${formatForDisplay(item.sequence[1])}`
                : formatForDisplay(item.key);

            return (
              <div
                className="flex items-center justify-between gap-4 px-3.5 py-2 text-sm"
                key={item.description}
              >
                <span className="text-foreground/90">{item.description}</span>
                <kbd className="shrink-0 rounded-lg border border-border bg-background px-2 py-0.5 font-mono text-foreground text-xs shadow-2xs">
                  {label}
                </kbd>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
