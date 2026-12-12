import { cn } from "@kiroku/ui/lib/utils";
import { motion } from "motion/react";

interface TodoProgressPieProps {
  className?: string;
  color?: string;
  completed: number;
  size?: number;
  total: number;
}

export function TodoProgressPie({
  completed,
  total,
  size = 16,
  color = "currentColor",
  className,
}: TodoProgressPieProps) {
  const ratio = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;
  const strokeWidth = 2;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <svg
      aria-hidden="true"
      className={cn("shrink-0 -rotate-90", className)}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      width={size}
    >
      <circle
        cx={center}
        cy={center}
        fill="none"
        r={radius}
        stroke="currentColor"
        strokeOpacity={0.22}
        strokeWidth={strokeWidth}
      />
      {ratio > 0 ? (
        <motion.circle
          animate={{ strokeDashoffset: dashOffset }}
          cx={center}
          cy={center}
          fill="none"
          initial={false}
          r={radius}
          stroke={color}
          strokeDasharray={circumference}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
    </svg>
  );
}
