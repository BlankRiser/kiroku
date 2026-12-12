import { createFileRoute } from "@tanstack/react-router";

import { TodoWorkspace } from "@/components/todo/todo-workspace";
import { todoRouteSearchSchema } from "@/lib/todo-search-params";

export const Route = createFileRoute("/todo")({
  validateSearch: todoRouteSearchSchema,
  component: TodoPage,
});

function TodoPage() {
  return <TodoWorkspace />;
}
