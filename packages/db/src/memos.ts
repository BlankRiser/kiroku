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
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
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

async function hydrateMemos(
  db: Database,
  rows: (typeof memo.$inferSelect)[],
  options: { privateUnlocked?: boolean } = {}
): Promise<MemoItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const privateUnlocked = Boolean(options.privateUnlocked);
  const visibleRows = rows.filter((row) => !row.isPrivate || privateUnlocked);
  const visibleMemoIds = visibleRows.map((row) => row.id);

  const tagsByMemo = new Map<string, { ids: string[]; names: string[] }>();
  if (visibleMemoIds.length > 0) {
    const tagRows = await db
      .select({
        memoId: memoTag.memoId,
        tagId: tag.id,
        tagName: tag.name,
      })
      .from(memoTag)
      .innerJoin(tag, eq(memoTag.tagId, tag.id))
      .where(inArray(memoTag.memoId, visibleMemoIds));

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
  }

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

  return rows.map((row) => {
    const isLocked = row.isPrivate && !privateUnlocked;
    if (isLocked) {
      return {
        id: row.id,
        userId: row.userId,
        content: "",
        tagIds: [],
        tagKeys: "",
        searchText: "",
        isPrivate: true,
        isLocked: true,
        isPinned: row.isPinned,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        editedAt: row.editedAt ? row.editedAt.toISOString() : null,
      };
    }

    const tagInfo = tagsByMemo.get(row.id) ?? { ids: [], names: [] };
    const memoUrls = urlsByMemo.get(row.id) ?? [];
    const linkText = memoUrls
      .map((url) => previewTextByUrl.get(url) ?? "")
      .filter(Boolean);

    return {
      id: row.id,
      userId: row.userId,
      content: row.content,
      tagIds: tagInfo.ids,
      tagKeys: buildTagKeys(tagInfo.ids),
      searchText: buildMemoSearchText(row.content, tagInfo.names, linkText),
      isPrivate: row.isPrivate,
      isLocked: false,
      isPinned: row.isPinned,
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

function buildListMemoConditions(
  db: Database,
  userId: string,
  input: MemoListInput,
  options: { privateUnlocked?: boolean } = {}
) {
  const conditions = [eq(memo.userId, userId)];

  const cursorCondition = buildCursorCondition(input.cursor);
  if (cursorCondition) {
    conditions.push(cursorCondition);
  }

  if (input.dateFrom) {
    const fromDate = new Date(input.dateFrom);
    if (!Number.isNaN(fromDate.getTime())) {
      conditions.push(gte(memo.createdAt, fromDate));
    }
  }

  if (input.dateTo) {
    const toDate = new Date(input.dateTo);
    if (!Number.isNaN(toDate.getTime())) {
      conditions.push(lte(memo.createdAt, toDate));
    }
  }

  const trimmedSearch = input.search?.trim();
  const hasTagFilter = Boolean(input.tagIds && input.tagIds.length > 0);
  if (!options.privateUnlocked && (trimmedSearch || hasTagFilter)) {
    // Do not leak private memo existence via content search or tag filters while locked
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

export async function updateMemo(
  db: Database,
  userId: string,
  input: {
    id: string;
    content?: string;
    tagIds?: string[];
    isPrivate?: boolean;
    isPinned?: boolean;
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

  if (contentChanged || privacyChanged || pinChanged) {
    await db
      .update(memo)
      .set({
        content: contentChanged ? input.content : existing.content,
        isPrivate:
          input.isPrivate === undefined ? existing.isPrivate : input.isPrivate,
        isPinned:
          input.isPinned === undefined ? existing.isPinned : input.isPinned,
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

export async function deleteMemo(
  db: Database,
  userId: string,
  memoId: string
): Promise<boolean> {
  const deleted = await db
    .delete(memo)
    .where(and(eq(memo.id, memoId), eq(memo.userId, userId)))
    .returning({ id: memo.id });

  return deleted.length > 0;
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
    fetchedAt: (row?.fetchedAt ?? now).toISOString(),
  };
}
