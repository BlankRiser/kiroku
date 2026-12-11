import type { AppRouterClient } from "@kiroku/api/routers/index";
import { tagSchema } from "@kiroku/shared/schemas/memo";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";

import { withRetry } from "../../mutations/retry";

export interface CreateTagsCollectionOptions {
  client: AppRouterClient;
  onTagDeleted?: (tagId: string) => void;
  queryClient: QueryClient;
}

export function createTagsCollection({
  client,
  queryClient,
  onTagDeleted,
}: CreateTagsCollectionOptions) {
  const collection = createCollection(
    queryCollectionOptions({
      id: "tags",
      schema: tagSchema,
      syncMode: "eager",
      queryClient,
      staleTime: 30_000,
      queryKey: ["tags", "all"],
      queryFn: async () => client.tags.list(),
      getKey: (item) => item.id,
      onInsert: async ({ transaction }) => {
        const createdTags = await Promise.all(
          transaction.mutations.map((mutation) =>
            withRetry(() =>
              client.tags.create({
                id: mutation.modified.id,
                name: mutation.modified.name,
                color: mutation.modified.color,
              })
            )
          )
        );

        await collection.utils.writeBatch(() => {
          for (const item of createdTags) {
            collection.utils.writeUpsert(item);
          }
        });
      },
      onUpdate: async ({ transaction }) => {
        const updatedTags = await Promise.all(
          transaction.mutations.map((mutation) =>
            withRetry(() =>
              client.tags.update({
                id: String(mutation.key),
                name:
                  mutation.changes.name === undefined
                    ? undefined
                    : mutation.modified.name,
                color:
                  mutation.changes.color === undefined
                    ? undefined
                    : mutation.modified.color,
              })
            )
          )
        );

        await collection.utils.writeBatch(() => {
          for (const item of updatedTags) {
            collection.utils.writeUpsert(item);
          }
        });
      },
      onDelete: async ({ transaction }) => {
        const deletedIds = transaction.mutations.map((mutation) =>
          String(mutation.key)
        );

        await Promise.all(
          deletedIds.map((id) => withRetry(() => client.tags.delete({ id })))
        );

        await collection.utils.writeBatch(() => {
          for (const id of deletedIds) {
            collection.utils.writeDelete(id);
            onTagDeleted?.(id);
          }
        });
      },
    })
  );

  return collection;
}

export type TagsCollection = ReturnType<typeof createTagsCollection>;
