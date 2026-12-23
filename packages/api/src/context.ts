import type { Session } from "@kiroku/auth";
import type { Database } from "@kiroku/db";

export interface Context {
  db: Database;
  deleteMediaFile?: (params: {
    filename: string;
    userId: string;
  }) => Promise<void>;
  privateSecret?: string;
  privateUnlockToken?: string | null;
  session: Session | null;
}
