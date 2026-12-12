import { createFileRoute } from "@tanstack/react-router";

import { MemoTimeline } from "@/components/memo/timeline/memo-timeline";
import { memoRouteSearchSchema } from "@/lib/memo-search-params";

export const Route = createFileRoute("/")({
  validateSearch: memoRouteSearchSchema,
  component: MemosPage,
});

function MemosPage() {
  return <MemoTimeline />;
}
