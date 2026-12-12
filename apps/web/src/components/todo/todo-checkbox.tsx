import type { TodoStatus } from "@kiroku/shared/schemas/todo";
import { cn } from "@kiroku/ui/lib/utils";
import { motion } from "motion/react";
import { useCallback } from "react";

interface TodoCheckboxProps {
  accentColor?: string;
  className?: string;
  onToggle: () => void;
  size?: "sm" | "md";
  status: TodoStatus;
}

function getCheckboxAriaLabel(status: TodoStatus): string {
  if (status === "completed") {
    return "Mark to-do as open";
  }
  if (status === "canceled") {
    return "Restore canceled to-do";
  }
  return "Complete to-do";
}

export function TodoCheckbox({
  status,
  onToggle,
  size = "md",
  accentColor,
  className,
}: TodoCheckboxProps) {
  const isCompleted = status === "completed";
  const isCanceled = status === "canceled";
  const isDone = isCompleted || isCanceled;
  const boxSize = size === "sm" ? "size-4" : "size-[18px]";

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onToggle();
    },
    [onToggle]
  );

  return (
    <motion.button
      aria-checked={isDone}
      aria-label={getCheckboxAriaLabel(status)}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-[5px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        boxSize,
        isCompleted && "border-primary bg-primary text-primary-foreground",
        isCanceled &&
          "border-muted-foreground/40 border-dashed bg-muted/60 text-muted-foreground",
        !isDone &&
          "border-muted-foreground/45 bg-background/80 hover:border-primary/70 hover:bg-primary/5",
        className
      )}
      onClick={handleClick}
      role="checkbox"
      style={
        !isDone && accentColor
          ? { borderColor: `${accentColor}75` }
          : undefined
      }
      type="button"
      whileTap={{ scale: 0.88 }}
    >
      {isCompleted ? (
        <svg
          aria-hidden="true"
          className="size-3"
          fill="none"
          viewBox="0 0 12 12"
        >
          <motion.path
            animate={{ pathLength: 1, opacity: 1 }}
            d="M2.5 6.2L5 8.7L9.5 3.5"
            initial={{ pathLength: 0, opacity: 0 }}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
      ) : null}
      {isCanceled ? (
        <svg
          aria-hidden="true"
          className="size-2.5"
          fill="none"
          viewBox="0 0 12 12"
        >
          <motion.path
            animate={{ pathLength: 1, opacity: 1 }}
            d="M3 3L9 9M9 3L3 9"
            initial={{ pathLength: 0, opacity: 0 }}
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth={1.8}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
      ) : null}
    </motion.button>
  );
}
