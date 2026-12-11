import {
  countPrivateMemos,
  createUnlockToken,
  getUserPrivacyState,
  isUserPrivateUnlocked,
  setUserPrivatePin,
  verifyPinHash,
} from "@kiroku/db/privacy";
import {
  pinCodeSchema,
  privacyStatusSchema,
} from "@kiroku/shared/schemas/memo";
import { ORPCError } from "@orpc/server";
import z from "zod";

import { protectedProcedure } from "../index";

export const privacyRouter = {
  status: protectedProcedure
    .output(privacyStatusSchema)
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      const [state, privateMemoCount, isUnlocked] = await Promise.all([
        getUserPrivacyState(context.db, userId),
        countPrivateMemos(context.db, userId),
        isUserPrivateUnlocked(
          context.db,
          userId,
          context.privateUnlockToken,
          context.privateSecret
        ),
      ]);

      return {
        hasPin: state.hasPin,
        isUnlocked,
        privateMemoCount,
      };
    }),

  setupPin: protectedProcedure
    .input(z.object({ pin: pinCodeSchema }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const existing = await getUserPrivacyState(context.db, userId);
      if (existing.hasPin) {
        throw new ORPCError("CONFLICT", {
          message:
            "A private memo PIN is already configured. Reset it in Settings.",
        });
      }

      await setUserPrivatePin(context.db, userId, input.pin);
      return { hasPin: true };
    }),

  unlock: protectedProcedure
    .input(z.object({ pin: pinCodeSchema }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const state = await getUserPrivacyState(context.db, userId);

      if (
        !(state.hasPin && state.privatePinHash) ||
        state.pinVersion === null
      ) {
        throw new ORPCError("PRECONDITION_FAILED", {
          message: "No private memo PIN has been set yet.",
        });
      }

      if (!context.privateSecret) {
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Privacy signing key is unavailable.",
        });
      }

      const valid = verifyPinHash(input.pin, state.privatePinHash);
      if (!valid) {
        throw new ORPCError("UNAUTHORIZED", {
          message: "Incorrect 6-digit PIN.",
        });
      }

      return createUnlockToken({
        userId,
        pinVersion: state.pinVersion,
        secret: context.privateSecret,
      });
    }),

  resetPin: protectedProcedure
    .input(z.object({ newPin: pinCodeSchema }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      await setUserPrivatePin(context.db, userId, input.newPin);
      return { hasPin: true };
    }),
};
