// Cria um grupo e o convite do primeiro dono. Uso:
//   npm run grupo:criar -- "Grupo do Anty" anty@exemplo.com
import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { groups, invitations } from "../src/db/schema";
import { newInviteToken } from "../src/lib/invite-token";
import { requireEnv } from "./env";

const args = z
  .tuple([z.string().trim().min(1), z.string().trim().toLowerCase().pipe(z.email())])
  .safeParse(process.argv.slice(2));
if (!args.success) {
  console.error('Uso: npm run grupo:criar -- "Nome do grupo" email@do-dono.com');
  process.exit(1);
}
const [name, email] = args.data;
const appUrl = requireEnv("BETTER_AUTH_URL");
const db = drizzle(requireEnv("DATABASE_ADMIN_URL"));
const { token, tokenHash, expiresAt } = newInviteToken();

await db.transaction(async (tx) => {
  const [group] = await tx.insert(groups).values({ name }).returning({ id: groups.id });
  await tx.insert(invitations).values({ groupId: group!.id, email, role: "owner", tokenHash, expiresAt });
});
await db.$client.end();

console.log(`Grupo "${name}" criado. Envie este link para ${email} (vale 7 dias):`);
console.log(`${appUrl}/convite/${token}`);
