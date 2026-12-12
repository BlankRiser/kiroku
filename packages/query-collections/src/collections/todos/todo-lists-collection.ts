import type { AppRouterClient } from "@kiroku/api/routers/index";
import { todoListSchema } from "@kiroku/shared/schemas/todo";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";

import { withRetry } from "../../mutations/retry";

export interface CreateTodoListsCollectionOptions {
  client: AppRouterClient;
  onListDeleted?: (listId: string) => void;
  queryClient: QueryClient;
}

export function createTodoListsCollection({
  client,
  queryClient,
  onListDeleted,
}: CreateTodoListsCollectionOptions) {
  const collection = createCollection(
    queryCollectionOptions({
      id: "todo-lists",
      schema: todoListSchema,
      syncMode: "eager",
      queryClient,
      staleTime: 30_000,
      queryKey: ["todos", "lists"],
      queryFn: async () => client.todos.lists.list(),
      getKey: (item) => item.id,
      onInsert: async ({ transaction }) => {
        const created = await Promise.all(
          transaction.mutations.map((mutation) =>
            withRetry(() =>
              client.todos.lists.create({
                id: mutation.modified.id,
                title: mutation.modified.title,
                description: mutation.modified.description,
                color: mutation.modified.color,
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
              client.todos.lists.update({
                id: String(mutation.key),
                title:
                  mutation.changes.title === undefined
                    ? undefined
                    : mutation.modified.title,
                description:
                  mutation.changes.description === undefined
                    ? undefined
                    : mutation.modified.description,
                color:
                  mutation.changes.color === undefined
                    ? undefined
                    : mutation.modified.color,
                sortOrder:
                  mutation.changes.sortOrder === undefined
                    ? undefined
                    : mutation.modified.sortOrder,
                isArchived:
                  mutation.changes.isArchived === undefined
                    ? undefined
                    : mutation.modified.isArchived,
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
          deletedIds.map((id) =>
            withRetry(() => client.todos.lists.delete({ id }))
          )
        );

        await collection.utils.writeBatch(() => {
          for (const id of deletedIds) {
            collection.utils.writeDelete(id);
            onListDeleted?.(id);
          }
        });
      },
    })
  );

  return collection;
}

export type TodoListsCollection = ReturnType<typeof createTodoListsCollection>;
