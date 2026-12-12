import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { Feather } from "lucide-react";
import { useState } from "react";
import z from "zod";

import { AuthThemeToggle } from "@/components/auth-theme-toggle";
import SignInForm from "@/components/sign-in-form";
import SignUpForm from "@/components/sign-up-form";

function sanitizeRedirectPath(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!(trimmed.startsWith("/") && !trimmed.startsWith("//"))) {
    return undefined;
  }
  return trimmed;
}

const loginSearchSchema = z.object({
  redirect: z.preprocess(sanitizeRedirectPath, z.string().optional()),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  component: RouteComponent,
});

function RouteComponent() {
  const [showSignIn, setShowSignIn] = useState(true);
  const { redirect } = useSearch({ from: "/login" });

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Link
          aria-label="Kiroku home"
          className="flex items-center gap-2.5"
          to="/"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Feather aria-hidden="true" className="size-[18px]" />
          </span>
          <span className="font-heading font-semibold text-lg tracking-tight">
            Kiroku
          </span>
        </Link>
        <AuthThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-5 pt-2 pb-14 sm:px-8">
        <div className="w-full max-w-[440px]">
          <div className="mb-7 text-center">
            <p className="mb-3 font-medium text-primary text-xs uppercase tracking-[0.18em]">
              Your personal workspace
            </p>
            <p className="mx-auto max-w-sm text-muted-foreground text-sm leading-6">
              Keep notes, tasks, and everyday thoughts together, in a space
              that stays yours.
            </p>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm sm:p-8">
            {showSignIn ? (
              <SignInForm
                onSwitchToSignUp={() => setShowSignIn(false)}
                redirectTo={redirect}
              />
            ) : (
              <SignUpForm
                onSwitchToSignIn={() => setShowSignIn(true)}
                redirectTo={redirect}
              />
            )}
          </div>

          <p className="mt-6 text-center text-muted-foreground text-xs">
            Your notes stay yours. Always.
          </p>
        </div>
      </main>
    </div>
  );
}
