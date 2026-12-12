import type { TodoChecklistItem } from "@kiroku/shared/schemas/todo";
import { defineRelationsPart } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { tag } from "./memos";

export const todoList = pgTable(
  "todo_list",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").default("").notNull(),
    color: text("color").default("sky").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isArchived: boolean("is_archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("todo_list_user_sort_idx").on(table.userId, table.sortOrder),
  ]
);

export const todo = pgTable(
  "todo",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    listId: text("list_id").references(() => todoList.id, {
      onDelete: "set null",
    }),
    heading: text("heading"),
    title: text("title").notNull(),
    notes: text("notes").default("").notNull(),
    status: text("status").default("open").notNull(),
    whenBucket: text("when_bucket").default("inbox").notNull(),
    scheduledDate: text("scheduled_date"),
    deadline: text("deadline"),
    checklist: jsonb("checklist")
      .$type<TodoChecklistItem[]>()
      .default([])
      .notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("todo_user_status_idx").on(table.userId, table.status),
    index("todo_user_when_idx").on(table.userId, table.whenBucket),
    index("todo_user_list_idx").on(table.userId, table.listId),
  ]
);

export const todoTag = pgTable(
  "todo_tag",
  {
    todoId: text("todo_id")
      .notNull()
      .references(() => todo.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tag.id, { onDelete: "cascade" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.todoId, table.tagId] }),
    index("todo_tag_tag_idx").on(table.tagId),
  ]
);

export const todosRelations = defineRelationsPart(
  { user, todoList, todo, todoTag, tag },
  (r) => ({
    user: {
      todoLists: r.many.todoList({
        from: r.user.id,
        to: r.todoList.userId,
      }),
      todos: r.many.todo({
        from: r.user.id,
        to: r.todo.userId,
      }),
    },
    todoList: {
      user: r.one.user({
        from: r.todoList.userId,
        to: r.user.id,
      }),
      todos: r.many.todo({
        from: r.todoList.id,
        to: r.todo.listId,
      }),
    },
    todo: {
      user: r.one.user({
        from: r.todo.userId,
        to: r.user.id,
      }),
      list: r.one.todoList({
        from: r.todo.listId,
        to: r.todoList.id,
      }),
      todoTags: r.many.todoTag({
        from: r.todo.id,
        to: r.todoTag.todoId,
      }),
    },
    todoTag: {
      todo: r.one.todo({
        from: r.todoTag.todoId,
        to: r.todo.id,
      }),
      tag: r.one.tag({
        from: r.todoTag.tagId,
        to: r.tag.id,
      }),
    },
  })
);
