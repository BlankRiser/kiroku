import type { TagColor } from "@kiroku/shared/constants/tags";
import type { MemoItem, TagItem } from "@kiroku/shared/schemas/memo";
import { generateUuid } from "@kiroku/shared/utils/id";
import { buildMemoSearchText, buildTagKeys } from "@kiroku/shared/utils/tags";

import type { MemosCollection } from "../collections/memos/memos-collection";
import type { TagsCollection } from "../collections/tags/tags-collection";

export interface InsertMemoParams {
  content: string;
  createdAt?: string;
  id?: string;
  isPinned?: boolean;
  isPrivate?: boolean;
  isUnlocked?: boolean;
  tagIds?: string[];
  tagNames?: string[];
  userId?: string;
}

export function insertMemoOptimistic(
  memosCollection: MemosCollection,
  params: InsertMemoParams
) {
  const now = params.createdAt ?? new Date().toISOString();
  const tagIds = [...new Set(params.tagIds ?? [])];
  const isPrivate = Boolean(params.isPrivate);
  const isLocked = isPrivate && !params.isUnlocked;

  const optimisticMemo: MemoItem = {
    id: params.id ?? generateUuid(),
    userId: params.userId ?? "local-workspace",
    parentId: null,
    replyCount: 0,
    content: isLocked ? "" : params.content,
    tagIds: isLocked ? [] : tagIds,
    tagKeys: isLocked ? "" : buildTagKeys(tagIds),
    searchText: isLocked
      ? ""
      : buildMemoSearchText(params.content, params.tagNames ?? []),
    isPrivate,
    isLocked,
    isPinned: Boolean(params.isPinned),
    archivedAt: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    editedAt: null,
  };

  const transaction = memosCollection.insert(optimisticMemo, {
    metadata: {
      rawContent: params.content,
      rawTagIds: tagIds,
    },
  });
  return {
    memo: optimisticMemo,
    transaction,
  };
}

export function setMemoPrivacyOptimistic(
  memosCollection: MemosCollection,
  memoId: string,
  params: { isPrivate: boolean; isUnlocked: boolean }
) {
  const now = new Date().toISOString();
  return memosCollection.update(
    memoId,
    { metadata: { privacyToggleOnly: true } },
    (draft) => {
      draft.isPrivate = params.isPrivate;
      if (params.isPrivate && !params.isUnlocked) {
        draft.isLocked = true;
        draft.content = "";
        draft.tagIds = [];
        draft.tagKeys = "";
        draft.searchText = "";
      } else if (!params.isPrivate) {
        draft.isLocked = false;
      }
      draft.updatedAt = now;
    }
  );
}

export function setMemoPinnedOptimistic(
  memosCollection: MemosCollection,
  memoId: string,
  isPinned: boolean
) {
  const now = new Date().toISOString();
  return memosCollection.update(memoId, (draft) => {
    draft.isPinned = isPinned;
    draft.updatedAt = now;
  });
}

export function updateMemoContentOptimistic(
  memosCollection: MemosCollection,
  memoId: string,
  content: string,
  tagNames: readonly string[] = []
) {
  const now = new Date().toISOString();
  return memosCollection.update(memoId, (draft) => {
    draft.content = content;
    draft.updatedAt = now;
    draft.editedAt = now;
    draft.searchText = buildMemoSearchText(content, tagNames);
  });
}

export function setMemoTagsOptimistic(
  memosCollection: MemosCollection,
  memoId: string,
  tagIds: readonly string[],
  tagNames: readonly string[] = []
) {
  const uniqueIds = [...new Set(tagIds)];
  return memosCollection.update(memoId, (draft) => {
    draft.tagIds = uniqueIds;
    draft.tagKeys = buildTagKeys(uniqueIds);
    draft.searchText = buildMemoSearchText(draft.content, tagNames);
  });
}

export function deleteMemoOptimistic(
  memosCollection: MemosCollection,
  memoId: string
) {
  return memosCollection.delete(memoId);
}

export function insertTagOptimistic(
  tagsCollection: TagsCollection,
  params: { id?: string; name: string; color: TagColor; userId?: string }
) {
  const now = new Date().toISOString();
  const optimisticTag: TagItem = {
    id: params.id ?? generateUuid(),
    userId: params.userId ?? "local-workspace",
    name: params.name.trim(),
    color: params.color,
    memoCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const transaction = tagsCollection.insert(optimisticTag);
  return {
    tag: optimisticTag,
    transaction,
  };
}

export function updateTagOptimistic(
  tagsCollection: TagsCollection,
  tagId: string,
  updates: { name?: string; color?: TagColor }
) {
  const now = new Date().toISOString();
  return tagsCollection.update(tagId, (draft) => {
    if (updates.name !== undefined) {
      draft.name = updates.name.trim();
    }
    if (updates.color !== undefined) {
      draft.color = updates.color;
    }
    draft.updatedAt = now;
  });
}

export function deleteTagOptimistic(
  tagsCollection: TagsCollection,
  tagId: string
) {
  return tagsCollection.delete(tagId);
}
