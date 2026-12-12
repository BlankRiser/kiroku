import type {
  TodoChecklistItem,
  TodoListItem,
  TodoWhenBucket,
} from "@kiroku/shared/schemas/todo";
import { Button } from "@kiroku/ui/components/button";
import { Calendar } from "@kiroku/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@kiroku/ui/components/popover";
import { Textarea } from "@kiroku/ui/components/textarea";
import { cn } from "@kiroku/ui/lib/utils";
import { useForm } from "@tanstack/react-form";
import {
  Calendar as CalendarIcon,
  CornerDownLeft,
  FileText,
  FolderKanban,
  ListChecks,
  Plus,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  END_DATE_PRESETS,
  type EndDatePreset,
  formatShortDate,
  getTodayIsoDate,
  parseIsoDateLocal,
  TODO_LIST_COLOR_META,
  toIsoDate,
} from "@/components/todo/todo-constants";

export interface QuickAddTodoValues {
  checklist: TodoChecklistItem[];
  deadline: string | null;
  listId: string | null;
  notes: string;
  scheduledDate: string | null;
  title: string;
  whenBucket: TodoWhenBucket;
}

interface TodoQuickAddProps {
  defaultListId: string | null;
  defaultWhenBucket: TodoWhenBucket;
  inputRef: React.RefObject<HTMLInputElement | null>;
  lists: TodoListItem[];
  onSubmit: (values: QuickAddTodoValues) => void;
}

export function TodoQuickAdd({
  onSubmit,
  lists,
  defaultListId,
  defaultWhenBucket,
  inputRef,
}: TodoQuickAddProps) {
  const [showNotes, setShowNotes] = useState(false);
  const [showSublist, setShowSublist] = useState(false);
  const [subItemDraft, setSubItemDraft] = useState("");
  const [checklist, setChecklist] = useState<TodoChecklistItem[]>([]);
  const [dateOpen, setDateOpen] = useState(false);
  const [datePresetId, setDatePresetId] =
    useState<EndDatePreset["id"]>("today");
  const [listOpen, setListOpen] = useState(false);

  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const sublistInputRef = useRef<HTMLInputElement | null>(null);

  const form = useForm({
    defaultValues: {
      title: "",
      notes: "",
      listId: defaultListId,
      whenBucket: defaultWhenBucket,
      scheduledDate: getTodayIsoDate() as string | null,
      deadline: getTodayIsoDate() as string | null,
    },
    onSubmit: ({ value }) => {
      const trimmed = value.title.trim();
      if (!trimmed) {
        return;
      }
      onSubmit({
        title: trimmed,
        notes: value.notes,
        checklist,
        listId: value.listId,
        whenBucket: value.whenBucket,
        scheduledDate: value.scheduledDate,
        deadline: value.deadline,
      });
      form.setFieldValue("title", "");
      form.setFieldValue("notes", "");
      setChecklist([]);
      setSubItemDraft("");
      setShowNotes(false);
      setShowSublist(false);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    },
  });

  useEffect(() => {
    form.setFieldValue("listId", defaultListId);
    form.setFieldValue("whenBucket", defaultWhenBucket);
  }, [defaultListId, defaultWhenBucket, form]);

  const handleToggleNotes = useCallback(() => {
    setShowNotes((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => notesRef.current?.focus());
      }
      return next;
    });
  }, []);

  const handleToggleSublist = useCallback(() => {
    setShowSublist((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => sublistInputRef.current?.focus());
      }
      return next;
    });
  }, []);

  const handleAddSubItem = useCallback(() => {
    const trimmed = subItemDraft.trim();
    if (!trimmed) {
      return;
    }
    setChecklist((prev) => [
      ...prev,
      { id: crypto.randomUUID(), title: trimmed, completed: false },
    ]);
    setSubItemDraft("");
    requestAnimationFrame(() => sublistInputRef.current?.focus());
  }, [subItemDraft]);

  const handleRemoveSubItem = useCallback((id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleSelectEndDatePreset = useCallback(
    (preset: EndDatePreset) => {
      setDatePresetId(preset.id);
      if (preset.id === "custom") {
        return;
      }
      const nextDate = preset.getDate();
      form.setFieldValue("deadline", nextDate);
      form.setFieldValue("scheduledDate", nextDate);
      setDateOpen(false);
    },
    [form]
  );

  const handleSelectCalendarDate = useCallback(
    (date: Date | undefined) => {
      if (!date) {
        return;
      }
      const iso = toIsoDate(date);
      form.setFieldValue("deadline", iso);
      form.setFieldValue("scheduledDate", iso);
      setDateOpen(false);
    },
    [form]
  );

  return (
    <form
      className="rounded-2xl border border-border/80 bg-card/90 p-3.5 shadow-xs transition-colors focus-within:border-ring/70 focus-within:ring-2 focus-within:ring-ring/15"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Plus className="size-3.5" />
        </span>
        <form.Field name="title">
          {(field) => (
            <input
              aria-label="New to-do title"
              className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground/65"
              onChange={(e) => field.handleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  inputRef.current?.blur();
                }
              }}
              placeholder="What needs to be done? (Ctrl/Cmd+N)"
              ref={inputRef}
              type="text"
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>

      {/* Inline Sub-list Builder */}
      {showSublist || checklist.length > 0 ? (
        <div className="mt-2.5 ml-2.5 space-y-1.5 border-border/40 border-l pl-3">
          {checklist.map((item) => (
            <div
              className="flex items-center justify-between gap-2 text-xs"
              key={item.id}
            >
              <div className="flex items-center gap-2 text-foreground/85">
                <span className="size-3 rounded-[3px] border border-muted-foreground/45" />
                <span>{item.title}</span>
              </div>
              <button
                aria-label="Remove sub-item"
                className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                onClick={() => handleRemoveSubItem(item.id)}
                type="button"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <Plus className="size-3 shrink-0 text-muted-foreground/70" />
            <input
              className="w-full bg-transparent text-foreground text-xs outline-none placeholder:text-muted-foreground/60"
              onChange={(e) => setSubItemDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSubItem();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setShowSublist(false);
                }
              }}
              placeholder="Add sub-item and press Enter..."
              ref={sublistInputRef}
              type="text"
              value={subItemDraft}
            />
            {subItemDraft.trim() ? (
              <Button
                onClick={handleAddSubItem}
                size="xs"
                type="button"
                variant="secondary"
              >
                Add
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Inline Markdown Notes */}
      {showNotes ? (
        <form.Field name="notes">
          {(field) => (
            <div className="mt-2.5 pl-7.5">
              <Textarea
                className="min-h-16 resize-y border-border/60 bg-background/60 text-xs leading-relaxed"
                onChange={(e) => field.handleChange(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    form.handleSubmit();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setShowNotes(false);
                  }
                }}
                placeholder="Notes in Markdown (**bold**, `code`, - lists, [link](url)...)"
                ref={notesRef}
                value={field.state.value}
              />
            </div>
          )}
        </form.Field>
      ) : null}

      {/* Composer Toolbar */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-border/50 border-t pt-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <form.Subscribe selector={(s) => s.values.deadline}>
            {(deadline) => {
              const selectedDate = deadline
                ? (parseIsoDateLocal(deadline) ?? undefined)
                : undefined;

              return (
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
                      {deadline
                        ? `Due ${formatShortDate(deadline)}`
                        : "No due date"}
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
                            selected={selectedDate}
                          />
                        </div>
                      ) : null}
                    </div>
                  </PopoverContent>
                </Popover>
              );
            }}
          </form.Subscribe>

          <form.Subscribe selector={(s) => s.values.listId}>
            {(listId) => {
              const activeList = lists.find((l) => l.id === listId);
              return (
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
                    <span>{activeList ? activeList.title : "No list"}</span>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-48 p-1.5">
                    <div className="space-y-0.5">
                      <button
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                        onClick={() => {
                          form.setFieldValue("listId", null);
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
                            form.setFieldValue("listId", list.id);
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
              );
            }}
          </form.Subscribe>

          <Button
            className={cn(
              "gap-1 text-muted-foreground hover:text-foreground",
              (showSublist || checklist.length > 0) &&
                "bg-muted text-foreground"
            )}
            onClick={handleToggleSublist}
            size="xs"
            type="button"
            variant="ghost"
          >
            <ListChecks className="size-3.5" />
            <span>
              {checklist.length > 0
                ? `Sub-list (${checklist.length})`
                : "Sub-list"}
            </span>
          </Button>

          <Button
            className={cn(
              "gap-1 text-muted-foreground hover:text-foreground",
              showNotes && "bg-muted text-foreground"
            )}
            onClick={handleToggleNotes}
            size="xs"
            type="button"
            variant="ghost"
          >
            <FileText className="size-3.5" />
            <span>Notes</span>
          </Button>
        </div>

        <form.Subscribe selector={(s) => s.values.title}>
          {(title) => (
            <Button
              className="gap-1"
              disabled={!title.trim()}
              size="xs"
              type="submit"
            >
              <span>Add</span>
              <CornerDownLeft className="size-3 opacity-75" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
