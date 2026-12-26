import { sql } from "drizzle-orm";

export const nowUtcSql = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
