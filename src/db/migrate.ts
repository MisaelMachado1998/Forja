import { drizzle } from "drizzle-orm/node-postgres";
import { migrate as runMigrations } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const APP_ROLE = "forja_app";

/**
 * Cria (ou atualiza a senha de) o usuário do app e aplica as migrações.
 *
 * O usuário é criado por SQL de propósito: no Neon, os criados pelo painel ou
 * pela API ganham BYPASSRLS e ignorariam o isolamento.
 */
export async function migrate(adminUrl: string, appUrl: string) {
  const { username, password } = new URL(appUrl);
  if (username !== APP_ROLE || !password) {
    throw new Error(`DATABASE_URL precisa usar o usuário ${APP_ROLE}, com senha.`);
  }

  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ rolbypassrls: boolean; rolsuper: boolean }>(
      "select rolbypassrls, rolsuper from pg_roles where rolname = $1",
      [APP_ROLE],
    );
    if (rows[0]?.rolbypassrls || rows[0]?.rolsuper) {
      throw new Error(`O usuário ${APP_ROLE} ignora o isolamento (BYPASSRLS). Apague-o e rode de novo.`);
    }
    const secret = client.escapeLiteral(decodeURIComponent(password));
    await client.query(`${rows[0] ? "alter" : "create"} role ${APP_ROLE} login password ${secret}`);
    await runMigrations(drizzle(client), { migrationsFolder: "./drizzle" });
  } finally {
    await client.end();
  }
}
