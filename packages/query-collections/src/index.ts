import type { AppRouterClient } from "@kiroku/api/routers/index";
import { buildTagKeys } from "@kiroku/shared/utils/tags";
import type { QueryClient } from "@tanstack/react-query";

import {
  createMemosCollection,
  type MemosCollection,
} from "./collections/memos/memos-collection";
import {
  createNotesCollection,
  type NotesCollection,
} from "./collections/notes/notes-collection";
import {
  createTagsCollection,
  type TagsCollection,
} from "./collections/tags/tags-collection";
import {
  createTasksCollection,
  type TasksCollection,
} from "./collections/tasks/tasks-collection";

export interface KirokuCollections {
  memosCollection: MemosCollection;
  notesCollection: NotesCollection;
  resetMemoPagers: () => void;
  tagsCollection: TagsCollection;
  tasksCollection: TasksCollection;
}

export interface CreateKirokuCollectionsOptions {
  client: AppRouterClient;
  queryClient: QueryClient;
}

export function createKirokuCollections({
  client,
  queryClient,
}: CreateKirokuCollectionsOptions): KirokuCollections {
  let tagsCollectionRef: TagsCollection | null = null;

  const { collection: memosCollection, resetPagers: resetMemoPagers } =
    createMemosCollection({
      client,
      queryClient,
      onMutationSynced: () => {
        tagsCollectionRef?.utils.refetch().catch(() => undefined);
      },
    });

  const tagsCollection = createTagsCollection({
    client,
    queryClient,
    onTagDeleted: (deletedTagId) => {
      const affected = memosCollection.toArray.filter((memo) =>
        memo.tagIds.includes(deletedTagId)
      );
      if (affected.length === 0) {
        return;
      }

      memosCollection.utils
        .writeBatch(() => {
          for (const memo of affected) {
            const nextTagIds = memo.tagIds.filter((id) => id !== deletedTagId);
            memosCollection.utils.writeUpdate({
              id: memo.id,
              tagIds: nextTagIds,
              tagKeys: buildTagKeys(nextTagIds),
            });
          }
        })
        .catch(() => undefined);
      resetMemoPagers();
    },
  });

  tagsCollectionRef = tagsCollection;

  const notesCollection = createNotesCollection({ client, queryClient });
  const tasksCollection = createTasksCollection({ client, queryClient });

  return {
    memosCollection,
    tagsCollection,
    notesCollection,
    tasksCollection,
    resetMemoPagers,
  };
}
