import type { AppRouterClient } from "@kiroku/api/routers/index";
import { noteSchema } from "@kiroku/shared/schemas/memo";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";

export interface CreateNotesCollectionOptions {
  client: AppRouterClient;
  queryClient: QueryClient;
}

export function createNotesCollection({
  client,
  queryClient,
}: CreateNotesCollectionOptions) {
  return createCollection(
    queryCollectionOptions({
      id: "notes",
      schema: noteSchema,
      syncMode: "eager",
      queryClient,
      enabled: false,
      queryKey: ["notes", "all"],
      queryFn: async () => client.notes.list(),
      getKey: (item) => item.id,
    })
  );
}

export type NotesCollection = ReturnType<typeof createNotesCollection>;
