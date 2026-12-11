import { createFileRoute } from "@tanstack/react-router";
import { CheckSquare } from "lucide-react";

import { ComingSoonSection } from "@/components/navigation/coming-soon-section";

export const Route = createFileRoute("/todo")({
  component: TodoComingSoonPage,
});

function TodoComingSoonPage() {
  return (
    <ComingSoonSection
      description="Lightweight task tracking designed to stay calm and focused without turning your workspace into project-management bloat."
      highlights={[
        "Quick task capture",
        "Due dates and priorities",
        "Descriptions and shared tags",
        "Active and completed views",
      ]}
      icon={CheckSquare}
      title="To-do"
    />
  );
}
