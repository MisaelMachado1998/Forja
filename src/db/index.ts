import "server-only";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta a variável DATABASE_URL.");
  return drizzle(new Pool({ connectionString, max: 5 }), { schema });
}

// Reaproveita o pool entre recargas do modo dev.
const globalForDb = globalThis as unknown as { forjaDb?: ReturnType<typeof connect> };

/** Sem usuário definido: só enxerga as tabelas de login. Para o resto, use `asUser`. */
export const db = (globalForDb.forjaDb ??= connect());

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Roda consultas em nome de uma pessoa. O Postgres filtra as linhas por ela.
 * O valor vale só nesta transação, então é seguro com conexões compartilhadas.
 */
export function asUser<T>(userId: string, run: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return run(tx);
  });
}
