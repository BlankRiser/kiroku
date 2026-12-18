import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import type { DatabaseConfig } from "./config";
import { relations } from "./relations";

export function createDb(env: DatabaseConfig) {
  return drizzle(env.DATABASE_URL, { relations });
}

export type Database = ReturnType<typeof createDb>;

/** Apply pending Drizzle SQL migrations from `migrationsFolder`. */
export async function runMigrations(
  db: Database,
  migrationsFolder: string
): Promise<void> {
  await migrate(db, { migrationsFolder });
}
