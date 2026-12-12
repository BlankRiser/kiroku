import z from "zod";

export const TODO_LIST_COLORS = [
  "sky",
  "amber",
  "sage",
  "coral",
  "violet",
  "teal",
  "rose",
  "slate",
] as const;

export const todoListColorSchema = z.enum(TODO_LIST_COLORS);
export type TodoListColor = z.infer<typeof todoListColorSchema>;

export const TODO_WHEN_BUCKETS = [
  "inbox",
  "today",
  "evening",
  "upcoming",
  "anytime",
  "someday",
] as const;

export const todoWhenBucketSchema = z.enum(TODO_WHEN_BUCKETS);
export type TodoWhenBucket = z.infer<typeof todoWhenBucketSchema>;

export const TODO_STATUSES = ["open", "completed", "canceled"] as const;
export const todoStatusSchema = z.enum(TODO_STATUSES);
export type TodoStatus = z.infer<typeof todoStatusSchema>;

export const TODO_SMART_VIEWS = [
  "inbox",
  "today",
  "upcoming",
  "anytime",
  "someday",
  "logbook",
] as const;

export const todoSmartViewSchema = z.enum(TODO_SMART_VIEWS);
export type TodoSmartView = z.infer<typeof todoSmartViewSchema>;

export const todoChecklistItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(300),
  completed: z.boolean().default(false),
});

export type TodoChecklistItem = z.infer<typeof todoChecklistItemSchema>;

export const todoListSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  description: z.string().default(""),
  color: todoListColorSchema.default("sky"),
  sortOrder: z.number().int().default(0),
  isArchived: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TodoListItem = z.infer<typeof todoListSchema>;

export const createTodoListInputSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().trim().min(1, "List name is required").max(120),
  description: z.string().max(4000).optional(),
  color: todoListColorSchema.optional(),
  sortOrder: z.number().int().optional(),
});

export const updateTodoListInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1, "List name is required").max(120).optional(),
  description: z.string().max(4000).optional(),
  color: todoListColorSchema.optional(),
  sortOrder: z.number().int().optional(),
  isArchived: z.boolean().optional(),
});

export const todoSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  listId: z.string().nullable(),
  heading: z.string().nullable(),
  title: z.string().trim().min(1).max(300),
  notes: z.string().default(""),
  status: todoStatusSchema.default("open"),
  whenBucket: todoWhenBucketSchema.default("inbox"),
  scheduledDate: z.string().nullable(),
  deadline: z.string().nullable(),
  checklist: z.array(todoChecklistItemSchema).default([]),
  tagIds: z.array(z.string()).default([]),
  sortOrder: z.number().int().default(0),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TodoItem = z.infer<typeof todoSchema>;

export const createTodoInputSchema = z.object({
  id: z.string().min(1).optional(),
  listId: z.string().nullable().optional(),
  heading: z.string().trim().max(120).nullable().optional(),
  title: z.string().trim().min(1, "To-do title is required").max(300),
  notes: z.string().max(20_000).optional(),
  status: todoStatusSchema.optional(),
  whenBucket: todoWhenBucketSchema.optional(),
  scheduledDate: z.string().nullable().optional(),
  deadline: z.string().nullable().optional(),
  checklist: z.array(todoChecklistItemSchema).optional(),
  tagIds: z.array(z.string()).optional(),
  sortOrder: z.number().int().optional(),
});

export const updateTodoInputSchema = z.object({
  id: z.string().min(1),
  listId: z.string().nullable().optional(),
  heading: z.string().trim().max(120).nullable().optional(),
  title: z
    .string()
    .trim()
    .min(1, "To-do title is required")
    .max(300)
    .optional(),
  notes: z.string().max(20_000).optional(),
  status: todoStatusSchema.optional(),
  whenBucket: todoWhenBucketSchema.optional(),
  scheduledDate: z.string().nullable().optional(),
  deadline: z.string().nullable().optional(),
  checklist: z.array(todoChecklistItemSchema).optional(),
  tagIds: z.array(z.string()).optional(),
  sortOrder: z.number().int().optional(),
  completedAt: z.string().nullable().optional(),
});
