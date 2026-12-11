import type { AppRouterClient } from "@kiroku/api/routers/index";
import { type MemoItem, memoSchema } from "@kiroku/shared/schemas/memo";
import type { LoadSubsetOptions } from "@tanstack/db";
import {
  type CursorPager,
  createCursorPager,
  parseWhereExpression,
  queryCollectionOptions,
} from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";

import { withRetry } from "../../mutations/retry";

const DEFAULT_PAGE_SIZE = 30;
const LEADING_PERCENT_REGEX = /^%+/;
const TRAILING_PERCENT_REGEX = /%+$/;
const BOUNDARY_COMMA_REGEX = /^,+|,+$/g;

interface ParsedMemoFilters {
  dateFrom?: string;
  dateTo?: string;
  id?: string;
  search?: string;
  tagIds: string[];
}

function stripLikeWildcards(pattern: string): string {
  return pattern
    .replace(LEADING_PERCENT_REGEX, "")
    .replace(TRAILING_PERCENT_REGEX, "");
}

function mergeParsedFilters(parts: ParsedMemoFilters[]): ParsedMemoFilters {
  const merged: ParsedMemoFilters = { tagIds: [] };
  const tagSet = new Set<string>();

  for (const part of parts) {
    if (part.id) {
      merged.id = part.id;
    }
    if (part.search) {
      merged.search = part.search;
    }
    if (part.dateFrom) {
      merged.dateFrom = part.dateFrom;
    }
    if (part.dateTo) {
      merged.dateTo = part.dateTo;
    }
    for (const tagId of part.tagIds) {
      tagSet.add(tagId);
    }
  }

  merged.tagIds = [...tagSet].sort();
  return merged;
}

function extractMemoFilters(
  options: LoadSubsetOptions | undefined
): ParsedMemoFilters {
  if (!options?.where) {
    return { tagIds: [] };
  }

  const parsed = parseWhereExpression<ParsedMemoFilters>(options.where, {
    handlers: {
      eq: (field, value) => {
        const col = field.at(-1);
        if (col === "id" && typeof value === "string") {
          return { id: value, tagIds: [] };
        }
        return { tagIds: [] };
      },
      gte: (field, value) => {
        const col = field.at(-1);
        if (col === "createdAt" && typeof value === "string") {
          return { dateFrom: value, tagIds: [] };
        }
        return { tagIds: [] };
      },
      lte: (field, value) => {
        const col = field.at(-1);
        if (col === "createdAt" && typeof value === "string") {
          return { dateTo: value, tagIds: [] };
        }
        return { tagIds: [] };
      },
      ilike: (field, value) => {
        const col = field.at(-1);
        if (typeof value !== "string") {
          return { tagIds: [] };
        }
        if (col === "tagKeys") {
          const cleaned = stripLikeWildcards(value).replace(
            BOUNDARY_COMMA_REGEX,
            ""
          );
          return cleaned ? { tagIds: [cleaned] } : { tagIds: [] };
        }
        if (col === "searchText" || col === "content") {
          const cleaned = stripLikeWildcards(value).trim();
          return cleaned ? { search: cleaned, tagIds: [] } : { tagIds: [] };
        }
        return { tagIds: [] };
      },
      and: (...children: ParsedMemoFilters[]) => mergeParsedFilters(children),
    },
    onUnknownOperator: () => ({ tagIds: [] }),
  });

  return parsed ?? { tagIds: [] };
}

function buildFilterSignature(filters: ParsedMemoFilters): string {
  return JSON.stringify({
    id: filters.id ?? null,
    search: filters.search ?? null,
    tagIds: filters.tagIds,
    dateFrom: filters.dateFrom ?? null,
    dateTo: filters.dateTo ?? null,
  });
}

export interface CreateMemosCollectionOptions {
  client: AppRouterClient;
  onMutationSynced?: () => void;
  queryClient: QueryClient;
}

export function createMemosCollection({
  client,
  queryClient,
  onMutationSynced,
}: CreateMemosCollectionOptions) {
  const pagers = new Map<string, CursorPager<MemoItem>>();

  const resetPagers = () => {
    for (const pager of pagers.values()) {
      pager.reset();
    }
    pagers.clear();
  };

  const getPager = (filters: ParsedMemoFilters): CursorPager<MemoItem> => {
    const signature = buildFilterSignature(filters);
    const existing = pagers.get(signature);
    if (existing) {
      return existing;
    }

    const pager = createCursorPager<MemoItem>({
      queryClient,
      queryKey: ["memos", "pages", signature],
      staleTime: 30_000,
      fetchPage: async (cursor) => {
        const result = await client.memos.list({
          cursor,
          limit: DEFAULT_PAGE_SIZE,
          search: filters.search,
          tagIds: filters.tagIds.length > 0 ? filters.tagIds : undefined,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
        });
        return {
          rows: result.items,
          nextCursor: result.nextCursor,
        };
      },
    });

    pagers.set(signature, pager);
    return pager;
  };

  const collection = createCollection(
    queryCollectionOptions({
      id: "memos",
      schema: memoSchema,
      syncMode: "on-demand",
      queryClient,
      staleTime: 30_000,
      getKey: (item) => item.id,
      queryKey: (opts) => {
        if (
          !opts.where &&
          opts.offset === undefined &&
          opts.limit === undefined
        ) {
          return ["memos", "rows"];
        }
        return [
          "memos",
          "rows",
          buildFilterSignature(extractMemoFilters(opts)),
          opts.offset ?? 0,
          opts.limit ?? DEFAULT_PAGE_SIZE,
        ];
      },
      queryFn: async (ctx) => {
        const subset = ctx.meta?.loadSubsetOptions;
        const filters = extractMemoFilters(subset);

        if (filters.id) {
          try {
            const item = await client.memos.getById({ id: filters.id });
            return [item];
          } catch {
            return [];
          }
        }

        const pager = getPager(filters);
        const offset = subset?.offset ?? 0;
        const limit = subset?.limit ?? DEFAULT_PAGE_SIZE;
        return pager.read({ offset, limit }, ctx.signal);
      },
      onInsert: async ({ transaction }) => {
        const createdItems = await Promise.all(
          transaction.mutations.map((mutation) => {
            const meta = (
              mutation.metadata && typeof mutation.metadata === "object"
                ? mutation.metadata
                : undefined
            ) as { rawContent?: string; rawTagIds?: string[] } | undefined;

            return withRetry(() =>
              client.memos.create({
                id: mutation.modified.id,
                content: meta?.rawContent ?? mutation.modified.content,
                tagIds: meta?.rawTagIds ?? mutation.modified.tagIds,
                isPrivate: mutation.modified.isPrivate,
                isPinned: mutation.modified.isPinned,
                createdAt: mutation.modified.createdAt,
              })
            );
          })
        );

        await collection.utils.writeBatch(() => {
          for (const item of createdItems) {
            collection.utils.writeUpsert(item);
          }
        });
        resetPagers();
        onMutationSynced?.();
      },
      onUpdate: async ({ transaction }) => {
        const updatedItems = await Promise.all(
          transaction.mutations.map((mutation) => {
            const meta = (
              mutation.metadata && typeof mutation.metadata === "object"
                ? mutation.metadata
                : undefined
            ) as { privacyToggleOnly?: boolean } | undefined;

            return withRetry(() =>
              client.memos.update({
                id: String(mutation.key),
                content:
                  meta?.privacyToggleOnly ||
                  mutation.changes.content === undefined
                    ? undefined
                    : mutation.modified.content,
                tagIds:
                  meta?.privacyToggleOnly ||
                  mutation.changes.tagIds === undefined
                    ? undefined
                    : mutation.modified.tagIds,
                isPrivate:
                  mutation.changes.isPrivate === undefined
                    ? undefined
                    : mutation.modified.isPrivate,
                isPinned:
                  mutation.changes.isPinned === undefined
                    ? undefined
                    : mutation.modified.isPinned,
              })
            );
          })
        );

        await collection.utils.writeBatch(() => {
          for (const item of updatedItems) {
            collection.utils.writeUpsert(item);
          }
        });
        resetPagers();
        onMutationSynced?.();
      },
      onDelete: async ({ transaction }) => {
        const deletedIds = transaction.mutations.map((mutation) =>
          String(mutation.key)
        );

        await Promise.all(
          deletedIds.map((id) => withRetry(() => client.memos.delete({ id })))
        );

        await collection.utils.writeBatch(() => {
          for (const id of deletedIds) {
            collection.utils.writeDelete(id);
          }
        });
        resetPagers();
        onMutationSynced?.();
      },
    })
  );

  return {
    collection,
    resetPagers,
  };
}

export type MemosCollection = ReturnType<
  typeof createMemosCollection
>["collection"];
