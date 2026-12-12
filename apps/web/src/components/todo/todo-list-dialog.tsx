import {
  TODO_LIST_COLORS,
  type TodoListColor,
  type TodoListItem,
} from "@kiroku/shared/schemas/todo";
import { Button } from "@kiroku/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kiroku/ui/components/dialog";
import { Input } from "@kiroku/ui/components/input";
import { Label } from "@kiroku/ui/components/label";
import { Textarea } from "@kiroku/ui/components/textarea";
import { cn } from "@kiroku/ui/lib/utils";
import { useForm } from "@tanstack/react-form";
import { useEffect, useState } from "react";

import { MemoMarkdown } from "@/components/memo/markdown/memo-markdown";
import { TODO_LIST_COLOR_META } from "@/components/todo/todo-constants";

interface TodoListDialogProps {
  initialList?: TodoListItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: {
    color: TodoListColor;
    description: string;
    title: string;
  }) => Promise<void> | void;
  open: boolean;
}

export function TodoListDialog({
  open,
  onOpenChange,
  initialList,
  onSubmit,
}: TodoListDialogProps) {
  const [previewMode, setPreviewMode] = useState(false);

  const form = useForm({
    defaultValues: {
      title: initialList?.title ?? "",
      description: initialList?.description ?? "",
      color: (initialList?.color ?? "sky") as TodoListColor,
    },
    onSubmit: async ({ value }) => {
      await onSubmit({
        title: value.title.trim(),
        description: value.description,
        color: value.color,
      });
      onOpenChange(false);
    },
  });

  useEffect(() => {
    if (open) {
      setPreviewMode(false);
      form.reset({
        title: initialList?.title ?? "",
        description: initialList?.description ?? "",
        color: (initialList?.color ?? "sky") as TodoListColor,
      });
    }
  }, [form, initialList, open]);

  const isEditing = Boolean(initialList);

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit List" : "New List"}</DialogTitle>
          <DialogDescription>
            Group related to-dos into a focused list with a Markdown overview.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}
        >
          <form.Field
            name="title"
            validators={{
              onChange: ({ value }) =>
                value.trim().length === 0
                  ? "List name is required"
                  : value.trim().length > 120
                    ? "Keep list name under 120 characters"
                    : undefined,
            }}
          >
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="todo-list-title">Name</Label>
                <Input
                  autoFocus
                  id="todo-list-title"
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder="e.g., Launch Kiroku 2.0, Home Renovation"
                  value={field.state.value}
                />
                {field.state.meta.isTouched &&
                field.state.meta.errors.length > 0 ? (
                  <p className="text-destructive text-xs">
                    {field.state.meta.errors.join(", ")}
                  </p>
                ) : null}
              </div>
            )}
          </form.Field>

          <form.Field name="color">
            {(field) => (
              <div className="space-y-1.5">
                <Label>Color</Label>
                <div className="flex flex-wrap gap-2">
                  {TODO_LIST_COLORS.map((color) => {
                    const meta = TODO_LIST_COLOR_META[color];
                    const selected = field.state.value === color;
                    return (
                      <button
                        aria-label={meta.label}
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "border-foreground ring-2 ring-foreground/20"
                            : "border-border/60"
                        )}
                        key={color}
                        onClick={() => field.handleChange(color)}
                        title={meta.label}
                        type="button"
                      >
                        <span
                          className={cn("h-4 w-4 rounded-full", meta.dotClass)}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </form.Field>

          <form.Field name="description">
            {(field) => (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="todo-list-description">
                    Notes (Markdown)
                  </Label>
                  <button
                    className="font-medium text-muted-foreground text-xs transition-colors hover:text-foreground"
                    onClick={() => setPreviewMode((prev) => !prev)}
                    type="button"
                  >
                    {previewMode ? "Edit" : "Preview"}
                  </button>
                </div>
                {previewMode ? (
                  <div className="min-h-24 rounded-md border border-border/70 bg-muted/25 px-3 py-2 text-sm">
                    {field.state.value.trim() ? (
                      <MemoMarkdown content={field.state.value} />
                    ) : (
                      <p className="text-muted-foreground text-xs italic">
                        Nothing to preview yet.
                      </p>
                    )}
                  </div>
                ) : (
                  <Textarea
                    className="min-h-24 resize-y text-sm"
                    id="todo-list-description"
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="Add goals, links, or **Markdown** notes for this list..."
                    value={field.state.value}
                  />
                )}
              </div>
            )}
          </form.Field>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>
            <form.Subscribe
              selector={(state) => ({
                canSubmit: state.canSubmit,
                isSubmitting: state.isSubmitting,
                title: state.values.title,
              })}
            >
              {({ canSubmit, isSubmitting, title }) => (
                <Button
                  disabled={!canSubmit || isSubmitting || !title.trim()}
                  type="submit"
                >
                  {isEditing ? "Save Changes" : "Create List"}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
