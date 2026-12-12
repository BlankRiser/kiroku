import { Avatar, AvatarFallback } from "@kiroku/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kiroku/ui/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@kiroku/ui/components/sidebar";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronsUpDown, LogIn, LogOut, Star } from "lucide-react";
import { useCallback } from "react";

import { authClient } from "@/lib/auth-client";
import { resetCollectionsForSessionChange } from "@/lib/collections";
import { clearPrivateUnlockToken } from "@/lib/private-unlock-token";

const WHITESPACE_REGEX = /\s+/;

function getInitials(name: string | null | undefined, email?: string | null) {
  const source = (name || email || "K").trim();
  const parts = source.split(WHITESPACE_REGEX).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function UserMenu() {
  const navigate = useNavigate();
  const currentHref = useRouterState({
    select: (state) => state.location.href,
  });
  const { data: session, isPending } = authClient.useSession();

  const handleSignOut = useCallback(() => {
    clearPrivateUnlockToken();
    authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          resetCollectionsForSessionChange().catch(() => undefined);
          navigate({
            to: "/",
          });
        },
      },
    });
  }, [navigate]);

  if (isPending) {
    return <Skeleton className="h-9 w-full rounded-lg" />;
  }

  if (!session) {
    const redirectTarget =
      currentHref && currentHref !== "/" && !currentHref.startsWith("/login")
        ? currentHref
        : undefined;
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            render={
              <Link
                search={redirectTarget ? { redirect: redirectTarget } : {}}
                to="/login"
              />
            }
            tooltip="Sign in"
            variant="outline"
          >
            <LogIn className="size-4" />
            <span>Sign in</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  const initials = getInitials(session.user.name, session.user.email);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                size="lg"
                tooltip={session.user.name ?? "Account"}
              />
            }
          >
            <Avatar className="rounded-lg" size="sm">
              <AvatarFallback className="rounded-lg bg-primary/12 font-medium text-primary text-xs">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-xs leading-tight">
              <span className="truncate font-medium text-foreground">
                {session.user.name || "Personal"}
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                {session.user.email}
              </span>
            </div>
            <ChevronsUpDown className="ml-auto size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="min-w-56 bg-popover"
            side="top"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-2 font-normal">
                <Avatar size="sm">
                  <AvatarFallback className="bg-primary/12 font-medium text-primary text-xs">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-medium text-foreground text-xs">
                    {session.user.name || "Personal"}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {session.user.email}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                render={
                  <a
                    href="https://github.com/blankriser/kiroku"
                    rel="noopener noreferrer"
                    target="_blank"
                  />
                }
              >
                <Star className="size-4" />
                <span>Star us on GitHub</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleSignOut} variant="destructive">
                <LogOut className="size-4" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
