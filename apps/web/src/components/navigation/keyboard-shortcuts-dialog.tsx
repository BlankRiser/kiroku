import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kiroku/ui/components/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@kiroku/ui/components/tabs";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useMatchRoute } from "@tanstack/react-router";

import { useMemoWorkspace } from "@/hooks/use-memo-workspace";

type HotkeyValue = Parameters<ReturnType<typeof useFormatForDisplay>>[0];

export type ShortcutDefinition =
  | { description: string; key: HotkeyValue }
  | { description: string; sequence: readonly [HotkeyValue, HotkeyValue] };

export const MEMO_SHORTCUT_ITEMS: readonly ShortcutDefinition[] = [
  { key: "Mod+N", description: "Scroll to and focus memo composer" },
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

export const TODO_SHORTCUT_ITEMS: readonly ShortcutDefinition[] = [
  { key: "Mod+N", description: "Scroll to and focus new to-do input" },
  { key: "N", description: "Focus new to-do input" },
  { key: "J", description: "Move to next to-do" },
  { key: "K", description: "Move to previous to-do" },
  { key: "Enter", description: "Complete / reopen selected to-do" },
  { key: "E", description: "Expand / collapse selected to-do" },
  { key: "Space", description: "Complete / reopen selected to-do" },
  { key: "X", description: "Complete / reopen selected to-do" },
  { key: "C", description: "Cancel selected to-do" },
  { key: "/", description: "Focus to-do search" },
  { key: "Backspace", description: "Delete selected to-do" },
  { key: "Delete", description: "Delete selected to-do" },
  { key: "Escape", description: "Collapse editor or clear search" },
  { key: "?", description: "Show keyboard shortcuts" },
] as const;

export const SHORTCUT_ITEMS = MEMO_SHORTCUT_ITEMS;

function ShortcutList({ items }: { items: readonly ShortcutDefinition[] }) {
  const formatForDisplay = useFormatForDisplay();

  return (
    <div className="max-h-[55vh] divide-y divide-border/60 overflow-y-auto rounded-xl border border-border/80 bg-muted/20">
      {items.map((item) => {
        const label =
          "sequence" in item
            ? `${formatForDisplay(item.sequence[0])} then ${formatForDisplay(item.sequence[1])}`
            : formatForDisplay(item.key);

        return (
          <div
            className="flex items-center justify-between gap-4 px-3.5 py-2 text-sm"
            key={`${label}-${item.description}`}
          >
            <span className="text-foreground/90">{item.description}</span>
            <kbd className="shrink-0 rounded-lg border border-border bg-background px-2 py-0.5 font-mono text-foreground text-xs shadow-2xs">
              {label}
            </kbd>
          </div>
        );
      })}
    </div>
  );
}

export function KeyboardShortcutsDialog() {
  const { isShortcutsOpen, setIsShortcutsOpen } = useMemoWorkspace();
  const matchRoute = useMatchRoute();
  const isTodoRoute = Boolean(matchRoute({ to: "/todo", fuzzy: false }));

  return (
    <Dialog onOpenChange={setIsShortcutsOpen} open={isShortcutsOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Navigate and capture without leaving the keyboard.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          defaultValue={isTodoRoute ? "todos" : "memos"}
          key={isTodoRoute ? "todos" : "memos"}
        >
          <TabsList className="w-full">
            <TabsTrigger value="memos">Memos</TabsTrigger>
            <TabsTrigger value="todos">To-dos</TabsTrigger>
          </TabsList>
          <TabsContent value="memos">
            <ShortcutList items={MEMO_SHORTCUT_ITEMS} />
          </TabsContent>
          <TabsContent value="todos">
            <ShortcutList items={TODO_SHORTCUT_ITEMS} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
