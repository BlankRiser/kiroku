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
import {
  createTodoListsCollection,
  type TodoListsCollection,
} from "./collections/todos/todo-lists-collection";
import {
  createTodosCollection,
  type TodosCollection,
} from "./collections/todos/todos-collection";

export interface KirokuCollections {
  memosCollection: MemosCollection;
  notesCollection: NotesCollection;
  resetMemoPagers: () => void;
  tagsCollection: TagsCollection;
  tasksCollection: TasksCollection;
  todoListsCollection: TodoListsCollection;
  todosCollection: TodosCollection;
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

  let todosCollectionRef: TodosCollection | null = null;

  const tagsCollection = createTagsCollection({
    client,
    queryClient,
    onTagDeleted: (deletedTagId) => {
      const affected = memosCollection.toArray.filter((memo) =>
        memo.tagIds.includes(deletedTagId)
      );
      if (affected.length > 0) {
        memosCollection.utils
          .writeBatch(() => {
            for (const memo of affected) {
              const nextTagIds = memo.tagIds.filter(
                (id) => id !== deletedTagId
              );
              memosCollection.utils.writeUpdate({
                id: memo.id,
                tagIds: nextTagIds,
                tagKeys: buildTagKeys(nextTagIds),
              });
            }
          })
          .catch(() => undefined);
        resetMemoPagers();
      }

      if (todosCollectionRef) {
        const affectedTodos = todosCollectionRef.toArray.filter((item) =>
          item.tagIds.includes(deletedTagId)
        );
        if (affectedTodos.length > 0) {
          todosCollectionRef.utils
            .writeBatch(() => {
              for (const item of affectedTodos) {
                todosCollectionRef?.utils.writeUpdate({
                  id: item.id,
                  tagIds: item.tagIds.filter((id) => id !== deletedTagId),
                });
              }
            })
            .catch(() => undefined);
        }
      }
    },
  });

  tagsCollectionRef = tagsCollection;

  const notesCollection = createNotesCollection({ client, queryClient });
  const tasksCollection = createTasksCollection({ client, queryClient });
  const todosCollection = createTodosCollection({ client, queryClient });
  todosCollectionRef = todosCollection;
  const todoListsCollection = createTodoListsCollection({
    client,
    queryClient,
    onListDeleted: (deletedListId) => {
      const affected = todosCollection.toArray.filter(
        (item) => item.listId === deletedListId
      );
      if (affected.length === 0) {
        return;
      }
      todosCollection.utils
        .writeBatch(() => {
          for (const item of affected) {
            todosCollection.utils.writeUpdate({
              id: item.id,
              listId: null,
            });
          }
        })
        .catch(() => undefined);
    },
  });

  return {
    memosCollection,
    tagsCollection,
    notesCollection,
    tasksCollection,
    todosCollection,
    todoListsCollection,
    resetMemoPagers,
  };
}
