import { sql } from "drizzle-orm";
import type { MigrationConfig } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import type { DatabaseConfig } from "./config";
import { relations } from "./relations";

export function createDb(env: DatabaseConfig) {
  return drizzle(env.DATABASE_URL, { relations });
}

export type Database = ReturnType<typeof createDb>;

async function hasRecordedMigrations(db: Database): Promise<boolean> {
  const { rows } = await db.execute<{
    migrations_table: string | null;
    account_table: string | null;
  }>(sql`
    SELECT
      to_regclass('drizzle.__drizzle_migrations')::text AS migrations_table,
      to_regclass('public.account')::text AS account_table
  `);
  const [status] = rows;
  if (!status?.account_table) {
    return true;
  }
  if (!status.migrations_table) {
    return false;
  }
  const countResult = await db.execute<{ count: string }>(
    sql`SELECT count(*)::text AS count FROM drizzle.__drizzle_migrations`
  );
  return Number(countResult.rows[0]?.count ?? 0) > 0;
}

/** Apply pending Drizzle SQL migrations from `migrationsFolder`. */
export async function runMigrations(
  db: Database,
  migrationsFolder: string
): Promise<void> {
  const initialized = await hasRecordedMigrations(db);
  if (!initialized) {
    const initConfig: MigrationConfig & { init: boolean } = {
      migrationsFolder,
      init: true,
    };
    await migrate(db, initConfig);
  }
  await migrate(db, { migrationsFolder });
}
