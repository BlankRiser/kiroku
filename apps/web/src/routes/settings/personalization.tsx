import { createFileRoute } from "@tanstack/react-router";

import { AppearanceSelector } from "@/components/appearance-selector";

export const Route = createFileRoute("/settings/personalization")({
  component: PersonalizationSettingsPage,
});

function PersonalizationSettingsPage() {
  return (
    <div className="space-y-6">
      <AppearanceSelector headingLevel="h2" />
    </div>
  );
}
