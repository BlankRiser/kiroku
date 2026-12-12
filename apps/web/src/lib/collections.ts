import { createKirokuCollections } from "@kiroku/query-collections";

import { client, queryClient } from "@/utils/orpc";

export const {
  memosCollection,
  tagsCollection,
  notesCollection,
  tasksCollection,
  todosCollection,
  todoListsCollection,
  resetMemoPagers,
} = createKirokuCollections({
  client,
  queryClient,
});

export async function refreshMemosForPrivacyChange(): Promise<void> {
  await queryClient.cancelQueries({ queryKey: ["memos"] });
  resetMemoPagers();
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: ["memos"],
      refetchType: "none",
    }),
    queryClient.invalidateQueries({ queryKey: ["privacy"] }),
  ]);
  await memosCollection.utils.refetch();
}

export async function resetCollectionsForSessionChange(): Promise<void> {
  resetMemoPagers();
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["memos"] }),
    queryClient.invalidateQueries({ queryKey: ["tags"] }),
    queryClient.invalidateQueries({ queryKey: ["todos"] }),
    queryClient.invalidateQueries({ queryKey: ["privacy"] }),
  ]);
  await Promise.allSettled([
    tagsCollection.utils.refetch(),
    memosCollection.utils.refetch(),
    todoListsCollection.utils.refetch(),
    todosCollection.utils.refetch(),
  ]);
}
