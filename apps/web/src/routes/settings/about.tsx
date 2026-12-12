import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Database, ExternalLink, Feather, Info, ShieldCheck, Star } from "lucide-react";

import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute("/settings/about")({
  component: AboutSettingsPage,
});

function AboutSettingsPage() {
  const { data: session } = authClient.useSession();
  const { theme, mode } = useTheme();
  const isSignedIn = Boolean(session?.user);

  return (
    <section aria-labelledby="about-heading" className="space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <h2
            className="font-heading font-semibold text-foreground text-lg tracking-tight"
            id="about-heading"
          >
            About Kiroku
          </h2>
          <Badge variant="secondary">
            {import.meta.env.VITE_APP_VERSION}
          </Badge>
        </div>
        <p className="text-muted-foreground text-sm">
          Minimal, keyboard-first personal workspace for memos, to-dos, rich
          link previews, and private PIN protection.
        </p>
      </div>

      <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
            <Feather className="size-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h3 className="font-medium text-base text-foreground">
                Workspace &amp; Storage
              </h3>
              <p className="mt-0.5 text-muted-foreground text-xs">
                Memos, tags, and user preferences are stored in PostgreSQL and
                synchronized across sessions.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border/60 bg-background/60 p-3.5">
                <div className="flex items-center gap-2 text-muted-foreground text-xs">
                  <Database className="size-3.5" />
                  <span>Sync status</span>
                </div>
                <p className="mt-1 font-medium text-foreground text-sm">
                  {isSignedIn
                    ? "Account database sync active"
                    : "Local workspace database"}
                </p>
              </div>

              <div className="rounded-lg border border-border/60 bg-background/60 p-3.5">
                <div className="flex items-center gap-2 text-muted-foreground text-xs">
                  <ShieldCheck className="size-3.5" />
                  <span>Active appearance</span>
                </div>
                <p className="mt-1 font-medium text-foreground text-sm capitalize">
                  {theme} · {mode} mode
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
            <Info className="size-4" />
          </div>
          <div className="space-y-2 text-muted-foreground text-xs leading-relaxed">
            <p className="font-medium text-foreground text-sm">
              Portable backups &amp; shortcuts
            </p>
            <p>
              You can export your entire stream or re-import backups anytime
              from{" "}
              <Link
                className="font-medium text-primary underline-offset-4 hover:underline"
                to="/settings/import-export"
              >
                Import &amp; Export
              </Link>
              , or customize default composer behavior in{" "}
              <Link
                className="font-medium text-primary underline-offset-4 hover:underline"
                to="/settings/memo"
              >
                Memo settings
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
              <Star className="size-4" />
            </div>
            <div className="space-y-1">
              <p className="font-medium text-foreground text-sm">
                Open source on GitHub
              </p>
              <p className="text-muted-foreground text-xs">
                Enjoying Kiroku? Star the repository, report issues, or follow
                upcoming releases.
              </p>
            </div>
          </div>
          <Button
            className="shrink-0 gap-1.5"
            nativeButton={false}
            render={
              <a
                href="https://github.com/blankriser/kiroku"
                rel="noopener noreferrer"
                target="_blank"
              />
            }
            size="sm"
            variant="outline"
          >
            <Star className="size-3.5" />
            <span>Star on GitHub</span>
            <ExternalLink className="size-3 opacity-60" />
          </Button>
        </div>
      </div>
    </section>
  );
}
