import { Button } from "@kiroku/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kiroku/ui/components/card";
import { KIROKU_THEMES } from "@kiroku/ui/lib/theme";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { useTheme } from "@/components/theme-provider";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/dashboard")({
  component: RouteComponent,
});

function RouteComponent() {
  const { session } = Route.useRouteContext();
  const { theme, mode, resolvedMode } = useTheme();
  const privateData = useQuery(orpc.privateData.queryOptions());

  const activeTheme =
    KIROKU_THEMES.find((item) => item.id === theme) ?? KIROKU_THEMES[0];

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <div className="space-y-1">
        <h1 className="font-heading font-semibold text-2xl text-foreground">
          Dashboard
        </h1>
        <p className="text-muted-foreground text-sm">
          Welcome {session.data?.user.name}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Private API</CardTitle>
            <CardDescription>Authenticated session check</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-foreground text-sm">
              {privateData.data?.message ?? "Loading..."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workspace Theme</CardTitle>
            <CardDescription>
              Saved automatically to your account
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <div className="text-sm">
              <p className="font-medium text-foreground">{activeTheme.name}</p>
              <p className="text-muted-foreground text-xs">
                Mode: {mode}
                {mode === "system" ? ` (${resolvedMode})` : ""}
              </p>
            </div>
            <Link to="/appearance">
              <Button size="sm" variant="outline">
                Customize
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
