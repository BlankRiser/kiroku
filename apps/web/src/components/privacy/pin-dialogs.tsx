import { Button } from "@kiroku/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kiroku/ui/components/dialog";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@kiroku/ui/components/input-otp";
import { Label } from "@kiroku/ui/components/label";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { usePrivateMemos } from "@/hooks/use-private-memos";

const DIGITS_ONLY_PATTERN = "^[0-9]*$";
const SIX_DIGIT_REGEX = /^\d{6}$/;

export function SixDigitPinInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  autoFocus = false,
  id,
  "aria-label": ariaLabel = "6-digit PIN",
}: {
  "aria-label"?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  id?: string;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
  value: string;
}) {
  const [masked, setMasked] = useState(true);

  const handleToggleMasked = useCallback(() => {
    setMasked((prev) => !prev);
  }, []);

  return (
    <div className="flex items-center gap-2">
      <InputOTP
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        disabled={disabled}
        id={id}
        inputMode="numeric"
        maxLength={6}
        onChange={onChange}
        onComplete={onComplete}
        pattern={DIGITS_ONLY_PATTERN}
        value={value}
      >
        <InputOTPGroup>
          <InputOTPSlot index={0} masked={masked} />
          <InputOTPSlot index={1} masked={masked} />
          <InputOTPSlot index={2} masked={masked} />
          <InputOTPSlot index={3} masked={masked} />
          <InputOTPSlot index={4} masked={masked} />
          <InputOTPSlot index={5} masked={masked} />
        </InputOTPGroup>
      </InputOTP>

      <Button
        aria-label={masked ? "Show PIN digits" : "Hide PIN digits"}
        className="text-muted-foreground hover:text-foreground"
        onClick={handleToggleMasked}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        {masked ? (
          <Eye className="size-3.5" />
        ) : (
          <EyeOff className="size-3.5" />
        )}
      </Button>
    </div>
  );
}

function SetupPinDialogContent() {
  const { resolveActivePinDialog, setupPin } = usePrivateMemos();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePinChange = useCallback((next: string) => {
    setPin(next);
    setError(null);
  }, []);

  const handleConfirmChange = useCallback((next: string) => {
    setConfirmPin(next);
    setError(null);
  }, []);

  const handleCancel = useCallback(() => {
    resolveActivePinDialog(false);
  }, [resolveActivePinDialog]);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!SIX_DIGIT_REGEX.test(pin)) {
        setError("Enter a 6-digit numeric PIN.");
        return;
      }
      if (pin !== confirmPin) {
        setError("PINs do not match.");
        setConfirmPin("");
        return;
      }

      setIsSubmitting(true);
      setError(null);
      try {
        await setupPin(pin);
        toast.success("Private memo PIN created");
        resolveActivePinDialog(true);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not save privacy PIN."
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [confirmPin, pin, resolveActivePinDialog, setupPin]
  );

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <DialogHeader>
        <div className="mb-1 flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="size-4.5" />
        </div>
        <DialogTitle>Create a 6-digit privacy PIN</DialogTitle>
        <DialogDescription>
          Private memos stay hidden across your timeline until you unlock them
          with this PIN. You can reset it anytime in Settings.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3.5 py-1">
        <div className="space-y-1.5">
          <Label htmlFor="setup-pin-input">6-digit PIN</Label>
          <SixDigitPinInput
            aria-label="Enter 6-digit PIN"
            autoFocus
            disabled={isSubmitting}
            id="setup-pin-input"
            onChange={handlePinChange}
            value={pin}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-pin-confirm">Confirm PIN</Label>
          <SixDigitPinInput
            aria-label="Confirm 6-digit PIN"
            disabled={isSubmitting}
            id="setup-pin-confirm"
            onChange={handleConfirmChange}
            value={confirmPin}
          />
        </div>

        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button
          disabled={isSubmitting}
          onClick={handleCancel}
          size="sm"
          type="button"
          variant="ghost"
        >
          Cancel
        </Button>
        <Button
          disabled={
            isSubmitting ||
            !SIX_DIGIT_REGEX.test(pin) ||
            !SIX_DIGIT_REGEX.test(confirmPin)
          }
          size="sm"
          type="submit"
        >
          {isSubmitting ? "Saving..." : "Set PIN & continue"}
        </Button>
      </div>
    </form>
  );
}

function UnlockPinDialogContent() {
  const { resolveActivePinDialog, unlockWithPin } = usePrivateMemos();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const attemptUnlock = useCallback(
    async (candidate: string) => {
      if (!SIX_DIGIT_REGEX.test(candidate) || isSubmitting) {
        return;
      }

      setIsSubmitting(true);
      setError(null);
      try {
        await unlockWithPin(candidate);
        toast.success("Private memos unlocked");
        resolveActivePinDialog(true);
      } catch (err) {
        setPin("");
        setError(err instanceof Error ? err.message : "Incorrect 6-digit PIN.");
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, resolveActivePinDialog, unlockWithPin]
  );

  const handlePinChange = useCallback((next: string) => {
    setPin(next);
    setError(null);
  }, []);

  const handleCancel = useCallback(() => {
    resolveActivePinDialog(false);
  }, [resolveActivePinDialog]);

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      attemptUnlock(pin).catch(() => undefined);
    },
    [attemptUnlock, pin]
  );

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <DialogHeader>
        <div className="mb-1 flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Lock className="size-4.5" />
        </div>
        <DialogTitle>Unlock private memos</DialogTitle>
        <DialogDescription>
          Enter your 6-digit PIN to reveal private memo contents in this
          session.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-2 py-1">
        <Label htmlFor="unlock-pin-input">PIN</Label>
        <SixDigitPinInput
          aria-label="Enter 6-digit unlock PIN"
          autoFocus
          disabled={isSubmitting}
          id="unlock-pin-input"
          onChange={handlePinChange}
          onComplete={attemptUnlock}
          value={pin}
        />

        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button
          disabled={isSubmitting}
          onClick={handleCancel}
          size="sm"
          type="button"
          variant="ghost"
        >
          Cancel
        </Button>
        <Button
          disabled={isSubmitting || !SIX_DIGIT_REGEX.test(pin)}
          size="sm"
          type="submit"
        >
          {isSubmitting ? "Verifying..." : "Unlock"}
        </Button>
      </div>
    </form>
  );
}

export function PrivatePinDialogs() {
  const { pinDialogMode, closePinDialog } = usePrivateMemos();
  const [dialogKey, setDialogKey] = useState(0);

  useEffect(() => {
    if (pinDialogMode) {
      setDialogKey((prev) => prev + 1);
    }
  }, [pinDialogMode]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        closePinDialog();
      }
    },
    [closePinDialog]
  );

  return (
    <Dialog onOpenChange={handleOpenChange} open={pinDialogMode !== null}>
      <DialogContent className="sm:max-w-sm">
        {pinDialogMode === "setup" ? (
          <SetupPinDialogContent key={`setup-${dialogKey}`} />
        ) : null}
        {pinDialogMode === "unlock" ? (
          <UnlockPinDialogContent key={`unlock-${dialogKey}`} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
