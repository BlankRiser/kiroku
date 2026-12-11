import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { Label } from "@kiroku/ui/components/label";
import { Switch } from "@kiroku/ui/components/switch";
import { createFileRoute, Link } from "@tanstack/react-router";
import { KeyRound, Lock, LockOpen, ShieldCheck } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { AppearanceSelector } from "@/components/appearance-selector";
import { SixDigitPinInput } from "@/components/privacy/pin-dialogs";
import { usePrivateMemos } from "@/hooks/use-private-memos";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

const SIX_DIGIT_REGEX = /^\d{6}$/;

function getPinSubmitLabel(isSaving: boolean, hasPin: boolean): string {
  if (isSaving) {
    return "Saving...";
  }
  return hasPin ? "Reset PIN" : "Save 6-digit PIN";
}

function PinManagementForm({
  hasPin,
  onResetPin,
  onSetupPin,
}: {
  hasPin: boolean;
  onResetPin: (newPin: string) => Promise<void>;
  onSetupPin: (pin: string) => Promise<void>;
}) {
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleNewPinChange = useCallback((next: string) => {
    setNewPin(next);
    setError(null);
  }, []);

  const handleConfirmPinChange = useCallback((next: string) => {
    setConfirmPin(next);
    setError(null);
  }, []);

  const handlePinSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!SIX_DIGIT_REGEX.test(newPin)) {
        setError("Enter a 6-digit numeric PIN.");
        return;
      }
      if (newPin !== confirmPin) {
        setError("PINs do not match.");
        setConfirmPin("");
        return;
      }

      setIsSaving(true);
      setError(null);
      try {
        if (hasPin) {
          await onResetPin(newPin);
          toast.success("Privacy PIN reset. Private memos locked.");
        } else {
          await onSetupPin(newPin);
          toast.success("Privacy PIN created.");
        }
        setNewPin("");
        setConfirmPin("");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not save your 6-digit PIN."
        );
      } finally {
        setIsSaving(false);
      }
    },
    [confirmPin, hasPin, newPin, onResetPin, onSetupPin]
  );

  const submitLabel = getPinSubmitLabel(isSaving, hasPin);

  return (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      onSubmit={handlePinSubmit}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <KeyRound className="size-4" />
        </div>
        <div className="space-y-0.5">
          <h3 className="font-medium text-foreground text-sm">
            {hasPin ? "Reset 6-digit PIN" : "Create 6-digit PIN"}
          </h3>
          <p className="text-muted-foreground text-xs">
            {hasPin
              ? "Choose a new 6-digit PIN. Any unlocked sessions will automatically lock."
              : "Create your 6-digit PIN before marking your first memo private."}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="settings-pin-new">
            {hasPin ? "New 6-digit PIN" : "6-digit PIN"}
          </Label>
          <SixDigitPinInput
            aria-label="New 6-digit PIN"
            disabled={isSaving}
            id="settings-pin-new"
            onChange={handleNewPinChange}
            value={newPin}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-pin-confirm">Confirm 6-digit PIN</Label>
          <SixDigitPinInput
            aria-label="Confirm 6-digit PIN"
            disabled={isSaving}
            id="settings-pin-confirm"
            onChange={handleConfirmPinChange}
            value={confirmPin}
          />
        </div>
      </div>

      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-end">
        <Button
          disabled={
            isSaving ||
            !SIX_DIGIT_REGEX.test(newPin) ||
            !SIX_DIGIT_REGEX.test(confirmPin)
          }
          size="sm"
          type="submit"
        >
          <ShieldCheck className="size-3.5" />
          <span>{submitLabel}</span>
        </Button>
      </div>
    </form>
  );
}

function PrivateMemoSettingsSection() {
  const {
    isSignedIn,
    hasPin,
    isUnlocked,
    privateMemoCount,
    isLoadingStatus,
    toggleGlobalPrivateView,
    setupPin,
    resetPin,
  } = usePrivateMemos();

  const handleToggleVisibility = useCallback(() => {
    toggleGlobalPrivateView().catch(() => undefined);
  }, [toggleGlobalPrivateView]);

  return (
    <section aria-labelledby="privacy-settings-heading" className="space-y-6">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="privacy-settings-heading"
        >
          Private memos &amp; PIN
        </h2>
        <p className="text-muted-foreground text-sm">
          Protect sensitive entries behind a 6-digit PIN. When locked, only
          timestamps appear in your timeline.
        </p>
      </div>

      {isSignedIn ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                {isUnlocked ? (
                  <LockOpen className="size-4 text-primary" />
                ) : (
                  <Lock className="size-4 text-muted-foreground" />
                )}
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground text-sm">
                    Show private memos
                  </span>
                  <Badge variant={hasPin ? "secondary" : "outline"}>
                    {hasPin ? "PIN active" : "No PIN set"}
                  </Badge>
                </div>
                <p className="text-muted-foreground text-xs">
                  {privateMemoCount}{" "}
                  {privateMemoCount === 1 ? "private entry" : "private entries"}{" "}
                  {isUnlocked ? "currently unlocked" : "currently hidden"}
                </p>
              </div>
            </div>

            <Switch
              aria-label="Show private memos"
              checked={isUnlocked}
              disabled={isLoadingStatus}
              onCheckedChange={handleToggleVisibility}
            />
          </div>

          <PinManagementForm
            hasPin={hasPin}
            onResetPin={resetPin}
            onSetupPin={setupPin}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/80 border-dashed bg-muted/25 px-4 py-4">
          <div className="flex items-center gap-3">
            <Lock className="size-4 text-muted-foreground" />
            <p className="text-muted-foreground text-xs">
              Sign in to create private memos and manage your 6-digit PIN.
            </p>
          </div>
          <Button render={<Link to="/login" />} size="xs" variant="outline">
            Sign in
          </Button>
        </div>
      )}
    </section>
  );
}

function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-10 px-4 py-8 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-heading font-semibold text-2xl text-foreground tracking-tight">
          Settings
        </h1>
        <p className="text-muted-foreground text-sm">
          Manage private memo security and workspace appearance.
        </p>
      </header>

      <PrivateMemoSettingsSection />

      <div className="border-border/70 border-t pt-8">
        <AppearanceSelector headingLevel="h2" />
      </div>
    </main>
  );
}
