import "server-only";
import { asc, eq, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { asUser } from "@/db";
import { companies, companyAccess, groupMembers, invitations, user } from "@/db/schema";
import { visibleModules, type Module } from "./permissions";
import { requireMember, requirePermission } from "./session";

/** Empresas que a pessoa pode ver. O filtro por acesso é feito pelo Postgres. */
export const listCompanies = cache(async () => {
  const { userId } = await requireMember();
  return asUser(userId, (tx) =>
    tx.select().from(companies).where(isNull(companies.archivedAt)).orderBy(asc(companies.name)),
  );
});

export const getCompany = cache(async (slug: string) => {
  const company = (await listCompanies()).find((c) => c.slug === slug);
  if (!company) notFound();
  return company;
});

/** Empresa da página de um módulo. Some se o módulo estiver desligado ou fora do papel. */
export async function getCompanyWith(slug: string, module: Module) {
  const { role } = await requireMember();
  const company = await getCompany(slug);
  if (!visibleModules(role, company.modules).includes(module)) notFound();
  return company;
}

export async function listArchivedCompanies() {
  const { userId } = await requirePermission("companies:manage");
  const all = await asUser(userId, (tx) => tx.select().from(companies).orderBy(asc(companies.name)));
  return all.filter((c) => c.archivedAt);
}

export async function listPeople() {
  const { userId } = await requirePermission("people:manage");
  return asUser(userId, async (tx) => {
    const members = await tx
      .select({ userId: user.id, name: user.name, email: user.email, role: groupMembers.role })
      .from(groupMembers)
      .innerJoin(user, eq(user.id, groupMembers.userId))
      .orderBy(asc(user.name));
    const access = await tx
      .select({ userId: companyAccess.userId, companyId: companyAccess.companyId })
      .from(companyAccess);
    const pending = await tx
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .where(isNull(invitations.acceptedAt))
      .orderBy(asc(invitations.email));
    return {
      members: members.map((m) => ({
        ...m,
        companyIds: access.filter((a) => a.userId === m.userId).map((a) => a.companyId),
      })),
      pending,
    };
  });
}
