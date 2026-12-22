"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser } from "@/db";
import { companies, companyAccess, companyModule, groupMembers, invitations, memberRole, user } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { auth } from "@/lib/auth";
import { companyColors, slugify } from "@/lib/company";
import { newInviteToken } from "@/lib/invite-token";
import { requirePermission } from "@/lib/session";

const companyInput = z.object({
  name: z.string().trim().min(1, "Informe o nome da empresa.").max(80, "Use até 80 letras no nome."),
  segment: z.string().trim().max(80, "Use até 80 letras no segmento."),
  color: z.enum(companyColors.map((c) => c.value)),
  modules: z.array(z.enum(companyModule.enumValues)),
});

const readCompany = (form: FormData) =>
  companyInput.safeParse({
    name: form.get("name"),
    segment: form.get("segment"),
    color: form.get("color"),
    modules: form.getAll("modules"),
  });

const firstError = (error: z.ZodError): ActionState => ({ error: error.issues[0]!.message });

export async function createCompany(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("companies:manage");
  const input = readCompany(form);
  if (!input.success) return firstError(input.error);

  const base = slugify(input.data.name);
  const slug = await asUser(me.userId, async (tx) => {
    for (let n = 1; n <= 50; n++) {
      const candidate = n === 1 ? base : `${base}-${n}`;
      const [created] = await tx
        .insert(companies)
        .values({ ...input.data, groupId: me.groupId, slug: candidate })
        .onConflictDoNothing({ target: [companies.groupId, companies.slug] })
        .returning({ slug: companies.slug });
      if (created) return created.slug;
    }
    return null;
  });
  if (!slug) return { error: "Já existem muitas empresas com esse nome. Use outro." };

  revalidatePath("/", "layout");
  redirect(`/empresas/${slug}`);
}

export async function updateCompany(companyId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("companies:manage");
  const input = readCompany(form);
  if (!input.success) return firstError(input.error);

  const updated = await asUser(me.userId, (tx) =>
    tx.update(companies).set(input.data).where(eq(companies.id, companyId)).returning({ id: companies.id }),
  );
  if (!updated.length) return { error: "Empresa não encontrada." };
  revalidatePath("/", "layout");
  return { ok: "Alterações salvas." };
}

export async function setCompanyArchived(companyId: string, archived: boolean) {
  const me = await requirePermission("companies:manage");
  await asUser(me.userId, (tx) =>
    tx
      .update(companies)
      .set({ archivedAt: archived ? new Date() : null })
      .where(eq(companies.id, companyId)),
  );
  revalidatePath("/", "layout");
  redirect("/");
}

const accessInput = z.object({
  role: z.enum(memberRole.enumValues, "Escolha um papel."),
  companyIds: z.array(z.uuid()),
});

const readAccess = (form: FormData) => ({ role: form.get("role"), companyIds: form.getAll("companyIds") });

export async function invitePerson(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("people:manage");
  const input = accessInput
    .extend({ email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")) })
    .safeParse({ ...readAccess(form), email: form.get("email") });
  if (!input.success) return firstError(input.error);
  const { email, role, companyIds } = input.data;

  const { token, tokenHash, expiresAt } = newInviteToken();
  const created = await asUser(me.userId, async (tx) => {
    const [member] = await tx
      .select({ id: user.id })
      .from(groupMembers)
      .innerJoin(user, eq(user.id, groupMembers.userId))
      .where(eq(user.email, email));
    if (member) return false;

    // Convidar de novo troca o link anterior.
    await tx.delete(invitations).where(and(eq(invitations.email, email), isNull(invitations.acceptedAt)));
    await tx.insert(invitations).values({
      groupId: me.groupId,
      email,
      role,
      companyIds: role === "owner" ? [] : companyIds,
      tokenHash,
      expiresAt,
    });
    return true;
  });
  if (!created) return { error: "Essa pessoa já faz parte do grupo." };

  revalidatePath("/pessoas");
  return { ok: `Convite criado para ${email}.`, link: `${process.env.BETTER_AUTH_URL}/convite/${token}` };
}

export async function cancelInvitation(invitationId: string) {
  const me = await requirePermission("people:manage");
  await asUser(me.userId, (tx) =>
    tx.delete(invitations).where(and(eq(invitations.id, invitationId), isNull(invitations.acceptedAt))),
  );
  revalidatePath("/pessoas");
}

const LAST_OWNER: ActionState = { error: "O grupo precisa ter pelo menos um dono." };

function isLastOwnerError(error: unknown) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  return (cause as { constraint?: string } | null)?.constraint === "last_owner";
}

export async function updateMember(memberId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("people:manage");
  const input = accessInput.safeParse(readAccess(form));
  if (!input.success) return firstError(input.error);
  const { role, companyIds } = input.data;

  try {
    const found = await asUser(me.userId, async (tx) => {
      // Os acessos vêm antes: quem deixa de ser dono perde a permissão de gravar.
      await tx.delete(companyAccess).where(eq(companyAccess.userId, memberId));
      if (role !== "owner" && companyIds.length) {
        await tx
          .insert(companyAccess)
          .values(companyIds.map((companyId) => ({ companyId, groupId: me.groupId, userId: memberId })));
      }
      const updated = await tx
        .update(groupMembers)
        .set({ role })
        .where(eq(groupMembers.userId, memberId))
        .returning({ userId: groupMembers.userId });
      return updated.length > 0;
    });
    if (!found) return { error: "Pessoa não encontrada." };
  } catch (error) {
    if (isLastOwnerError(error)) return LAST_OWNER;
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: "Permissões salvas." };
}

export async function removeMember(memberId: string): Promise<ActionState> {
  const me = await requirePermission("people:manage");
  try {
    await asUser(me.userId, (tx) => tx.delete(groupMembers).where(eq(groupMembers.userId, memberId)));
  } catch (error) {
    if (isLastOwnerError(error)) return LAST_OWNER;
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: "Pessoa removida." };
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/entrar");
}
