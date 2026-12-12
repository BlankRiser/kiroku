import { Badge } from "@kiroku/ui/components/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@kiroku/ui/components/sidebar";
import { Toggle } from "@kiroku/ui/components/toggle";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { Link, useMatchRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarDays,
  CheckSquare,
  Feather,
  FileText,
  Info,
  Keyboard,
  Lock,
  LockOpen,
  MessageSquareText,
  Palette,
  Settings,
  StickyNote,
  UserCog,
  Workflow,
} from "lucide-react";
import { useCallback } from "react";

import { ModeToggle } from "@/components/mode-toggle";
import { KeyboardShortcutsDialog } from "@/components/navigation/keyboard-shortcuts-dialog";
import { TagSidebarSection } from "@/components/tags/tag-sidebar-section";
import UserMenu from "@/components/user-menu";
import { useMemoWorkspace } from "@/hooks/use-memo-workspace";
import { usePrivateMemos } from "@/hooks/use-private-memos";

const PRIMARY_NAV = [
  {
    to: "/",
    label: "Memos",
    icon: MessageSquareText,
    soon: false,
  },
  {
    to: "/notes",
    label: "Notes",
    icon: FileText,
    soon: true,
  },
  {
    to: "/todo",
    label: "To-do",
    icon: CheckSquare,
    soon: false,
  },
  {
    to: "/calendar",
    label: "Calendar",
    icon: CalendarDays,
    soon: true,
  },
] as const;

const SETTINGS_NAV = [
  {
    to: "/settings/personalization",
    label: "Personalisation",
    icon: Palette,
  },
  {
    to: "/settings/account",
    label: "Account",
    icon: UserCog,
  },
  {
    to: "/settings/memo",
    label: "Memo",
    icon: StickyNote,
  },
  {
    to: "/settings/rules",
    label: "Rules",
    icon: Workflow,
  },
  {
    to: "/settings/import-export",
    label: "Import & Export",
    icon: ArrowLeftRight,
  },
  {
    to: "/settings/shortcuts",
    label: "Shortcuts",
    icon: Keyboard,
  },
  {
    to: "/settings/about",
    label: "About",
    icon: Info,
  },
] as const;

function AppSidebar() {
  const { setIsShortcutsOpen } = useMemoWorkspace();
  const { isSignedIn, isUnlocked, privateMemoCount, toggleGlobalPrivateView } =
    usePrivateMemos();
  const { setOpenMobile } = useSidebar();
  const matchRoute = useMatchRoute();
  const isMemosRoute = Boolean(matchRoute({ to: "/", fuzzy: false }));
  const isSettingsRoute = Boolean(matchRoute({ to: "/settings", fuzzy: true }));

  const handlePrivacyToggleChange = useCallback(() => {
    setOpenMobile(false);
    toggleGlobalPrivateView().catch(() => undefined);
  }, [setOpenMobile, toggleGlobalPrivateView]);

  const closeMobile = useCallback(() => {
    setOpenMobile(false);
  }, [setOpenMobile]);

  const handleOpenShortcuts = useCallback(() => {
    setOpenMobile(false);
    setIsShortcutsOpen(true);
  }, [setIsShortcutsOpen, setOpenMobile]);

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="px-3 pt-3 pb-1">
        <div className="flex items-center justify-between gap-2">
          <Link
            className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-foreground transition-opacity hover:opacity-85"
            onClick={closeMobile}
            to="/"
          >
            <span className="flex size-7 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <Feather className="size-3.5" />
            </span>
            <span className="font-heading font-semibold text-base tracking-tight">
              Kiroku
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <ModeToggle />
            <SidebarTrigger className="hidden size-7 text-muted-foreground md:inline-flex" />
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-1 py-2">
        {isSettingsRoute ? (
          <>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      onClick={closeMobile}
                      render={<Link to="/" />}
                      tooltip="Back to Memos"
                    >
                      <ArrowLeft className="size-4 shrink-0" />
                      <span>Back to Memos</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>Settings</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {SETTINGS_NAV.map((item) => {
                    const Icon = item.icon;
                    const isActive = Boolean(
                      matchRoute({
                        to: item.to,
                        fuzzy: false,
                      })
                    );

                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          isActive={isActive}
                          onClick={closeMobile}
                          render={<Link to={item.to} />}
                          tooltip={item.label}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        ) : (
          <>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {PRIMARY_NAV.map((item) => {
                    const Icon = item.icon;
                    const isActive = Boolean(
                      matchRoute({
                        to: item.to,
                        fuzzy: item.to !== "/",
                      })
                    );

                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          isActive={isActive}
                          onClick={closeMobile}
                          render={<Link to={item.to} />}
                          tooltip={item.label}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                        {item.soon ? (
                          <SidebarMenuBadge className="pointer-events-none">
                            <Badge
                              className="h-4 px-1.5 text-[10px] text-muted-foreground"
                              variant="outline"
                            >
                              Soon
                            </Badge>
                          </SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {isMemosRoute ? <TagSidebarSection /> : null}
          </>
        )}
      </SidebarContent>

      <SidebarFooter className="border-sidebar-border/70 border-t px-2 pt-2 pb-3">
        {isSettingsRoute ? null : (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={isSettingsRoute}
                onClick={closeMobile}
                render={<Link to="/settings" />}
                size="sm"
              >
                <Settings className="size-3.5" />
                <span>Settings</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={handleOpenShortcuts}
                size="sm"
                type="button"
              >
                <Keyboard className="size-3.5" />
                <span>Shortcuts</span>
              </SidebarMenuButton>
              <SidebarMenuBadge>
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
                  ?
                </kbd>
              </SidebarMenuBadge>
            </SidebarMenuItem>
          </SidebarMenu>
        )}

        {isSignedIn ? (
          <Toggle
            aria-label={
              isUnlocked ? "Hide private memos" : "Show private memos"
            }
            className="h-8 w-full justify-between rounded-xl px-2.5 font-normal text-xs aria-pressed:border-primary/30 aria-pressed:bg-primary/12 aria-pressed:text-primary"
            onPressedChange={handlePrivacyToggleChange}
            pressed={isUnlocked}
            size="sm"
            variant="outline"
          >
            <span className="flex min-w-0 items-center gap-2">
              {isUnlocked ? (
                <LockOpen className="size-3.5 shrink-0" />
              ) : (
                <Lock className="size-3.5 shrink-0" />
              )}
              <span className="truncate">Show private</span>
            </span>
            {privateMemoCount > 0 ? (
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                {privateMemoCount}
              </span>
            ) : null}
          </Toggle>
        ) : null}

        <UserMenu />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const {
    isShortcutsOpen,
    setIsShortcutsOpen,
    editingMemoId,
    setEditingMemoId,
    selectedMemoId,
    setSelectedMemoId,
    focusComposer,
    focusSearch,
    focusTagSearch,
  } = useMemoWorkspace();
  const { open, openMobile, setOpen, setOpenMobile } = useSidebar();

  const navigate = useNavigate();
  const matchRoute = useMatchRoute();
  const isMemosRoute = Boolean(matchRoute({ to: "/", fuzzy: false }));
  const isTodoRoute = Boolean(matchRoute({ to: "/todo", fuzzy: false }));

  const ensureMemosRoute = (afterNavigate: () => void) => {
    if (isMemosRoute) {
      afterNavigate();
      return;
    }
    navigate({ to: "/" })
      .then(() => {
        requestAnimationFrame(afterNavigate);
      })
      .catch(() => undefined);
  };

  useHotkeys([
    {
      hotkey: "Mod+N",
      callback: () => {
        if (isMemosRoute) {
          focusComposer();
        }
      },
      options: { ignoreInputs: false, preventDefault: true },
    },
    {
      hotkey: "N",
      callback: () => {
        if (!isTodoRoute) {
          ensureMemosRoute(focusComposer);
        }
      },
    },
    {
      hotkey: "/",
      callback: () => {
        if (!isTodoRoute) {
          ensureMemosRoute(focusSearch);
        }
      },
    },
    {
      hotkey: ["G", "T"],
      callback: () =>
        ensureMemosRoute(() => {
          setOpen(true);
          setOpenMobile(true);
          requestAnimationFrame(() => {
            focusTagSearch();
          });
        }),
      options: { timeout: 1000 },
    },
    {
      hotkey: "?",
      callback: () => setIsShortcutsOpen(!isShortcutsOpen),
    },
    {
      hotkey: "Escape",
      callback: () => {
        if (isShortcutsOpen) {
          setIsShortcutsOpen(false);
        } else if (openMobile) {
          setOpenMobile(false);
        } else if (editingMemoId) {
          setEditingMemoId(null);
        } else if (selectedMemoId) {
          setSelectedMemoId(null);
        }
      },
    },
  ]);

  return (
    <>
      <AppSidebar />

      <SidebarInset className="min-w-0 overflow-hidden">
        <header className="flex shrink-0 items-center justify-between border-border/70 border-b bg-background/90 px-3 py-2 backdrop-blur-xs md:hidden">
          <div className="flex items-center gap-2">
            <SidebarTrigger />
            <Link className="flex items-center gap-2" to="/">
              <span className="flex size-6 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Feather className="size-3" />
              </span>
              <span className="font-heading font-semibold text-sm">Kiroku</span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            <ModeToggle />
          </div>
        </header>

        {open ? null : (
          <div className="pointer-events-none fixed top-3 left-3 z-20 hidden md:block">
            <SidebarTrigger className="pointer-events-auto border border-border/70 bg-background/85 shadow-xs backdrop-blur-xs" />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </SidebarInset>

      <KeyboardShortcutsDialog />
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider className="h-svh min-h-0 overflow-hidden bg-background text-foreground">
      <AppShellInner>{children}</AppShellInner>
    </SidebarProvider>
  );
}
