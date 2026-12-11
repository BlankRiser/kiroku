import { createFileRoute } from "@tanstack/react-router";
import z from "zod";

import { MemoTimeline } from "@/components/memo/timeline/memo-timeline";

const memoSearchSchema = z.object({
  memoId: z.string().optional(),
});

export const Route = createFileRoute("/")({
  validateSearch: memoSearchSchema,
  component: MemosPage,
});

function MemosPage() {
  const { memoId } = Route.useSearch();
  return <MemoTimeline initialMemoId={memoId} />;
}
