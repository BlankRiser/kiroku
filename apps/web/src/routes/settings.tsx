import { cn } from "@kiroku/ui/lib/utils";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Keyboard,
  Palette,
  StickyNote,
  UserCog,
  Workflow,
} from "lucide-react";

export const Route = createFileRoute("/settings")({
  component: SettingsLayout,
});

const SETTINGS_NAV_ITEMS = [
  {
    to: "/settings/personalization",
    label: "Personalisation",
    icon: Palette,
  },
  {
    to: "/settings/account",
    label: "Account",
    icon: UserCog,
  },
  {
    to: "/settings/memo",
    label: "Memo",
    icon: StickyNote,
  },
  {
    to: "/settings/rules",
    label: "Rules",
    icon: Workflow,
  },
  {
    to: "/settings/import-export",
    label: "Import & Export",
    icon: ArrowLeftRight,
  },
  {
    to: "/settings/shortcuts",
    label: "Shortcuts",
    icon: Keyboard,
  },
] as const;

function SettingsLayout() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      <header className="mb-6 border-border/60 border-b pb-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-heading font-semibold text-2xl text-foreground tracking-tight">
              Settings
            </h1>
            <p className="mt-1 text-muted-foreground text-sm">
              Manage your workspace look, account security, memo defaults, and
              data.
            </p>
          </div>
          <Link
            className="text-muted-foreground text-xs underline-offset-4 transition-colors hover:text-foreground hover:underline"
            to="/"
          >
            Back to memos
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8">
        <nav aria-label="Settings sections" className="min-w-0">
          <ul className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:gap-1 md:overflow-visible md:pb-0">
            {SETTINGS_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li className="shrink-0" key={item.to}>
                  <Link
                    activeProps={{
                      className:
                        "bg-accent text-accent-foreground font-medium shadow-2xs border-border/80",
                    }}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-muted-foreground text-sm transition-colors hover:bg-muted/60 hover:text-foreground"
                    )}
                    to={item.to}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0 pb-10">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
