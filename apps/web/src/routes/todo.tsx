import { createFileRoute } from "@tanstack/react-router";

import { TodoWorkspace } from "@/components/todo/todo-workspace";

export const Route = createFileRoute("/todo")({
  component: TodoPage,
});

function TodoPage() {
  return <TodoWorkspace />;
}
