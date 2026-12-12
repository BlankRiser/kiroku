import {
  TODO_LIST_COLORS,
  TODO_STATUSES,
  TODO_WHEN_BUCKETS,
  type TodoChecklistItem,
  type TodoItem,
  type TodoListColor,
  type TodoListItem,
  type TodoStatus,
  type TodoWhenBucket,
} from "@kiroku/shared/schemas/todo";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";

import type { Database } from "./index";
import { ensureWorkspaceUser } from "./memos";
import { tag } from "./schema/memos";
import { todo, todoList, todoTag } from "./schema/todos";

function normalizeListColor(color: string): TodoListColor {
  return (TODO_LIST_COLORS as readonly string[]).includes(color)
    ? (color as TodoListColor)
    : "sky";
}

function normalizeStatus(status: string): TodoStatus {
  return (TODO_STATUSES as readonly string[]).includes(status)
    ? (status as TodoStatus)
    : "open";
}

function normalizeWhenBucket(bucket: string): TodoWhenBucket {
  return (TODO_WHEN_BUCKETS as readonly string[]).includes(bucket)
    ? (bucket as TodoWhenBucket)
    : "inbox";
}

function toTodoListItem(row: typeof todoList.$inferSelect): TodoListItem {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    description: row.description,
    color: normalizeListColor(row.color),
    sortOrder: row.sortOrder,
    isArchived: row.isArchived,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTodoItem(row: typeof todo.$inferSelect, tagIds: string[]): TodoItem {
  return {
    id: row.id,
    userId: row.userId,
    listId: row.listId,
    heading: row.heading,
    title: row.title,
    notes: row.notes,
    status: normalizeStatus(row.status),
    whenBucket: normalizeWhenBucket(row.whenBucket),
    scheduledDate: row.scheduledDate,
    deadline: row.deadline,
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    tagIds,
    sortOrder: row.sortOrder,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function resolveOwnedTagIds(
  db: Database,
  userId: string,
  tagIds: readonly string[]
): Promise<string[]> {
  const uniqueIds = [...new Set(tagIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    return [];
  }
  const rows = await db
    .select({ id: tag.id })
    .from(tag)
    .where(and(eq(tag.userId, userId), inArray(tag.id, uniqueIds)));
  return rows.map((row) => row.id);
}

async function resolveOwnedListId(
  db: Database,
  userId: string,
  listId: string | null | undefined
): Promise<string | null> {
  if (!listId) {
    return null;
  }
  const [found] = await db
    .select({ id: todoList.id })
    .from(todoList)
    .where(and(eq(todoList.id, listId), eq(todoList.userId, userId)))
    .limit(1);
  return found ? found.id : null;
}

async function getTagMapForTodoIds(
  db: Database,
  todoIds: readonly string[]
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (todoIds.length === 0) {
    return map;
  }
  const rows = await db
    .select({ todoId: todoTag.todoId, tagId: todoTag.tagId })
    .from(todoTag)
    .where(inArray(todoTag.todoId, [...todoIds]));

  for (const row of rows) {
    const existing = map.get(row.todoId);
    if (existing) {
      existing.push(row.tagId);
    } else {
      map.set(row.todoId, [row.tagId]);
    }
  }
  return map;
}

export async function listTodoLists(
  db: Database,
  userId: string
): Promise<TodoListItem[]> {
  const rows = await db
    .select()
    .from(todoList)
    .where(eq(todoList.userId, userId))
    .orderBy(asc(todoList.sortOrder), asc(todoList.createdAt));

  return rows.map(toTodoListItem);
}

export async function createTodoList(
  db: Database,
  userId: string,
  input: {
    color?: TodoListColor;
    description?: string;
    id?: string;
    sortOrder?: number;
    title: string;
  }
): Promise<TodoListItem> {
  await ensureWorkspaceUser(db, userId);

  const id = input.id?.trim() || crypto.randomUUID();
  const [inserted] = await db
    .insert(todoList)
    .values({
      id,
      userId,
      title: input.title.trim(),
      description: input.description ?? "",
      color: input.color ?? "sky",
      sortOrder: input.sortOrder ?? 0,
    })
    .returning();

  if (!inserted) {
    throw new Error("Failed to create todo list");
  }
  return toTodoListItem(inserted);
}

export async function updateTodoList(
  db: Database,
  userId: string,
  input: {
    color?: TodoListColor;
    description?: string;
    id: string;
    isArchived?: boolean;
    sortOrder?: number;
    title?: string;
  }
): Promise<TodoListItem | null> {
  const updates: Partial<typeof todoList.$inferInsert> = {};
  if (input.title !== undefined) {
    updates.title = input.title.trim();
  }
  if (input.description !== undefined) {
    updates.description = input.description;
  }
  if (input.color !== undefined) {
    updates.color = input.color;
  }
  if (input.sortOrder !== undefined) {
    updates.sortOrder = input.sortOrder;
  }
  if (input.isArchived !== undefined) {
    updates.isArchived = input.isArchived;
  }

  const [updated] = await db
    .update(todoList)
    .set(updates)
    .where(and(eq(todoList.id, input.id), eq(todoList.userId, userId)))
    .returning();

  return updated ? toTodoListItem(updated) : null;
}

export async function deleteTodoList(
  db: Database,
  userId: string,
  listId: string
): Promise<boolean> {
  const deleted = await db
    .delete(todoList)
    .where(and(eq(todoList.id, listId), eq(todoList.userId, userId)))
    .returning({ id: todoList.id });

  return deleted.length > 0;
}

export async function listTodos(
  db: Database,
  userId: string
): Promise<TodoItem[]> {
  const rows = await db
    .select()
    .from(todo)
    .where(eq(todo.userId, userId))
    .orderBy(asc(todo.sortOrder), desc(todo.createdAt));

  const tagMap = await getTagMapForTodoIds(
    db,
    rows.map((row) => row.id)
  );
  return rows.map((row) => toTodoItem(row, tagMap.get(row.id) ?? []));
}

export async function createTodo(
  db: Database,
  userId: string,
  input: {
    checklist?: TodoChecklistItem[];
    deadline?: string | null;
    heading?: string | null;
    id?: string;
    listId?: string | null;
    notes?: string;
    scheduledDate?: string | null;
    sortOrder?: number;
    status?: TodoStatus;
    tagIds?: string[];
    title: string;
    whenBucket?: TodoWhenBucket;
  }
): Promise<TodoItem> {
  await ensureWorkspaceUser(db, userId);

  const id = input.id?.trim() || crypto.randomUUID();
  const listId = await resolveOwnedListId(db, userId, input.listId);
  const status = input.status ?? "open";
  const completedAt = status === "open" ? null : new Date();

  const [inserted] = await db
    .insert(todo)
    .values({
      id,
      userId,
      listId,
      heading: input.heading ?? null,
      title: input.title.trim(),
      notes: input.notes ?? "",
      status,
      whenBucket: input.whenBucket ?? (listId ? "anytime" : "inbox"),
      scheduledDate: input.scheduledDate ?? null,
      deadline: input.deadline ?? null,
      checklist: input.checklist ?? [],
      sortOrder: input.sortOrder ?? 0,
      completedAt,
    })
    .returning();

  if (!inserted) {
    throw new Error("Failed to create todo");
  }

  const validTagIds = await resolveOwnedTagIds(db, userId, input.tagIds ?? []);
  if (validTagIds.length > 0) {
    await db
      .insert(todoTag)
      .values(validTagIds.map((tagId) => ({ todoId: id, tagId })))
      .onConflictDoNothing();
  }

  return toTodoItem(inserted, validTagIds);
}

export async function updateTodo(
  db: Database,
  userId: string,
  input: {
    checklist?: TodoChecklistItem[];
    completedAt?: string | null;
    deadline?: string | null;
    heading?: string | null;
    id: string;
    listId?: string | null;
    notes?: string;
    scheduledDate?: string | null;
    sortOrder?: number;
    status?: TodoStatus;
    tagIds?: string[];
    title?: string;
    whenBucket?: TodoWhenBucket;
  }
): Promise<TodoItem | null> {
  const [existing] = await db
    .select()
    .from(todo)
    .where(and(eq(todo.id, input.id), eq(todo.userId, userId)))
    .limit(1);

  if (!existing) {
    return null;
  }

  const updates: Partial<typeof todo.$inferInsert> = {};

  if (input.listId !== undefined) {
    updates.listId = await resolveOwnedListId(db, userId, input.listId);
  }
  if (input.heading !== undefined) {
    updates.heading = input.heading;
  }
  if (input.title !== undefined) {
    updates.title = input.title.trim();
  }
  if (input.notes !== undefined) {
    updates.notes = input.notes;
  }
  if (input.status !== undefined) {
    updates.status = input.status;
    if (input.completedAt !== undefined) {
      updates.completedAt = input.completedAt
        ? new Date(input.completedAt)
        : null;
    } else if (input.status === "open") {
      updates.completedAt = null;
    } else if (!existing.completedAt) {
      updates.completedAt = new Date();
    }
  } else if (input.completedAt !== undefined) {
    updates.completedAt = input.completedAt
      ? new Date(input.completedAt)
      : null;
  }
  if (input.whenBucket !== undefined) {
    updates.whenBucket = input.whenBucket;
  }
  if (input.scheduledDate !== undefined) {
    updates.scheduledDate = input.scheduledDate;
  }
  if (input.deadline !== undefined) {
    updates.deadline = input.deadline;
  }
  if (input.checklist !== undefined) {
    updates.checklist = input.checklist;
  }
  if (input.sortOrder !== undefined) {
    updates.sortOrder = input.sortOrder;
  }

  let updatedRow = existing;
  if (Object.keys(updates).length > 0) {
    const [updated] = await db
      .update(todo)
      .set(updates)
      .where(and(eq(todo.id, input.id), eq(todo.userId, userId)))
      .returning();
    if (updated) {
      updatedRow = updated;
    }
  }

  if (input.tagIds !== undefined) {
    const validTagIds = await resolveOwnedTagIds(db, userId, input.tagIds);
    await db.delete(todoTag).where(eq(todoTag.todoId, input.id));
    if (validTagIds.length > 0) {
      await db
        .insert(todoTag)
        .values(validTagIds.map((tagId) => ({ todoId: input.id, tagId })))
        .onConflictDoNothing();
    }
    return toTodoItem(updatedRow, validTagIds);
  }

  const tagMap = await getTagMapForTodoIds(db, [input.id]);
  return toTodoItem(updatedRow, tagMap.get(input.id) ?? []);
}

export async function deleteTodo(
  db: Database,
  userId: string,
  todoId: string
): Promise<boolean> {
  const deleted = await db
    .delete(todo)
    .where(and(eq(todo.id, todoId), eq(todo.userId, userId)))
    .returning({ id: todo.id });
  return deleted.length > 0;
}

export async function clearCompletedTodos(
  db: Database,
  userId: string
): Promise<number> {
  const deleted = await db
    .delete(todo)
    .where(and(eq(todo.userId, userId), ne(todo.status, "open")))
    .returning({ id: todo.id });
  return deleted.length;
}
