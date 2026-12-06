import type { Session } from "@kiroku/auth";
import type { Database } from "@kiroku/db";

export type Context = {
  session: Session | null;
  db: Database;
};
