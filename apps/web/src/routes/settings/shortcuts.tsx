import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@kiroku/ui/components/tabs";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { createFileRoute } from "@tanstack/react-router";
import { Keyboard } from "lucide-react";

import {
  MEMO_SHORTCUT_ITEMS,
  type ShortcutDefinition,
  TODO_SHORTCUT_ITEMS,
} from "@/components/navigation/keyboard-shortcuts-dialog";

export const Route = createFileRoute("/settings/shortcuts")({
  component: ShortcutsSettingsPage,
});

function ShortcutsTable({
  items,
  title,
}: {
  items: readonly ShortcutDefinition[];
  title: string;
}) {
  const formatForDisplay = useFormatForDisplay();

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card/60 shadow-2xs">
      <div className="flex items-center gap-2 border-border/60 border-b bg-muted/20 px-4 py-3 text-muted-foreground text-xs">
        <Keyboard className="size-3.5" />
        <span>{title}</span>
      </div>

      <div className="divide-y divide-border/60">
        {items.map((item) => {
          const label =
            "sequence" in item
              ? `${formatForDisplay(item.sequence[0])} then ${formatForDisplay(item.sequence[1])}`
              : formatForDisplay(item.key);

          return (
            <div
              className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              key={`${label}-${item.description}`}
            >
              <span className="text-foreground/90">{item.description}</span>
              <kbd className="shrink-0 rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-foreground text-xs shadow-2xs">
                {label}
              </kbd>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ShortcutsSettingsPage() {
  return (
    <section aria-labelledby="shortcuts-heading" className="space-y-6">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="shortcuts-heading"
        >
          Keyboard Shortcuts
        </h2>
        <p className="text-muted-foreground text-sm">
          Navigate memos and to-dos without leaving your keyboard. Press{" "}
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
            ?
          </kbd>{" "}
          anytime to open this list.
        </p>
      </div>

      <Tabs defaultValue="memos">
        <TabsList>
          <TabsTrigger value="memos">Memos</TabsTrigger>
          <TabsTrigger value="todos">To-dos</TabsTrigger>
        </TabsList>
        <TabsContent value="memos">
          <ShortcutsTable items={MEMO_SHORTCUT_ITEMS} title="Memos hotkeys" />
        </TabsContent>
        <TabsContent value="todos">
          <ShortcutsTable items={TODO_SHORTCUT_ITEMS} title="To-do hotkeys" />
        </TabsContent>
      </Tabs>
    </section>
  );
}
