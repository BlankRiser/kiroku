import type { Session } from "@kiroku/auth";
import type { Database } from "@kiroku/db";

export interface Context {
  db: Database;
  privateSecret?: string;
  privateUnlockToken?: string | null;
  session: Session | null;
}
