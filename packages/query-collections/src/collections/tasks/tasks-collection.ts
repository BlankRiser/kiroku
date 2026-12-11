import type { AppRouterClient } from "@kiroku/api/routers/index";
import { taskSchema } from "@kiroku/shared/schemas/memo";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";

export interface CreateTasksCollectionOptions {
  client: AppRouterClient;
  queryClient: QueryClient;
}

export function createTasksCollection({
  client,
  queryClient,
}: CreateTasksCollectionOptions) {
  return createCollection(
    queryCollectionOptions({
      id: "tasks",
      schema: taskSchema,
      syncMode: "eager",
      queryClient,
      enabled: false,
      queryKey: ["tasks", "all"],
      queryFn: async () => client.tasks.list(),
      getKey: (item) => item.id,
    })
  );
}

export type TasksCollection = ReturnType<typeof createTasksCollection>;
