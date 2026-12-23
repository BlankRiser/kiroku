import { isValidTagColor, type TagColor } from "@kiroku/shared/constants/tags";
import type {
  LinkPreviewItem,
  MemoItem,
  MemoListInput,
  MemoListOutput,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import { buildMemoSearchText, buildTagKeys } from "@kiroku/shared/utils/tags";
import { extractUrlsFromMarkdown } from "@kiroku/shared/utils/urls";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";

import type { Database } from "./index";
import { user } from "./schema/auth";
import { linkPreview, memo, memoTag, tag } from "./schema/memos";

export const LOCAL_WORKSPACE_USER_ID = "local-workspace";

interface DecodedCursor {
  createdAt: string;
  id: string;
  isPinned: boolean;
}

function encodeCursor(createdAt: Date, id: string, isPinned: boolean): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id, isPinned }),
    "utf8"
  ).toString("base64url");
}

function decodeCursor(cursor: string): DecodedCursor | null {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8")
    );
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "createdAt" in parsed &&
      "id" in parsed &&
      typeof parsed.createdAt === "string" &&
      typeof parsed.id === "string"
    ) {
      const date = new Date(parsed.createdAt);
      if (!Number.isNaN(date.getTime())) {
        const isPinned =
          "isPinned" in parsed && typeof parsed.isPinned === "boolean"
            ? parsed.isPinned
            : false;
        return { createdAt: parsed.createdAt, id: parsed.id, isPinned };
      }
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeTagColor(color: string): TagColor {
  return isValidTagColor(color) ? color : "sage";
}

export async function ensureWorkspaceUser(
  db: Database,
  userId: string
): Promise<string> {
  if (userId !== LOCAL_WORKSPACE_USER_ID) {
    return userId;
  }

  await db
    .insert(user)
    .values({
      id: LOCAL_WORKSPACE_USER_ID,
      name: "Personal Workspace",
      email: "workspace@kiroku.local",
      emailVerified: true,
    })
    .onConflictDoNothing({ target: user.id });

  return LOCAL_WORKSPACE_USER_ID;
}

async function fetchTagsByMemo(
  db: Database,
  memoIds: string[]
): Promise<Map<string, { ids: string[]; names: string[] }>> {
  const tagsByMemo = new Map<string, { ids: string[]; names: string[] }>();
  const tagRows = await db
    .select({
      memoId: memoTag.memoId,
      tagId: tag.id,
      tagName: tag.name,
    })
    .from(memoTag)
    .innerJoin(tag, eq(memoTag.tagId, tag.id))
    .where(inArray(memoTag.memoId, memoIds));

  for (const row of tagRows) {
    const existing = tagsByMemo.get(row.memoId);
    if (existing) {
      existing.ids.push(row.tagId);
      existing.names.push(row.tagName);
    } else {
      tagsByMemo.set(row.memoId, {
        ids: [row.tagId],
        names: [row.tagName],
      });
    }
  }
  return tagsByMemo;
}

async function hydrateMemos(
  db: Database,
  rows: (typeof memo.$inferSelect)[],
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const privateUnlocked = Boolean(options.privateUnlocked);
  const allMemoIds = rows.map((row) => row.id);
  const visibleRows = rows.filter((row) => !row.isPrivate || privateUnlocked);
  const visibleMemoIds = visibleRows.map((row) => row.id);

  const tagsByMemo = await fetchTagsByMemo(db, allMemoIds);

  // Gather any cached link preview text only for unlocked/public memos
  const allUrls = new Set<string>();
  const urlsByMemo = new Map<string, string[]>();
  for (const row of visibleRows) {
    const urls = extractUrlsFromMarkdown(row.content);
    urlsByMemo.set(row.id, urls);
    for (const url of urls) {
      allUrls.add(url);
    }
  }

  const previewTextByUrl = new Map<string, string>();
  if (allUrls.size > 0) {
    const previews = await db
      .select({
        url: linkPreview.url,
        title: linkPreview.title,
        description: linkPreview.description,
        siteName: linkPreview.siteName,
      })
      .from(linkPreview)
      .where(inArray(linkPreview.url, [...allUrls]));

    for (const preview of previews) {
      const combined = [preview.title, preview.description, preview.siteName]
        .filter(Boolean)
        .join(" ");
      if (combined) {
        previewTextByUrl.set(preview.url, combined);
      }
    }
  }

  const replyCounts = new Map<string, number>();
  if (visibleMemoIds.length > 0) {
    const replyRows = await db
      .select({
        parentId: memo.parentId,
        total: count(memo.id),
      })
      .from(memo)
      .where(
        and(inArray(memo.parentId, visibleMemoIds), isNull(memo.deletedAt))
      )
      .groupBy(memo.parentId);

    for (const row of replyRows) {
      if (row.parentId) {
        replyCounts.set(row.parentId, Number(row.total ?? 0));
      }
    }
  }

  return rows.map((row) => {
    const isLocked = row.isPrivate && !privateUnlocked;
    const archivedAt = row.archivedAt ? row.archivedAt.toISOString() : null;
    const deletedAt = row.deletedAt ? row.deletedAt.toISOString() : null;
    const tagInfo = tagsByMemo.get(row.id) ?? { ids: [], names: [] };
    if (isLocked) {
      return {
        id: row.id,
        userId: row.userId,
        parentId: row.parentId ?? null,
        replyCount: 0,
        content: "",
        tagIds: tagInfo.ids,
        tagKeys: buildTagKeys(tagInfo.ids),
        searchText: "",
        isPrivate: true,
        isLocked: true,
        isPinned: row.isPinned,
        archivedAt,
        deletedAt,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        editedAt: row.editedAt ? row.editedAt.toISOString() : null,
      };
    }

    const memoUrls = urlsByMemo.get(row.id) ?? [];
    const linkText = memoUrls
      .map((url) => previewTextByUrl.get(url) ?? "")
      .filter(Boolean);

    return {
      id: row.id,
      userId: row.userId,
      parentId: row.parentId ?? null,
      replyCount: replyCounts.get(row.id) ?? 0,
      content: row.content,
      tagIds: tagInfo.ids,
      tagKeys: buildTagKeys(tagInfo.ids),
      searchText: buildMemoSearchText(row.content, tagInfo.names, linkText),
      isPrivate: row.isPrivate,
      isLocked: false,
      isPinned: row.isPinned,
      archivedAt,
      deletedAt,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    };
  });
}

function buildSearchCondition(db: Database, trimmedSearch: string) {
  const pattern = `%${trimmedSearch}%`;
  return or(
    ilike(memo.content, pattern),
    exists(
      db
        .select({ one: sql`1` })
        .from(memoTag)
        .innerJoin(tag, eq(memoTag.tagId, tag.id))
        .where(and(eq(memoTag.memoId, memo.id), ilike(tag.name, pattern)))
    ),
    exists(
      db
        .select({ one: sql`1` })
        .from(linkPreview)
        .where(
          and(
            sql`${memo.content} ILIKE '%' || ${linkPreview.url} || '%'`,
            or(
              ilike(linkPreview.title, pattern),
              ilike(linkPreview.description, pattern),
              ilike(linkPreview.siteName, pattern)
            )
          )
        )
    )
  );
}

function buildCursorCondition(cursor: string | undefined) {
  const decoded = cursor ? decodeCursor(cursor) : null;
  if (!decoded) {
    return;
  }

  const cursorDate = new Date(decoded.createdAt);
  const olderCreatedCondition = or(
    lt(memo.createdAt, cursorDate),
    and(eq(memo.createdAt, cursorDate), lt(memo.id, decoded.id))
  );

  if (decoded.isPinned) {
    return or(
      and(eq(memo.isPinned, true), olderCreatedCondition),
      eq(memo.isPinned, false)
    );
  }
  return and(eq(memo.isPinned, false), olderCreatedCondition);
}

function buildContentFilterCondition(
  contentFilter: MemoListInput["contentFilter"]
) {
  switch (contentFilter) {
    case "links":
      return ilike(memo.content, "%http%");
    case "media":
      return or(
        ilike(memo.content, "%.png%"),
        ilike(memo.content, "%.jpg%"),
        ilike(memo.content, "%.jpeg%"),
        ilike(memo.content, "%.webp%"),
        ilike(memo.content, "%.gif%"),
        ilike(memo.content, "%.mp4%"),
        ilike(memo.content, "%.webm%"),
        ilike(memo.content, "%/api/uploads/%")
      );
    case "tasks":
      return or(
        ilike(memo.content, "%- [ ]%"),
        ilike(memo.content, "%- [x]%"),
        ilike(memo.content, "%* [ ]%"),
        ilike(memo.content, "%* [x]%")
      );
    case "pinned":
      return eq(memo.isPinned, true);
    case "private":
      return eq(memo.isPrivate, true);
    default:
      return;
  }
}

function buildDateRangeConditions(dateFrom?: string, dateTo?: string) {
  const rangeConditions: ReturnType<typeof gte>[] = [];
  if (dateFrom) {
    const fromDate = new Date(dateFrom);
    if (!Number.isNaN(fromDate.getTime())) {
      rangeConditions.push(gte(memo.createdAt, fromDate));
    }
  }
  if (dateTo) {
    const toDate = new Date(dateTo);
    if (!Number.isNaN(toDate.getTime())) {
      rangeConditions.push(lte(memo.createdAt, toDate));
    }
  }
  return rangeConditions;
}

function buildListMemoConditions(
  db: Database,
  userId: string,
  input: MemoListInput,
  options: { privateUnlocked?: boolean } = {}
) {
  const conditions = [eq(memo.userId, userId)];

  if (input.parentId) {
    conditions.push(eq(memo.parentId, input.parentId));
  } else {
    conditions.push(isNull(memo.parentId));
  }

  const status = input.status ?? "active";
  if (status === "trashed") {
    conditions.push(isNotNull(memo.deletedAt));
  } else if (status === "archived") {
    conditions.push(isNotNull(memo.archivedAt), isNull(memo.deletedAt));
  } else {
    conditions.push(isNull(memo.archivedAt), isNull(memo.deletedAt));
  }

  const contentCondition = buildContentFilterCondition(input.contentFilter);
  if (contentCondition) {
    conditions.push(contentCondition);
  }

  const cursorCondition = buildCursorCondition(input.cursor);
  if (cursorCondition) {
    conditions.push(cursorCondition);
  }

  conditions.push(...buildDateRangeConditions(input.dateFrom, input.dateTo));

  const trimmedSearch = input.search?.trim();
  if (!options.privateUnlocked && trimmedSearch) {
    // Do not leak private memo content via text search while locked
    conditions.push(eq(memo.isPrivate, false));
  }

  for (const tagId of input.tagIds ?? []) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(memoTag)
          .where(and(eq(memoTag.memoId, memo.id), eq(memoTag.tagId, tagId)))
      )
    );
  }

  if (trimmedSearch) {
    const searchCondition = buildSearchCondition(db, trimmedSearch);
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  return conditions;
}

export async function listMemos(
  db: Database,
  userId: string,
  input: MemoListInput,
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoListOutput> {
  const limit = Math.min(Math.max(input.limit ?? 30, 1), 100);
  const conditions = buildListMemoConditions(db, userId, input, options);

  const rows = await db
    .select()
    .from(memo)
    .where(and(...conditions))
    .orderBy(desc(memo.isPinned), desc(memo.createdAt), desc(memo.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const items = await hydrateMemos(db, pageRows, options);
  const lastRow = pageRows.at(-1);

  return {
    items,
    nextCursor:
      hasMore && lastRow
        ? encodeCursor(lastRow.createdAt, lastRow.id, lastRow.isPinned)
        : null,
  };
}

export async function getMemoById(
  db: Database,
  userId: string,
  memoId: string,
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoItem | null> {
  const [row] = await db
    .select()
    .from(memo)
    .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
    .limit(1);

  if (!row) {
    return null;
  }

  const hydrated = await hydrateMemos(db, [row], options);
  return hydrated[0] ?? null;
}

export async function getMemoPrivacyInfo(
  db: Database,
  userId: string,
  memoId: string
): Promise<{ exists: boolean; isPrivate: boolean }> {
  const [row] = await db
    .select({ isPrivate: memo.isPrivate })
    .from(memo)
    .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
    .limit(1);

  if (!row) {
    return { exists: false, isPrivate: false };
  }

  return { exists: true, isPrivate: row.isPrivate };
}

export async function createMemo(
  db: Database,
  userId: string,
  input: {
    id?: string;
    parentId?: string | null;
    content: string;
    tagIds?: string[];
    isPrivate?: boolean;
    isPinned?: boolean;
    createdAt?: string;
  },
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoItem> {
  await ensureWorkspaceUser(db, userId);

  const memoId = input.id ?? crypto.randomUUID();

  // Idempotency: if a retry sends the same client-generated ID for the same user, return existing memo.
  const existing = await getMemoById(db, userId, memoId, options);
  if (existing) {
    return existing;
  }

  const parsedCreatedAt = input.createdAt
    ? new Date(input.createdAt)
    : new Date();
  const createdAt = Number.isNaN(parsedCreatedAt.getTime())
    ? new Date()
    : parsedCreatedAt;

  await db.insert(memo).values({
    id: memoId,
    userId,
    parentId: input.parentId ?? null,
    content: input.content,
    isPrivate: Boolean(input.isPrivate),
    isPinned: Boolean(input.isPinned),
    createdAt,
    updatedAt: createdAt,
    editedAt: null,
  });

  if (input.tagIds && input.tagIds.length > 0) {
    const ownedTags = await db
      .select({ id: tag.id })
      .from(tag)
      .where(and(eq(tag.userId, userId), inArray(tag.id, input.tagIds)));

    if (ownedTags.length > 0) {
      await db
        .insert(memoTag)
        .values(
          ownedTags.map((owned) => ({
            memoId,
            tagId: owned.id,
          }))
        )
        .onConflictDoNothing();
    }
  }

  const created = await getMemoById(db, userId, memoId, options);
  if (!created) {
    throw new Error("Failed to load created memo");
  }
  return created;
}

function resolveOptionalTimestamp(
  nextValue: string | null | undefined,
  existingValue: Date | null
): Date | null {
  if (nextValue === undefined) {
    return existingValue;
  }
  return nextValue ? new Date(nextValue) : null;
}

export async function updateMemo(
  db: Database,
  userId: string,
  input: {
    id: string;
    content?: string;
    tagIds?: string[];
    isPrivate?: boolean;
    isPinned?: boolean;
    archivedAt?: string | null;
    deletedAt?: string | null;
  },
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoItem | null> {
  const [existing] = await db
    .select()
    .from(memo)
    .where(and(eq(memo.id, input.id), eq(memo.userId, userId)))
    .limit(1);

  if (!existing) {
    return null;
  }

  const now = new Date();
  const contentChanged =
    input.content !== undefined && input.content !== existing.content;
  const privacyChanged =
    input.isPrivate !== undefined && input.isPrivate !== existing.isPrivate;
  const pinChanged =
    input.isPinned !== undefined && input.isPinned !== existing.isPinned;
  const archiveChanged = input.archivedAt !== undefined;
  const deleteChanged = input.deletedAt !== undefined;

  if (
    contentChanged ||
    privacyChanged ||
    pinChanged ||
    archiveChanged ||
    deleteChanged
  ) {
    const nextArchivedAt = resolveOptionalTimestamp(
      input.archivedAt,
      existing.archivedAt
    );
    const nextDeletedAt = resolveOptionalTimestamp(
      input.deletedAt,
      existing.deletedAt
    );

    await db
      .update(memo)
      .set({
        content: contentChanged ? input.content : existing.content,
        isPrivate:
          input.isPrivate === undefined ? existing.isPrivate : input.isPrivate,
        isPinned:
          input.isPinned === undefined ? existing.isPinned : input.isPinned,
        archivedAt: nextArchivedAt,
        deletedAt: nextDeletedAt,
        updatedAt: now,
        editedAt: contentChanged ? now : existing.editedAt,
      })
      .where(and(eq(memo.id, input.id), eq(memo.userId, userId)));
  }

  if (input.tagIds !== undefined) {
    await db.delete(memoTag).where(eq(memoTag.memoId, input.id));

    if (input.tagIds.length > 0) {
      const ownedTags = await db
        .select({ id: tag.id })
        .from(tag)
        .where(and(eq(tag.userId, userId), inArray(tag.id, input.tagIds)));

      if (ownedTags.length > 0) {
        await db
          .insert(memoTag)
          .values(
            ownedTags.map((owned) => ({
              memoId: input.id,
              tagId: owned.id,
            }))
          )
          .onConflictDoNothing();
      }
    }
  }

  return getMemoById(db, userId, input.id, options);
}

export interface UploadMediaRef {
  filename: string;
  userId: string;
}

const UPLOAD_PATH_REGEX = /\/api\/uploads\/([^/\s)>\]"']+)\/([^\s?#)>\]"']+)/g;

async function findUnreferencedUploadMedia(
  db: Database,
  workspaceUserId: string,
  deletedContents: readonly string[]
): Promise<UploadMediaRef[]> {
  const candidates = new Map<string, UploadMediaRef>();
  for (const content of deletedContents) {
    UPLOAD_PATH_REGEX.lastIndex = 0;
    let match = UPLOAD_PATH_REGEX.exec(content);
    while (match !== null) {
      const [, rawUser, rawFile] = match;
      if (rawUser && rawFile) {
        const userId = decodeURIComponent(rawUser);
        const filename = decodeURIComponent(rawFile);
        candidates.set(`${userId}/${filename}`, { userId, filename });
      }
      match = UPLOAD_PATH_REGEX.exec(content);
    }
  }

  if (candidates.size === 0) {
    return [];
  }

  const remainingMatches = await Promise.all(
    Array.from(candidates.values()).map(async (ref) => {
      const encodedUser = encodeURIComponent(ref.userId);
      const encodedFile = encodeURIComponent(ref.filename);
      const [stillUsed] = await db
        .select({ id: memo.id })
        .from(memo)
        .where(
          and(
            eq(memo.userId, workspaceUserId),
            or(
              ilike(
                memo.content,
                `%/api/uploads/${ref.userId}/${ref.filename}%`
              ),
              ilike(
                memo.content,
                `%/api/uploads/${encodedUser}/${encodedFile}%`
              )
            )
          )
        )
        .limit(1);
      return stillUsed ? null : ref;
    })
  );

  return remainingMatches.filter((item): item is UploadMediaRef =>
    Boolean(item)
  );
}

export async function deleteMemo(
  db: Database,
  userId: string,
  memoId: string,
  options: { permanent?: boolean } = {}
): Promise<{ deleted: boolean; unreferencedMedia: UploadMediaRef[] }> {
  if (options.permanent) {
    const rowsToDelete = await db
      .select({ content: memo.content })
      .from(memo)
      .where(
        and(
          eq(memo.userId, userId),
          or(eq(memo.id, memoId), eq(memo.parentId, memoId))
        )
      );

    await db
      .delete(memo)
      .where(and(eq(memo.parentId, memoId), eq(memo.userId, userId)));

    const deleted = await db
      .delete(memo)
      .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
      .returning({ id: memo.id });

    if (deleted.length === 0) {
      return { deleted: false, unreferencedMedia: [] };
    }

    const unreferencedMedia = await findUnreferencedUploadMedia(
      db,
      userId,
      rowsToDelete.map((r) => r.content)
    );
    return { deleted: true, unreferencedMedia };
  }

  const now = new Date();
  const updated = await db
    .update(memo)
    .set({ deletedAt: now, isPinned: false, updatedAt: now })
    .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
    .returning({ id: memo.id });

  return { deleted: updated.length > 0, unreferencedMedia: [] };
}

export async function emptyTrashMemos(
  db: Database,
  userId: string
): Promise<{ deletedCount: number; unreferencedMedia: UploadMediaRef[] }> {
  const trashedRows = await db
    .select({ id: memo.id, content: memo.content })
    .from(memo)
    .where(and(eq(memo.userId, userId), isNotNull(memo.deletedAt)));

  if (trashedRows.length === 0) {
    return { deletedCount: 0, unreferencedMedia: [] };
  }

  const trashedIds = trashedRows.map((row) => row.id);
  const childRows = await db
    .select({ content: memo.content })
    .from(memo)
    .where(and(eq(memo.userId, userId), inArray(memo.parentId, trashedIds)));

  await db
    .delete(memo)
    .where(and(eq(memo.userId, userId), inArray(memo.parentId, trashedIds)));

  const deleted = await db
    .delete(memo)
    .where(and(eq(memo.userId, userId), isNotNull(memo.deletedAt)))
    .returning({ id: memo.id });

  const unreferencedMedia = await findUnreferencedUploadMedia(db, userId, [
    ...trashedRows.map((r) => r.content),
    ...childRows.map((r) => r.content),
  ]);

  return { deletedCount: deleted.length, unreferencedMedia };
}

export async function listThreadMemos(
  db: Database,
  userId: string,
  parentId: string,
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoItem[]> {
  const rows = await db
    .select()
    .from(memo)
    .where(
      and(
        eq(memo.userId, userId),
        eq(memo.parentId, parentId),
        isNull(memo.deletedAt)
      )
    )
    .orderBy(asc(memo.createdAt), asc(memo.id));

  return hydrateMemos(db, rows, options);
}

export async function getMemoActivityHeatmap(
  db: Database,
  userId: string,
  days = 140
): Promise<{ count: number; date: string }[]> {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - days);

  const rows = await db
    .select({
      createdAt: memo.createdAt,
    })
    .from(memo)
    .where(
      and(
        eq(memo.userId, userId),
        isNull(memo.deletedAt),
        gte(memo.createdAt, since)
      )
    );

  const countsByDate = new Map<string, number>();
  for (const row of rows) {
    const dayKey = row.createdAt.toISOString().slice(0, 10);
    countsByDate.set(dayKey, (countsByDate.get(dayKey) ?? 0) + 1);
  }

  return [...countsByDate.entries()]
    .map(([date, total]) => ({ date, count: total }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function listTags(
  db: Database,
  userId: string
): Promise<TagItem[]> {
  const rows = await db
    .select({
      id: tag.id,
      userId: tag.userId,
      name: tag.name,
      color: tag.color,
      createdAt: tag.createdAt,
      updatedAt: tag.updatedAt,
      memoCount: count(memoTag.memoId),
    })
    .from(tag)
    .leftJoin(memoTag, eq(tag.id, memoTag.tagId))
    .where(eq(tag.userId, userId))
    .groupBy(tag.id)
    .orderBy(tag.name);

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.name,
    color: normalizeTagColor(row.color),
    memoCount: Number(row.memoCount ?? 0),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createTag(
  db: Database,
  userId: string,
  input: { id?: string; name: string; color: TagColor }
): Promise<TagItem> {
  await ensureWorkspaceUser(db, userId);

  const trimmedName = input.name.trim();
  const [existingByName] = await db
    .select()
    .from(tag)
    .where(
      and(
        eq(tag.userId, userId),
        sql`lower(${tag.name}) = lower(${trimmedName})`
      )
    )
    .limit(1);

  if (existingByName) {
    const allTags = await listTags(db, userId);
    const match = allTags.find((item) => item.id === existingByName.id);
    if (match) {
      return match;
    }
  }

  const id = input.id ?? crypto.randomUUID();
  const now = new Date();

  const [inserted] = await db
    .insert(tag)
    .values({
      id,
      userId,
      name: trimmedName,
      color: input.color,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: tag.id })
    .returning();

  const row =
    inserted ??
    (
      await db
        .select()
        .from(tag)
        .where(and(eq(tag.id, id), eq(tag.userId, userId)))
        .limit(1)
    )[0];

  if (!row) {
    throw new Error("Failed to create tag");
  }

  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    color: normalizeTagColor(row.color),
    memoCount: 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateTag(
  db: Database,
  userId: string,
  input: { id: string; name?: string; color?: TagColor }
): Promise<TagItem | null> {
  const [existing] = await db
    .select()
    .from(tag)
    .where(and(eq(tag.id, input.id), eq(tag.userId, userId)))
    .limit(1);

  if (!existing) {
    return null;
  }

  const nextName = input.name?.trim() ?? existing.name;
  const nextColor = input.color ?? normalizeTagColor(existing.color);

  await db
    .update(tag)
    .set({
      name: nextName,
      color: nextColor,
      updatedAt: new Date(),
    })
    .where(and(eq(tag.id, input.id), eq(tag.userId, userId)));

  const allTags = await listTags(db, userId);
  return allTags.find((item) => item.id === input.id) ?? null;
}

export async function deleteTag(
  db: Database,
  userId: string,
  tagId: string
): Promise<boolean> {
  const deleted = await db
    .delete(tag)
    .where(and(eq(tag.id, tagId), eq(tag.userId, userId)))
    .returning({ id: tag.id });

  return deleted.length > 0;
}

export async function assignTagToMemo(
  db: Database,
  userId: string,
  memoId: string,
  tagId: string
): Promise<MemoItem | null> {
  const [memoRow] = await db
    .select({ id: memo.id })
    .from(memo)
    .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
    .limit(1);

  const [tagRow] = await db
    .select({ id: tag.id })
    .from(tag)
    .where(and(eq(tag.id, tagId), eq(tag.userId, userId)))
    .limit(1);

  if (!(memoRow && tagRow)) {
    return null;
  }

  await db.insert(memoTag).values({ memoId, tagId }).onConflictDoNothing();

  return getMemoById(db, userId, memoId);
}

export async function removeTagFromMemo(
  db: Database,
  userId: string,
  memoId: string,
  tagId: string
): Promise<MemoItem | null> {
  const [memoRow] = await db
    .select({ id: memo.id })
    .from(memo)
    .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
    .limit(1);

  if (!memoRow) {
    return null;
  }

  await db
    .delete(memoTag)
    .where(and(eq(memoTag.memoId, memoId), eq(memoTag.tagId, tagId)));

  return getMemoById(db, userId, memoId);
}

export async function getCachedLinkPreviews(
  db: Database,
  urls: readonly string[]
): Promise<Map<string, LinkPreviewItem>> {
  if (urls.length === 0) {
    return new Map();
  }

  const rows = await db
    .select()
    .from(linkPreview)
    .where(inArray(linkPreview.url, [...urls]));

  const map = new Map<string, LinkPreviewItem>();
  for (const row of rows) {
    map.set(row.url, {
      url: row.url,
      title: row.title,
      description: row.description,
      image: row.image,
      favicon: row.favicon,
      siteName: row.siteName,
      domain: row.domain,
      status: row.status === "error" ? "error" : "ok",
      location: row.location ?? null,
      richMeta: row.richMeta ?? null,
      fetchedAt: row.fetchedAt.toISOString(),
    });
  }
  return map;
}

export async function upsertLinkPreview(
  db: Database,
  preview: Omit<LinkPreviewItem, "fetchedAt">
): Promise<LinkPreviewItem> {
  const now = new Date();
  const [row] = await db
    .insert(linkPreview)
    .values({
      url: preview.url,
      title: preview.title,
      description: preview.description,
      image: preview.image,
      favicon: preview.favicon,
      siteName: preview.siteName,
      domain: preview.domain,
      status: preview.status,
      location: preview.location ?? null,
      richMeta: preview.richMeta ?? null,
      fetchedAt: now,
    })
    .onConflictDoUpdate({
      target: linkPreview.url,
      set: {
        title: preview.title,
        description: preview.description,
        image: preview.image,
        favicon: preview.favicon,
        siteName: preview.siteName,
        domain: preview.domain,
        status: preview.status,
        location: preview.location ?? null,
        richMeta: preview.richMeta ?? null,
        fetchedAt: now,
      },
    })
    .returning();

  return {
    url: row?.url ?? preview.url,
    title: row?.title ?? preview.title,
    description: row?.description ?? preview.description,
    image: row?.image ?? preview.image,
    favicon: row?.favicon ?? preview.favicon,
    siteName: row?.siteName ?? preview.siteName,
    domain: row?.domain ?? preview.domain,
    status: row?.status === "error" ? "error" : "ok",
    location: row?.location ?? preview.location ?? null,
    richMeta: row?.richMeta ?? preview.richMeta ?? null,
    fetchedAt: (row?.fetchedAt ?? now).toISOString(),
  };
}

export interface CsvMemoTagEntry {
  color: TagColor;
  name: string;
}

export interface CsvMemoRow {
  content: string;
  createdAt: string;
  editedAt: string | null;
  id: string;
  isPinned: boolean;
  isPrivate: boolean;
  tags: CsvMemoTagEntry[];
  updatedAt: string;
}

export async function exportMemosForCsv(
  db: Database,
  userId: string,
  options: { privateUnlocked?: boolean } = {}
): Promise<{ memos: CsvMemoRow[]; skippedLockedCount: number }> {
  const privateUnlocked = Boolean(options.privateUnlocked);
  const rows = await db
    .select()
    .from(memo)
    .where(eq(memo.userId, userId))
    .orderBy(desc(memo.isPinned), desc(memo.createdAt), desc(memo.id));

  const visibleRows = privateUnlocked
    ? rows
    : rows.filter((row) => !row.isPrivate);
  const skippedLockedCount = rows.length - visibleRows.length;

  const memoIds = visibleRows.map((row) => row.id);
  const tagsByMemo = new Map<string, CsvMemoTagEntry[]>();

  if (memoIds.length > 0) {
    const tagRows = await db
      .select({
        memoId: memoTag.memoId,
        name: tag.name,
        color: tag.color,
      })
      .from(memoTag)
      .innerJoin(tag, eq(memoTag.tagId, tag.id))
      .where(inArray(memoTag.memoId, memoIds));

    for (const row of tagRows) {
      const list = tagsByMemo.get(row.memoId) ?? [];
      list.push({ name: row.name, color: normalizeTagColor(row.color) });
      tagsByMemo.set(row.memoId, list);
    }
  }

  return {
    skippedLockedCount,
    memos: visibleRows.map((row) => ({
      id: row.id,
      content: row.content,
      tags: tagsByMemo.get(row.id) ?? [],
      isPrivate: row.isPrivate,
      isPinned: row.isPinned,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    })),
  };
}

function parseSafeDate(raw: string | null | undefined): Date | null {
  if (!raw) {
    return null;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export interface CsvImportItemInput {
  content: string;
  createdAt?: string;
  editedAt?: string | null;
  id?: string;
  isPinned?: boolean;
  isPrivate?: boolean;
  tags?: { color?: string; name: string }[];
  updatedAt?: string;
}

async function loadExistingMemoOwnership(
  db: Database,
  userId: string,
  items: readonly CsvImportItemInput[]
): Promise<{ existingIds: Set<string>; otherOwnerIds: Set<string> }> {
  const existingIds = new Set<string>();
  const otherOwnerIds = new Set<string>();
  const candidateIds = items
    .map((item) => item.id?.trim())
    .filter((id): id is string => Boolean(id));

  if (candidateIds.length === 0) {
    return { existingIds, otherOwnerIds };
  }

  const existingMemos = await db
    .select({ id: memo.id, userId: memo.userId })
    .from(memo)
    .where(inArray(memo.id, candidateIds));

  for (const row of existingMemos) {
    if (row.userId === userId) {
      existingIds.add(row.id);
    } else {
      otherOwnerIds.add(row.id);
    }
  }
  return { existingIds, otherOwnerIds };
}

function resolveImportMemoId(
  candidateId: string | undefined,
  otherOwnerIds: Set<string>
): string {
  if (candidateId && !otherOwnerIds.has(candidateId)) {
    return candidateId;
  }
  return crypto.randomUUID();
}

function collectMemoTagRelations(params: {
  memoId: string;
  newTagRows: Array<{
    color: TagColor;
    id: string;
    name: string;
    userId: string;
  }>;
  rawTags: readonly { color?: string; name: string }[];
  tagIdByLowerName: Map<string, string>;
  userId: string;
}): Array<{ memoId: string; tagId: string }> {
  const relations: Array<{ memoId: string; tagId: string }> = [];
  const seenTagIds = new Set<string>();

  for (const rawTag of params.rawTags) {
    const tagName = rawTag.name.trim().slice(0, 64);
    if (!tagName) {
      continue;
    }
    const key = tagName.toLowerCase();
    let tagId = params.tagIdByLowerName.get(key);
    if (!tagId) {
      tagId = crypto.randomUUID();
      params.newTagRows.push({
        id: tagId,
        userId: params.userId,
        name: tagName,
        color: normalizeTagColor(rawTag.color ?? "sage"),
      });
      params.tagIdByLowerName.set(key, tagId);
    }
    if (!seenTagIds.has(tagId)) {
      seenTagIds.add(tagId);
      relations.push({ memoId: params.memoId, tagId });
    }
  }

  return relations;
}

export async function importMemosFromCsv(
  db: Database,
  userId: string,
  items: readonly CsvImportItemInput[],
  options: { allowPrivate?: boolean } = {}
): Promise<{
  createdTagsCount: number;
  importedCount: number;
  skippedCount: number;
}> {
  await ensureWorkspaceUser(db, userId);

  const existingTags = await db
    .select({ id: tag.id, name: tag.name })
    .from(tag)
    .where(eq(tag.userId, userId));
  const tagIdByLowerName = new Map<string, string>(
    existingTags.map((t) => [t.name.trim().toLowerCase(), t.id])
  );
  const { existingIds, otherOwnerIds } = await loadExistingMemoOwnership(
    db,
    userId,
    items
  );

  const newTagRows: Array<{
    color: TagColor;
    id: string;
    name: string;
    userId: string;
  }> = [];
  const newMemoRows: Array<{
    content: string;
    createdAt: Date;
    editedAt: Date | null;
    id: string;
    isPinned: boolean;
    isPrivate: boolean;
    updatedAt: Date;
    userId: string;
  }> = [];
  const newMemoTagRows: Array<{ memoId: string; tagId: string }> = [];
  let skippedCount = 0;

  for (const item of items) {
    const trimmedContent = item.content.trim();
    const candidateId = item.id?.trim();
    if (!trimmedContent || (candidateId && existingIds.has(candidateId))) {
      skippedCount += 1;
      continue;
    }

    const memoId = resolveImportMemoId(candidateId, otherOwnerIds);
    existingIds.add(memoId);

    const createdAt = parseSafeDate(item.createdAt) ?? new Date();
    const updatedAt = parseSafeDate(item.updatedAt) ?? createdAt;

    newMemoRows.push({
      id: memoId,
      userId,
      content: trimmedContent,
      isPrivate: Boolean(options.allowPrivate && item.isPrivate),
      isPinned: Boolean(item.isPinned),
      createdAt,
      updatedAt,
      editedAt: parseSafeDate(item.editedAt),
    });

    if (item.tags && item.tags.length > 0) {
      newMemoTagRows.push(
        ...collectMemoTagRelations({
          memoId,
          rawTags: item.tags,
          tagIdByLowerName,
          newTagRows,
          userId,
        })
      );
    }
  }

  if (newTagRows.length > 0) {
    await db.insert(tag).values(newTagRows);
  }
  if (newMemoRows.length > 0) {
    await db.insert(memo).values(newMemoRows);
  }
  if (newMemoTagRows.length > 0) {
    await db.insert(memoTag).values(newMemoTagRows).onConflictDoNothing();
  }

  return {
    importedCount: newMemoRows.length,
    skippedCount,
    createdTagsCount: newTagRows.length,
  };
}
