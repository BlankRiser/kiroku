import { Badge } from "@kiroku/ui/components/badge";
import { createFileRoute } from "@tanstack/react-router";
import {
  Clock3,
  FolderLock,
  Sparkles,
  Tag,
  Webhook,
  Workflow,
} from "lucide-react";

export const Route = createFileRoute("/settings/rules")({
  component: RulesSettingsPage,
});

const PLANNED_RULE_CAPABILITIES = [
  {
    icon: Tag,
    title: "Automatic tagging",
    description:
      "Automatically attach tags when a memo matches keywords, hashtags, or pasted URL domains.",
  },
  {
    icon: FolderLock,
    title: "Conditional privacy",
    description:
      "Mark memos private by rule whenever sensitive patterns, tags, or prefixes are detected.",
  },
  {
    icon: Clock3,
    title: "Scheduled templates",
    description:
      "Generate recurring daily logs, review check-ins, or reflection prompts on a set cadence.",
  },
  {
    icon: Webhook,
    title: "External capture rules",
    description:
      "Route incoming captures from webhooks or browser extensions directly into specific tags.",
  },
] as const;

function RulesSettingsPage() {
  return (
    <section aria-labelledby="rules-heading" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2
              className="font-heading font-semibold text-foreground text-lg tracking-tight"
              id="rules-heading"
            >
              Rules
            </h2>
            <Badge className="gap-1" variant="secondary">
              <Sparkles className="size-3" />
              Work in progress
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            Automate how new memos are tagged, formatted, and organized.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card/60 p-6 shadow-2xs">
        <div className="flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-muted/50 text-foreground">
            <Workflow className="size-5" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-medium text-base text-foreground">
              Automation engine coming soon
            </h3>
            <p className="max-w-xl text-muted-foreground text-sm leading-relaxed">
              We are building a rule builder for automatic memo workflows. For
              now, you can configure default privacy and a default tag in Memo
              settings.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PLANNED_RULE_CAPABILITIES.map((capability) => {
            const Icon = capability.icon;
            return (
              <div
                className="rounded-lg border border-border/60 bg-background/60 p-4"
                key={capability.title}
              >
                <div className="flex items-center gap-2 font-medium text-foreground text-sm">
                  <Icon className="size-4 text-muted-foreground" />
                  <span>{capability.title}</span>
                </div>
                <p className="mt-1.5 text-muted-foreground text-xs leading-relaxed">
                  {capability.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
