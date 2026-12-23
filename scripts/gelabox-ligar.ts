// Faz o financeiro de uma empresa vir da Gelabox. Uso:
//   npm run gelabox:ligar -- gelabox
// O argumento é o final do endereço da empresa: /empresas/gelabox
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { companies, financeEntries, gelaboxFeeds, groups } from "../src/db/schema";
import { requireEnv } from "./env";

const slug = process.argv[2];
if (!slug) {
  console.error("Uso: npm run gelabox:ligar -- endereco-da-empresa");
  process.exit(1);
}
const db = drizzle(requireEnv("DATABASE_ADMIN_URL"));
const found = await db
  .select({ id: companies.id, name: companies.name, group: groups.name })
  .from(companies)
  .innerJoin(groups, eq(groups.id, companies.groupId))
  .where(eq(companies.slug, slug));
const [company] = found;

if (!company || found.length > 1) {
  // Ligar o grupo errado mostraria o financeiro da Gelabox a outras pessoas.
  console.error(company ? `Há ${found.length} empresas em "${slug}", em grupos diferentes.` : `Nenhuma empresa em "${slug}".`);
  process.exitCode = 1;
} else {
  await db.insert(gelaboxFeeds).values({ companyId: company.id }).onConflictDoNothing();
  console.log(`O financeiro de "${company.name}" (${company.group}) agora vem da Gelabox.`);
  const entries = await db.$count(financeEntries, eq(financeEntries.companyId, company.id));
  if (entries) console.log(`Os ${entries} lançamentos digitados nela continuam no banco, mas não aparecem mais.`);
}
await db.$client.end();
