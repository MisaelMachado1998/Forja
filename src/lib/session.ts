import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { asUser } from "@/db";
import { groupMembers, groups } from "@/db/schema";
import { auth } from "./auth";
import { can, type Permission } from "./permissions";

export const getUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
});

/**
 * Pessoa logada, com grupo e papel lidos do banco a cada requisição: tirar o
 * acesso de alguém vale na hora. Chame em toda página e toda action.
 */
export const requireMember = cache(async () => {
  const user = await getUser();
  if (!user) redirect("/entrar");

  const [membership] = await asUser(user.id, (tx) =>
    tx
      .select({ groupId: groups.id, groupName: groups.name, role: groupMembers.role })
      .from(groupMembers)
      .innerJoin(groups, eq(groups.id, groupMembers.groupId))
      .where(eq(groupMembers.userId, user.id)),
  );
  if (!membership) redirect("/sem-acesso");
  return { userId: user.id, name: user.name, email: user.email, ...membership };
});

export async function requirePermission(permission: Permission) {
  const member = await requireMember();
  if (!can(member.role, permission)) notFound();
  return member;
}
