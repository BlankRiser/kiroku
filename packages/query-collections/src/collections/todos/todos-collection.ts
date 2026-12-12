import type { AppRouterClient } from "@kiroku/api/routers/index";
import { todoSchema } from "@kiroku/shared/schemas/todo";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";

import { withRetry } from "../../mutations/retry";

export interface CreateTodosCollectionOptions {
  client: AppRouterClient;
  queryClient: QueryClient;
}

export function createTodosCollection({
  client,
  queryClient,
}: CreateTodosCollectionOptions) {
  const collection = createCollection(
    queryCollectionOptions({
      id: "todos",
      schema: todoSchema,
      syncMode: "eager",
      queryClient,
      staleTime: 30_000,
      queryKey: ["todos", "all"],
      queryFn: async () => client.todos.list(),
      getKey: (item) => item.id,
      onInsert: async ({ transaction }) => {
        const created = await Promise.all(
          transaction.mutations.map((mutation) =>
            withRetry(() =>
              client.todos.create({
                id: mutation.modified.id,
                listId: mutation.modified.listId,
                heading: mutation.modified.heading,
                title: mutation.modified.title,
                notes: mutation.modified.notes,
                status: mutation.modified.status,
                whenBucket: mutation.modified.whenBucket,
                scheduledDate: mutation.modified.scheduledDate,
                deadline: mutation.modified.deadline,
                checklist: mutation.modified.checklist,
                tagIds: mutation.modified.tagIds,
                sortOrder: mutation.modified.sortOrder,
              })
            )
          )
        );

        await collection.utils.writeBatch(() => {
          for (const item of created) {
            collection.utils.writeUpsert(item);
          }
        });
      },
      onUpdate: async ({ transaction }) => {
        const updated = await Promise.all(
          transaction.mutations.map((mutation) =>
            withRetry(() =>
              client.todos.update({
                id: String(mutation.key),
                listId:
                  mutation.changes.listId === undefined
                    ? undefined
                    : mutation.modified.listId,
                heading:
                  mutation.changes.heading === undefined
                    ? undefined
                    : mutation.modified.heading,
                title:
                  mutation.changes.title === undefined
                    ? undefined
                    : mutation.modified.title,
                notes:
                  mutation.changes.notes === undefined
                    ? undefined
                    : mutation.modified.notes,
                status:
                  mutation.changes.status === undefined
                    ? undefined
                    : mutation.modified.status,
                whenBucket:
                  mutation.changes.whenBucket === undefined
                    ? undefined
                    : mutation.modified.whenBucket,
                scheduledDate:
                  mutation.changes.scheduledDate === undefined
                    ? undefined
                    : mutation.modified.scheduledDate,
                deadline:
                  mutation.changes.deadline === undefined
                    ? undefined
                    : mutation.modified.deadline,
                checklist:
                  mutation.changes.checklist === undefined
                    ? undefined
                    : mutation.modified.checklist,
                tagIds:
                  mutation.changes.tagIds === undefined
                    ? undefined
                    : mutation.modified.tagIds,
                sortOrder:
                  mutation.changes.sortOrder === undefined
                    ? undefined
                    : mutation.modified.sortOrder,
                completedAt:
                  mutation.changes.completedAt === undefined
                    ? undefined
                    : mutation.modified.completedAt,
              })
            )
          )
        );

        await collection.utils.writeBatch(() => {
          for (const item of updated) {
            collection.utils.writeUpsert(item);
          }
        });
      },
      onDelete: async ({ transaction }) => {
        const deletedIds = transaction.mutations.map((mutation) =>
          String(mutation.key)
        );

        await Promise.all(
          deletedIds.map((id) => withRetry(() => client.todos.delete({ id })))
        );

        await collection.utils.writeBatch(() => {
          for (const id of deletedIds) {
            collection.utils.writeDelete(id);
          }
        });
      },
    })
  );

  return collection;
}

export type TodosCollection = ReturnType<typeof createTodosCollection>;
