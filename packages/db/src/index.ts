import { sql } from "drizzle-orm";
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
  // Recover if an earlier init-only baseline marked the initial migration as applied
  // on an older database that was missing newer tables like `user_integration`.
  const { rows } = await db.execute<{
    migrations_table: string | null;
    user_integration_table: string | null;
  }>(sql`
    SELECT
      to_regclass('drizzle.__drizzle_migrations')::text AS migrations_table,
      to_regclass('public.user_integration')::text AS user_integration_table
  `);
  const [status] = rows;
  if (status?.migrations_table && !status.user_integration_table) {
    await db.execute(
      sql`DELETE FROM drizzle.__drizzle_migrations WHERE name = '20261218075045_smooth_madame_web'`
    );
  }

  await migrate(db, { migrationsFolder });
}
