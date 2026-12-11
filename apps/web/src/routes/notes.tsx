import { createFileRoute } from "@tanstack/react-router";
import { FileText } from "lucide-react";

import { ComingSoonSection } from "@/components/navigation/coming-soon-section";

export const Route = createFileRoute("/notes")({
  component: NotesComingSoonPage,
});

function NotesComingSoonPage() {
  return (
    <ComingSoonSection
      description="Long-form Markdown documents for deeper thinking, writing, and reference alongside your daily memo stream."
      highlights={[
        "Titles and structured editing",
        "Live Markdown preview",
        "Shared tags and full search",
        "Pinning and favorites",
      ]}
      icon={FileText}
      title="Notes"
    />
  );
}
