import type { TodoListItem, TodoSmartView } from "@kiroku/shared/schemas/todo";
import { Button } from "@kiroku/ui/components/button";
import { cn } from "@kiroku/ui/lib/utils";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { motion } from "motion/react";

import {
  SMART_VIEWS,
  TODO_LIST_COLOR_META,
} from "@/components/todo/todo-constants";
import { TodoProgressPie } from "@/components/todo/todo-progress-pie";

export type TodoViewSelection =
  | { kind: "smart"; view: TodoSmartView }
  | { kind: "list"; listId: string };

export interface ListProgressStats {
  completed: number;
  open: number;
  total: number;
}

interface TodoSidebarProps {
  activeView: TodoViewSelection;
  listStats: ReadonlyMap<string, ListProgressStats>;
  lists: TodoListItem[];
  onCreateList: () => void;
  onDeleteList: (list: TodoListItem) => void;
  onEditList: (list: TodoListItem) => void;
  onSelectView: (view: TodoViewSelection) => void;
  smartCounts: Record<TodoSmartView, number>;
}

export function TodoSidebar({
  activeView,
  smartCounts,
  lists,
  listStats,
  onSelectView,
  onCreateList,
  onEditList,
  onDeleteList,
}: TodoSidebarProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-5 border-border/60 border-b pb-4 lg:w-60 lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0">
      {/* Smart Lists */}
      <nav aria-label="Smart Lists" className="space-y-0.5">
        {SMART_VIEWS.map((view) => {
          const Icon = view.icon;
          const isActive =
            activeView.kind === "smart" && activeView.view === view.id;
          const count = smartCounts[view.id] ?? 0;

          return (
            <button
              className={cn(
                "relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13.5px] transition-colors",
                isActive
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              )}
              key={view.id}
              onClick={() => onSelectView({ kind: "smart", view: view.id })}
              type="button"
            >
              {isActive ? (
                <motion.span
                  className="absolute inset-0 -z-10 rounded-lg bg-accent/80"
                  layoutId="todo-sidebar-active"
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : null}
              <Icon className={cn("h-4 w-4 shrink-0", view.accentClass)} />
              <span className="flex-1 truncate">{view.label}</span>
              {count > 0 ? (
                <span className="font-medium text-[11px] text-muted-foreground tabular-nums">
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Custom Lists */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-2.5">
          <span className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
            Lists
          </span>
          <Button
            aria-label="New List"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={onCreateList}
            size="sm"
            title="Create new list"
            type="button"
            variant="ghost"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>

        {lists.length === 0 ? (
          <button
            className="flex w-full items-center gap-2 rounded-lg border border-border/60 border-dashed px-2.5 py-2 text-left text-muted-foreground text-xs transition-colors hover:border-border hover:text-foreground"
            onClick={onCreateList}
            type="button"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create your first list</span>
          </button>
        ) : (
          <div className="space-y-0.5">
            {lists.map((list) => {
              const isActive =
                activeView.kind === "list" && activeView.listId === list.id;
              const stats = listStats.get(list.id) ?? {
                completed: 0,
                open: 0,
                total: 0,
              };
              const colorMeta = TODO_LIST_COLOR_META[list.color];

              return (
                <div
                  className={cn(
                    "group relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors",
                    isActive
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  )}
                  key={list.id}
                >
                  {isActive ? (
                    <motion.span
                      className="absolute inset-0 -z-10 rounded-lg bg-accent/80"
                      layoutId="todo-sidebar-active"
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    />
                  ) : null}
                  <button
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    onClick={() =>
                      onSelectView({ kind: "list", listId: list.id })
                    }
                    type="button"
                  >
                    <TodoProgressPie
                      color={colorMeta.strokeColor}
                      completed={stats.completed}
                      size={16}
                      total={stats.total}
                    />
                    <span className="flex-1 truncate">{list.title}</span>
                  </button>

                  <div className="flex items-center gap-0.5">
                    {stats.open > 0 ? (
                      <span className="font-medium text-[11px] text-muted-foreground tabular-nums group-hover:hidden">
                        {stats.open}
                      </span>
                    ) : null}
                    <button
                      aria-label={`Edit ${list.title}`}
                      className="hidden rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground group-hover:inline-flex"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditList(list);
                      }}
                      type="button"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      aria-label={`Delete ${list.title}`}
                      className="hidden rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive group-hover:inline-flex"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteList(list);
                      }}
                      type="button"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
