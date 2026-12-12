import type {
  TodoChecklistItem,
  TodoItem,
  TodoListItem,
} from "@kiroku/shared/schemas/todo";
import { getLocalDayKey } from "@kiroku/shared/utils/dates";
import { generateUuid } from "@kiroku/shared/utils/id";
import { Button } from "@kiroku/ui/components/button";
import { Calendar } from "@kiroku/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@kiroku/ui/components/popover";
import { Textarea } from "@kiroku/ui/components/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { cn } from "@kiroku/ui/lib/utils";
import { useForm } from "@tanstack/react-form";
import { useDebouncer } from "@tanstack/react-pacer";
import {
  AlertTriangle,
  Ban,
  Calendar as CalendarIcon,
  Check,
  FileText,
  FolderKanban,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";

import { MemoMarkdown } from "@/components/memo/markdown/memo-markdown";
import { TodoCheckbox } from "@/components/todo/todo-checkbox";
import {
  END_DATE_PRESETS,
  type EndDatePreset,
  formatShortDate,
  getTodayIsoDate,
  parseIsoDateLocal,
  TODO_LIST_COLOR_META,
  toIsoDate,
} from "@/components/todo/todo-constants";

export type TodoPatch = Partial<
  Pick<
    TodoItem,
    | "checklist"
    | "completedAt"
    | "deadline"
    | "heading"
    | "listId"
    | "notes"
    | "scheduledDate"
    | "status"
    | "title"
    | "whenBucket"
  >
>;

interface TodoItemRowProps {
  isExpanded: boolean;
  isSelected: boolean;
  listMap: ReadonlyMap<string, TodoListItem>;
  lists: TodoListItem[];
  onCollapse: () => void;
  onDelete: (id: string) => void;
  onExpand: (id: string) => void;
  onSelect: (id: string) => void;
  onToggleComplete: (item: TodoItem) => void;
  onUpdate: (id: string, patch: TodoPatch) => void;
  showListBadge: boolean;
  todo: TodoItem;
}

function TodoExpandedEditor({
  todo,
  lists,
  listMap,
  onUpdate,
  onDelete,
  onCollapse,
  onToggleComplete,
}: {
  listMap: ReadonlyMap<string, TodoListItem>;
  lists: TodoListItem[];
  onCollapse: () => void;
  onDelete: (id: string) => void;
  onToggleComplete: (item: TodoItem) => void;
  onUpdate: (id: string, patch: TodoPatch) => void;
  todo: TodoItem;
}) {
  const [newCheckItem, setNewCheckItem] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [datePresetId, setDatePresetId] = useState<EndDatePreset["id"]>(
    todo.deadline ? "custom" : "none"
  );
  const [listOpen, setListOpen] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const checkInputRef = useRef<HTMLInputElement | null>(null);

  const textSaveDebouncer = useDebouncer(
    (patch: { notes?: string; title?: string }) => {
      if (patch.title !== undefined && !patch.title.trim()) {
        return;
      }
      onUpdate(todo.id, patch);
    },
    { wait: 350 }
  );

  const form = useForm({
    defaultValues: {
      title: todo.title,
      notes: todo.notes,
    },
    onSubmit: ({ value }) => {
      const trimmedTitle = value.title.trim();
      if (trimmedTitle && trimmedTitle !== todo.title) {
        onUpdate(todo.id, { title: trimmedTitle });
      }
      if (value.notes !== todo.notes) {
        onUpdate(todo.id, { notes: value.notes });
      }
    },
  });

  useEffect(() => {
    form.setFieldValue("title", todo.title);
    form.setFieldValue("notes", todo.notes);
  }, [form, todo.id, todo.notes, todo.title]);

  const handleAddChecklistItem = useCallback(() => {
    const trimmed = newCheckItem.trim();
    if (!trimmed) {
      return;
    }
    const nextItem: TodoChecklistItem = {
      id: generateUuid(),
      title: trimmed,
      completed: false,
    };
    onUpdate(todo.id, { checklist: [...todo.checklist, nextItem] });
    setNewCheckItem("");
    requestAnimationFrame(() => checkInputRef.current?.focus());
  }, [newCheckItem, onUpdate, todo.checklist, todo.id]);

  const handleToggleChecklistItem = useCallback(
    (itemId: string) => {
      const next = todo.checklist.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item
      );
      onUpdate(todo.id, { checklist: next });
    },
    [onUpdate, todo.checklist, todo.id]
  );

  const handleRemoveChecklistItem = useCallback(
    (itemId: string) => {
      onUpdate(todo.id, {
        checklist: todo.checklist.filter((item) => item.id !== itemId),
      });
    },
    [onUpdate, todo.checklist, todo.id]
  );

  const handleRenameChecklistItem = useCallback(
    (itemId: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) {
        return;
      }
      const next = todo.checklist.map((item) =>
        item.id === itemId ? { ...item, title: trimmed } : item
      );
      onUpdate(todo.id, { checklist: next });
    },
    [onUpdate, todo.checklist, todo.id]
  );

  const handleSelectEndDatePreset = useCallback(
    (preset: EndDatePreset) => {
      setDatePresetId(preset.id);
      if (preset.id === "custom") {
        return;
      }
      const nextDate = preset.getDate();
      onUpdate(todo.id, { deadline: nextDate, scheduledDate: nextDate });
      setDateOpen(false);
    },
    [onUpdate, todo.id]
  );

  const handleSelectCalendarDate = useCallback(
    (date: Date | undefined) => {
      if (!date) {
        return;
      }
      const iso = toIsoDate(date);
      onUpdate(todo.id, { deadline: iso, scheduledDate: iso });
      setDateOpen(false);
    },
    [onUpdate, todo.id]
  );

  const activeList = todo.listId ? listMap.get(todo.listId) : null;
  const endDate = todo.deadline ?? todo.scheduledDate;
  const selectedCalendarDate = endDate
    ? (parseIsoDateLocal(endDate) ?? undefined)
    : undefined;

  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="my-1.5 rounded-2xl border border-ring/65 bg-card px-3.5 py-3 shadow-sm ring-2 ring-ring/15 sm:px-4"
      exit={{ opacity: 0, y: -3 }}
      initial={{ opacity: 0, y: -3 }}
      onClick={(e) => e.stopPropagation()}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Title Row */}
      <div className="flex items-center gap-3">
        <div className="shrink-0">
          <TodoCheckbox
            accentColor={
              activeList
                ? TODO_LIST_COLOR_META[activeList.color].strokeColor
                : undefined
            }
            onToggle={() => onToggleComplete(todo)}
            status={todo.status}
          />
        </div>
        <div className="min-w-0 flex-1">
          <form.Field name="title">
            {(field) => (
              <input
                className={cn(
                  "w-full min-w-0 rounded-sm bg-transparent font-medium text-[15px] text-foreground outline-none placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-ring",
                  todo.status !== "open" &&
                    "text-muted-foreground line-through"
                )}
                onBlur={() => {
                  field.handleBlur();
                  textSaveDebouncer.cancel();
                  const trimmed = field.state.value.trim();
                  if (trimmed && trimmed !== todo.title) {
                    onUpdate(todo.id, { title: trimmed });
                  }
                }}
                onChange={(e) => {
                  field.handleChange(e.target.value);
                  textSaveDebouncer.maybeExecute({ title: e.target.value });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onCollapse();
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    textSaveDebouncer.cancel();
                    const trimmed = field.state.value.trim();
                    if (trimmed && trimmed !== todo.title) {
                      onUpdate(todo.id, { title: trimmed });
                    }
                    onCollapse();
                  }
                }}
                placeholder="To-do title..."
                ref={titleInputRef}
                type="text"
                value={field.state.value}
              />
            )}
          </form.Field>
        </div>
        <Button
          aria-label="Save changes"
          onClick={async () => {
            textSaveDebouncer.cancel();
            await form.handleSubmit();
            onCollapse();
          }}
          size="xs"
          type="button"
          variant="ghost"
        >
          <Check className="size-3.5" />
          <span>Save</span>
        </Button>
      </div>

      {/* Markdown Notes */}
      <div className="mt-3 pl-7.5">
        <div className="mb-1.5 flex items-center">
          <span className="flex items-center gap-1.5 font-medium text-[11px] text-muted-foreground">
            <FileText className="size-3" />
            Notes (Markdown)
          </span>
        </div>

        <form.Field name="notes">
          {(field) => (
            <Textarea
              className="min-h-20 resize-y border-border/60 bg-background/70 text-xs leading-relaxed"
              onBlur={() => {
                field.handleBlur();
                textSaveDebouncer.cancel();
                if (field.state.value !== todo.notes) {
                  onUpdate(todo.id, { notes: field.state.value });
                }
              }}
              onChange={(e) => {
                field.handleChange(e.target.value);
                textSaveDebouncer.maybeExecute({ notes: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  onCollapse();
                }
              }}
              placeholder="Write notes in Markdown (**bold**, `code`, - lists, [links](https://...))"
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>

      {/* Sub-checklist */}
      <div className="mt-3 space-y-1.5 pl-7.5">
        {todo.checklist.length > 0 ? (
          <div className="space-y-1">
            {todo.checklist.map((item) => (
              <div
                className="group/check flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-muted/45"
                key={item.id}
              >
                <TodoCheckbox
                  onToggle={() => handleToggleChecklistItem(item.id)}
                  size="sm"
                  status={item.completed ? "completed" : "open"}
                />
                <input
                  aria-label="Checklist item title"
                  className={cn(
                    "min-w-0 flex-1 rounded-sm bg-transparent text-[13px] outline-none focus-visible:outline-2 focus-visible:outline-ring",
                    item.completed && "text-muted-foreground line-through"
                  )}
                  defaultValue={item.title}
                  key={`${item.id}:${item.title}`}
                  onBlur={(e) => {
                    const trimmed = e.currentTarget.value.trim();
                    if (!trimmed) {
                      e.currentTarget.value = item.title;
                      return;
                    }
                    if (trimmed !== item.title) {
                      handleRenameChecklistItem(item.id, trimmed);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.currentTarget.value = item.title;
                      e.currentTarget.blur();
                    }
                  }}
                  type="text"
                />
                <button
                  aria-label="Remove checklist item"
                  className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover/check:opacity-100"
                  onClick={() => handleRemoveChecklistItem(item.id)}
                  type="button"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex items-center gap-2 pt-0.5">
          <Plus className="size-3.5 shrink-0 text-muted-foreground/70" />
          <input
            className="w-full rounded-sm bg-transparent text-foreground text-xs outline-none placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-ring"
            onChange={(e) => setNewCheckItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddChecklistItem();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCollapse();
              }
            }}
            placeholder="Add checklist item..."
            ref={checkInputRef}
            type="text"
            value={newCheckItem}
          />
          {newCheckItem.trim() ? (
            <Button
              onClick={handleAddChecklistItem}
              size="xs"
              type="button"
              variant="secondary"
            >
              Add
            </Button>
          ) : null}
        </div>
      </div>

      {/* Action Bar */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-border/60 border-t pt-2.5 pl-7.5">
        <div className="flex flex-wrap items-center gap-1">
          <Popover onOpenChange={setDateOpen} open={dateOpen}>
            <PopoverTrigger
              render={
                <Button
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                  size="xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <CalendarIcon className="size-3.5 text-primary" />
              <span>
                {endDate ? `Due ${formatShortDate(endDate)}` : "No due date"}
              </span>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className={cn(
                "p-2.5",
                datePresetId === "custom" ? "w-auto" : "w-64"
              )}
            >
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  {END_DATE_PRESETS.map((preset) => (
                    <button
                      className={cn(
                        "rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                        datePresetId === preset.id
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      )}
                      key={preset.id}
                      onClick={() => handleSelectEndDatePreset(preset)}
                      type="button"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {datePresetId === "custom" ? (
                  <div className="border-border/60 border-t pt-2">
                    <Calendar
                      mode="single"
                      onSelect={handleSelectCalendarDate}
                      selected={selectedCalendarDate}
                    />
                  </div>
                ) : null}
              </div>
            </PopoverContent>
          </Popover>

          <Popover onOpenChange={setListOpen} open={listOpen}>
            <PopoverTrigger
              render={
                <Button
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                  size="xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              {activeList ? (
                <span
                  className={cn(
                    "size-2 rounded-full",
                    TODO_LIST_COLOR_META[activeList.color].dotClass
                  )}
                />
              ) : (
                <FolderKanban className="size-3.5" />
              )}
              <span className="max-w-28 truncate">
                {activeList ? activeList.title : "No List"}
              </span>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-48 p-1.5">
              <div className="space-y-0.5">
                <button
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                  onClick={() => {
                    onUpdate(todo.id, { listId: null });
                    setListOpen(false);
                  }}
                  type="button"
                >
                  <FolderKanban className="size-3.5 text-muted-foreground" />
                  No List
                </button>
                {lists.map((list) => (
                  <button
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                    key={list.id}
                    onClick={() => {
                      onUpdate(todo.id, {
                        listId: list.id,
                        whenBucket:
                          todo.whenBucket === "inbox"
                            ? "anytime"
                            : todo.whenBucket,
                      });
                      setListOpen(false);
                    }}
                    type="button"
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        TODO_LIST_COLOR_META[list.color].dotClass
                      )}
                    />
                    <span className="truncate">{list.title}</span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-center gap-1">
          {todo.status === "open" ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Cancel to-do"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() =>
                      onUpdate(todo.id, {
                        status: "canceled",
                        completedAt: new Date().toISOString(),
                      })
                    }
                    size="xs"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <Ban className="size-3.5" />
                <span>Cancel</span>
              </TooltipTrigger>
              <TooltipContent side="top">
                Mark this to-do as canceled without deleting it
              </TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Delete to-do"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onDelete(todo.id)}
                  size="xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <Trash2 className="size-3.5" />
              <span>Delete</span>
            </TooltipTrigger>
            <TooltipContent side="top">
              Permanently delete this to-do
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </motion.div>
  );
}

function TodoNotesPreview({ notes }: { notes: string }) {
  if (notes.trim().length === 0) {
    return null;
  }

  return (
    <Popover>
      <PopoverTrigger
        aria-label="Preview notes"
        className="inline-flex shrink-0 items-center justify-center rounded p-0.5 text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        closeDelay={150}
        delay={180}
        onClick={(e) => e.stopPropagation()}
        openOnHover
        type="button"
      >
        <FileText className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-64 w-80 overflow-y-auto p-3 text-xs leading-relaxed"
        onClick={(e) => e.stopPropagation()}
        side="bottom"
      >
        <div className="mb-1.5 flex items-center gap-1.5 font-medium text-[11px] text-muted-foreground">
          <FileText className="size-3" />
          <span>Notes</span>
        </div>
        <MemoMarkdown content={notes} />
      </PopoverContent>
    </Popover>
  );
}

export const TodoItemRow = memo(function TodoItemRow({
  todo,
  lists,
  listMap,
  isSelected,
  isExpanded,
  showListBadge,
  onSelect,
  onExpand,
  onCollapse,
  onToggleComplete,
  onUpdate,
  onDelete,
}: TodoItemRowProps) {
  const activeList = todo.listId ? listMap.get(todo.listId) : undefined;
  const completedChecks = todo.checklist.filter((c) => c.completed).length;
  const totalChecks = todo.checklist.length;
  const isDone = todo.status !== "open";
  const targetDateKey =
    todo.deadline ?? todo.scheduledDate ?? getLocalDayKey(todo.createdAt);
  const isPastIncomplete = !isDone && targetDateKey < getTodayIsoDate();

  const handleToggleSubItem = useCallback(
    (subItemId: string) => {
      const nextChecklist = todo.checklist.map((item) =>
        item.id === subItemId ? { ...item, completed: !item.completed } : item
      );
      onUpdate(todo.id, { checklist: nextChecklist });
    },
    [onUpdate, todo.checklist, todo.id]
  );

  return (
    <AnimatePresence initial={false} mode="wait">
      {isExpanded ? (
        <TodoExpandedEditor
          key="expanded"
          listMap={listMap}
          lists={lists}
          onCollapse={onCollapse}
          onDelete={onDelete}
          onToggleComplete={onToggleComplete}
          onUpdate={onUpdate}
          todo={todo}
        />
      ) : (
        <motion.div
          animate={{ opacity: 1 }}
          className={cn(
            "group cursor-pointer rounded-2xl border border-border/50 bg-card/55 px-3.5 py-2.5 transition-colors duration-150 sm:px-4",
            isSelected
              ? "border-border bg-card shadow-xs ring-1 ring-border"
              : "hover:bg-card/85"
          )}
          initial={{ opacity: 0.96 }}
          key="collapsed"
          onClick={() => onSelect(todo.id)}
          onDoubleClick={() => onExpand(todo.id)}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex items-start gap-3">
            <div className="pt-0.5">
              <TodoCheckbox
                accentColor={
                  activeList
                    ? TODO_LIST_COLOR_META[activeList.color].strokeColor
                    : undefined
                }
                onToggle={() => onToggleComplete(todo)}
                status={todo.status}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "text-[15px] leading-[1.45] transition-colors",
                      isDone
                        ? "text-muted-foreground line-through"
                        : "text-foreground"
                    )}
                  >
                    {todo.title}
                  </span>

                  <TodoNotesPreview notes={todo.notes} />

                  {totalChecks > 0 ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-muted/80 px-1.5 py-0.5 font-medium text-[11px] text-muted-foreground tabular-nums">
                      <ListChecks className="size-3" />
                      {completedChecks}/{totalChecks}
                    </span>
                  ) : null}

                  {showListBadge && activeList ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted/70 px-2 py-0.5 text-[11px] text-muted-foreground">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          TODO_LIST_COLOR_META[activeList.color].dotClass
                        )}
                      />
                      <span className="max-w-28 truncate">
                        {activeList.title}
                      </span>
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {todo.status === "canceled" ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-medium text-[11px] text-muted-foreground">
                      <Ban className="size-3" />
                      <span>Canceled</span>
                    </span>
                  ) : null}

                  {isPastIncomplete ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-destructive/12 px-1.5 py-0.5 font-medium text-[11px] text-destructive">
                      <AlertTriangle className="size-3" />
                      <span>Not completed</span>
                    </span>
                  ) : null}

                  {todo.status === "open" ? (
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            aria-label="Cancel to-do"
                            className="rounded-md p-1 text-muted-foreground opacity-0 transition-all hover:bg-muted hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdate(todo.id, {
                                status: "canceled",
                                completedAt: new Date().toISOString(),
                              });
                            }}
                            type="button"
                          />
                        }
                      >
                        <Ban className="size-3.5" />
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        Mark as canceled
                      </TooltipContent>
                    </Tooltip>
                  ) : null}

                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          aria-label="Edit to-do"
                          className="rounded-md p-1 text-muted-foreground opacity-0 transition-all hover:bg-muted hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExpand(todo.id);
                          }}
                          type="button"
                        />
                      }
                    >
                      <Pencil className="size-3.5" />
                    </TooltipTrigger>
                    <TooltipContent side="top">Edit to-do</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {/* Sub-list items rendered directly */}
              {todo.checklist.length > 0 ? (
                <div
                  className="space-y-1 border-border/50 border-l pl-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  {todo.checklist.map((subItem) => (
                    <div
                      className="flex items-center gap-2 py-0.5"
                      key={subItem.id}
                    >
                      <TodoCheckbox
                        onToggle={() => handleToggleSubItem(subItem.id)}
                        size="sm"
                        status={subItem.completed ? "completed" : "open"}
                      />
                      <span
                        className={cn(
                          "text-[13px] leading-snug transition-colors",
                          subItem.completed || isDone
                            ? "text-muted-foreground line-through"
                            : "text-foreground/85"
                        )}
                      >
                        {subItem.title}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
