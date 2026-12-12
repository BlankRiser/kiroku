import { Badge } from "@kiroku/ui/components/badge";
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
import { Switch } from "@kiroku/ui/components/switch";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  KeyRound,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import { type ChangeEvent, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { SixDigitPinInput } from "@/components/privacy/pin-dialogs";
import { usePrivateMemos } from "@/hooks/use-private-memos";
import { authClient } from "@/lib/auth-client";
import { resetCollectionsForSessionChange } from "@/lib/collections";

export const Route = createFileRoute("/settings/account")({
  component: AccountSettingsPage,
});

const SIX_DIGIT_REGEX = /^\d{6}$/;

function generateRandomSixDigitPin(): string {
  const randomBuffer = new Uint32Array(1);
  crypto.getRandomValues(randomBuffer);
  const value = (randomBuffer[0] ?? 0) % 1_000_000;
  return String(value).padStart(6, "0");
}

function getPinSubmitLabel(isSaving: boolean, hasPin: boolean): string {
  if (isSaving) {
    return "Saving...";
  }
  return hasPin ? "Reset PIN" : "Save 6-digit PIN";
}

function DisplayNameSection({
  currentName,
  email,
}: {
  currentName: string;
  email: string;
}) {
  const [name, setName] = useState(currentName);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setName(currentName);
  }, [currentName]);

  const handleNameChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setName(event.target.value);
    },
    []
  );

  const trimmedName = name.trim();
  const isUnchanged = trimmedName === currentName.trim();

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!trimmedName) {
        toast.error("Display name cannot be empty");
        return;
      }
      setIsSaving(true);
      try {
        const result = await authClient.updateUser({ name: trimmedName });
        if (result.error) {
          toast.error(result.error.message ?? "Could not update name");
          return;
        }
        toast.success("Display name updated");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not update display name"
        );
      } finally {
        setIsSaving(false);
      }
    },
    [trimmedName]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <User className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h3 className="font-medium text-base text-foreground">Profile</h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Update the display name shown in your workspace account menu.
            </p>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="account-display-name">Display name</Label>
                <Input
                  autoComplete="name"
                  id="account-display-name"
                  maxLength={80}
                  onChange={handleNameChange}
                  placeholder="Your name"
                  value={name}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="account-email">Email</Label>
                <Input
                  disabled
                  id="account-email"
                  readOnly
                  type="email"
                  value={email}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                disabled={isSaving || !trimmedName || isUnchanged}
                size="sm"
                type="submit"
              >
                {isSaving ? "Saving..." : "Save profile"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function ChangePasswordSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleCurrentPasswordChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setCurrentPassword(event.target.value);
    },
    []
  );

  const handleNewPasswordChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setNewPassword(event.target.value);
    },
    []
  );

  const handleConfirmPasswordChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setConfirmPassword(event.target.value);
    },
    []
  );

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!currentPassword) {
        toast.error("Enter your current password");
        return;
      }
      if (newPassword.length < 8) {
        toast.error("New password must be at least 8 characters");
        return;
      }
      if (newPassword !== confirmPassword) {
        toast.error("New passwords do not match");
        return;
      }

      setIsSaving(true);
      try {
        const result = await authClient.changePassword({
          currentPassword,
          newPassword,
          revokeOtherSessions: true,
        });
        if (result.error) {
          toast.error(result.error.message ?? "Could not change password");
          return;
        }
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        toast.success("Password updated");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not change password"
        );
      } finally {
        setIsSaving(false);
      }
    },
    [confirmPassword, currentPassword, newPassword]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <KeyRound className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h3 className="font-medium text-base text-foreground">Password</h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Verify your current password to set a new password and sign out
              other active sessions.
            </p>
          </div>

          <form className="space-y-3" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <Label htmlFor="account-current-password">Current password</Label>
              <Input
                autoComplete="current-password"
                id="account-current-password"
                onChange={handleCurrentPasswordChange}
                type="password"
                value={currentPassword}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="account-new-password">New password</Label>
                <Input
                  autoComplete="new-password"
                  id="account-new-password"
                  minLength={8}
                  onChange={handleNewPasswordChange}
                  placeholder="At least 8 characters"
                  type="password"
                  value={newPassword}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="account-confirm-password">
                  Confirm new password
                </Label>
                <Input
                  autoComplete="new-password"
                  id="account-confirm-password"
                  minLength={8}
                  onChange={handleConfirmPasswordChange}
                  type="password"
                  value={confirmPassword}
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                disabled={
                  isSaving ||
                  !currentPassword ||
                  !newPassword ||
                  !confirmPassword
                }
                size="sm"
                type="submit"
              >
                {isSaving ? "Updating..." : "Update password"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function PinSection() {
  const {
    hasPin,
    isUnlocked,
    lockPrivateView,
    privateMemoCount,
    resetPin,
    setupPin,
    toggleGlobalPrivateView,
  } = usePrivateMemos();

  const [pin, setPin] = useState("");
  const [generatedPinPreview, setGeneratedPinPreview] = useState<string | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleGeneratePin = useCallback(() => {
    const nextPin = generateRandomSixDigitPin();
    setPin(nextPin);
    setGeneratedPinPreview(nextPin);
  }, []);

  const handlePinInputChange = useCallback((next: string) => {
    setPin(next);
    setGeneratedPinPreview(null);
  }, []);

  const handleTogglePrivateView = useCallback(() => {
    toggleGlobalPrivateView().catch(() => undefined);
  }, [toggleGlobalPrivateView]);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!SIX_DIGIT_REGEX.test(pin)) {
        toast.error("Please enter a 6-digit numeric PIN");
        return;
      }

      setIsSaving(true);
      try {
        if (hasPin) {
          await resetPin(pin);
          if (isUnlocked) {
            await lockPrivateView();
          }
          toast.success("Private memo PIN updated");
        } else {
          await setupPin(pin);
          toast.success("6-digit private memo PIN saved");
        }
        setPin("");
        setGeneratedPinPreview(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not save PIN");
      } finally {
        setIsSaving(false);
      }
    },
    [hasPin, isUnlocked, lockPrivateView, pin, resetPin, setupPin]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="font-medium text-base text-foreground">
              Private Memos PIN
            </h3>
            {hasPin ? (
              <Badge className="gap-1" variant="secondary">
                <ShieldCheck className="size-3" />
                PIN active
              </Badge>
            ) : (
              <Badge variant="outline">No PIN set</Badge>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            Lock sensitive memos behind a 6-digit PIN. Existing sessions stay
            locked until you enter it.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-background/70 px-3 py-1.5 text-xs">
          {isUnlocked ? (
            <>
              <LockOpen className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Unlocked</span>
            </>
          ) : (
            <>
              <Lock className="size-3.5 text-muted-foreground" />
              <span>Locked</span>
            </>
          )}
          <span className="text-muted-foreground">({privateMemoCount})</span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-border/70 bg-background/50 px-4 py-3">
        <div className="space-y-0.5">
          <Label className="text-sm" htmlFor="account-private-view-toggle">
            Show private memos in timeline
          </Label>
          <p className="text-muted-foreground text-xs">
            {hasPin
              ? "Reveal or hide private memos for your current browser session."
              : "Set or generate a 6-digit PIN below to unlock private memos."}
          </p>
        </div>
        <Switch
          checked={isUnlocked}
          disabled={!hasPin}
          id="account-private-view-toggle"
          onCheckedChange={handleTogglePrivateView}
        />
      </div>

      <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="settings-pin-input">
            {hasPin ? "Reset 6-digit PIN" : "Create 6-digit PIN"}
          </Label>
          <Button
            onClick={handleGeneratePin}
            size="sm"
            type="button"
            variant="ghost"
          >
            <RefreshCw className="size-3.5" />
            Generate random PIN
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SixDigitPinInput
            aria-label={hasPin ? "New 6-digit PIN" : "Create 6-digit PIN"}
            disabled={isSaving}
            id="settings-pin-input"
            onChange={handlePinInputChange}
            value={pin}
          />
          <Button
            disabled={isSaving || !SIX_DIGIT_REGEX.test(pin)}
            size="sm"
            type="submit"
            variant="secondary"
          >
            <KeyRound className="size-3.5" />
            {getPinSubmitLabel(isSaving, hasPin)}
          </Button>
        </div>

        {generatedPinPreview ? (
          <p className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-muted-foreground text-xs">
            Generated PIN:{" "}
            <span className="font-mono font-semibold text-foreground tracking-widest">
              {generatedPinPreview}
            </span>{" "}
            — save or write it down before submitting.
          </p>
        ) : null}
      </form>
    </div>
  );
}

function DeleteAccountSection() {
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const handleOpenDialog = useCallback(() => {
    setDialogOpen(true);
  }, []);

  const handleCloseDialog = useCallback(() => {
    setDialogOpen(false);
    setPassword("");
  }, []);

  const handleOpenChange = useCallback((open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setPassword("");
    }
  }, []);

  const handlePasswordChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setPassword(event.target.value);
    },
    []
  );

  const handleConfirmDelete = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!password) {
        toast.error("Please enter your password to confirm");
        return;
      }

      setIsDeleting(true);
      try {
        const result = await authClient.deleteUser({ password });
        if (result.error) {
          toast.error(result.error.message ?? "Could not delete account");
          return;
        }
        setDialogOpen(false);
        setPassword("");
        await resetCollectionsForSessionChange();
        toast.success(
          "Your account and all data have been permanently deleted"
        );
        await navigate({ to: "/" });
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not delete account"
        );
      } finally {
        setIsDeleting(false);
      }
    },
    [navigate, password]
  );

  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive">
            <ShieldAlert className="size-4" />
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-base text-foreground">
              Delete account
            </h3>
            <p className="max-w-lg text-muted-foreground text-xs leading-relaxed">
              Permanently delete your account, all public and private memos,
              tags, and saved preferences. This action cannot be undone.
            </p>
          </div>
        </div>

        <Button
          onClick={handleOpenDialog}
          size="sm"
          type="button"
          variant="destructive"
        >
          <Trash2 className="size-3.5" />
          Delete account
        </Button>
      </div>

      <Dialog onOpenChange={handleOpenChange} open={dialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete account permanently?</DialogTitle>
            <DialogDescription>
              This will immediately delete your account along with all memos,
              tags, and preferences. Enter your password to confirm.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleConfirmDelete}>
            <div className="space-y-1.5">
              <Label htmlFor="delete-account-password">Password</Label>
              <Input
                autoComplete="current-password"
                autoFocus
                disabled={isDeleting}
                id="delete-account-password"
                onChange={handlePasswordChange}
                placeholder="Enter your account password"
                type="password"
                value={password}
              />
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                disabled={isDeleting}
                onClick={handleCloseDialog}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                disabled={isDeleting || !password}
                type="submit"
                variant="destructive"
              >
                {isDeleting ? "Deleting..." : "Permanently delete"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AccountSettingsPage() {
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;

  if (isPending) {
    return (
      <section aria-labelledby="account-heading" className="space-y-4">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="account-heading"
        >
          Account
        </h2>
        <div className="h-32 animate-pulse rounded-xl border border-border/60 bg-muted/40" />
      </section>
    );
  }

  if (!user) {
    return (
      <section aria-labelledby="account-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            className="font-heading font-semibold text-foreground text-lg tracking-tight"
            id="account-heading"
          >
            Account
          </h2>
          <p className="text-muted-foreground text-sm">
            Manage your profile, password, private memos PIN, and account data.
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
          <p className="text-muted-foreground text-sm">
            Sign in to update your display name, change your password, manage a
            private memo PIN, or delete your account.
          </p>
          <Button
            className="mt-4"
            render={<Link to="/login" />}
            size="sm"
            variant="secondary"
          >
            Sign in
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="account-heading" className="space-y-6">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="account-heading"
        >
          Account
        </h2>
        <p className="text-muted-foreground text-sm">
          Manage your profile, password, private memo PIN, and data removal.
        </p>
      </div>

      <div className="space-y-4">
        <DisplayNameSection
          currentName={user.name ?? ""}
          email={user.email ?? ""}
        />
        <ChangePasswordSection />
        <PinSection />
        <DeleteAccountSection />
      </div>
    </section>
  );
}
