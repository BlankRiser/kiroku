import { Button } from "@kiroku/ui/components/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";

interface ComingSoonSectionProps {
  description: string;
  highlights: readonly string[];
  icon: LucideIcon;
  title: string;
}

export function ComingSoonSection({
  title,
  description,
  icon: Icon,
  highlights,
}: ComingSoonSectionProps) {
  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col justify-center px-6 py-12">
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6 rounded-2xl border border-border/80 bg-card/70 p-6 sm:p-8"
        initial={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
              <Icon className="size-5" />
            </div>
            <div>
              <h1 className="font-heading font-semibold text-foreground text-xl">
                {title}
              </h1>
              <p className="text-muted-foreground text-xs">
                Planned for an upcoming release
              </p>
            </div>
          </div>
          <span className="rounded-full border border-border bg-muted/70 px-2.5 py-1 font-medium text-muted-foreground text-xs">
            Coming soon
          </span>
        </div>

        <p className="text-foreground/85 text-sm leading-relaxed">
          {description}
        </p>

        <div className="space-y-2 border-border/60 border-t pt-4">
          <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
            On the roadmap
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {highlights.map((item) => (
              <li
                className="flex items-center gap-2 text-muted-foreground text-xs"
                key={item}
              >
                <span className="size-1.5 shrink-0 rounded-full bg-primary/70" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-1">
          <Link to="/">
            <Button size="sm" variant="outline">
              <ArrowLeft className="size-3.5" />
              <span>Return to Memos</span>
            </Button>
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
