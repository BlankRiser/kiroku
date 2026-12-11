import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";

import { ComingSoonSection } from "@/components/navigation/coming-soon-section";

export const Route = createFileRoute("/calendar")({
  component: CalendarComingSoonPage,
});

function CalendarComingSoonPage() {
  return (
    <ComingSoonSection
      description="A unified date-based view bringing together memos, notes, and scheduled tasks across months and weeks."
      highlights={[
        "Monthly and weekly views",
        "Activity indicators by date",
        "Memos and notes by creation date",
        "Tasks grouped by due date",
      ]}
      icon={CalendarDays}
      title="Calendar"
    />
  );
}
