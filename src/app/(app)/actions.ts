"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser, type Tx } from "@/db";
import { companies, companyAccess, companyModule, groupMembers, invitations, memberRole, user } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { auth } from "@/lib/auth";
import { companyColors, slugify } from "@/lib/company";
import { invitationEmail, isEmailConfigured, sendEmail } from "@/lib/email";
import { newInviteToken } from "@/lib/invite-token";
import type { Role } from "@/lib/permissions";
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

  const token = await asUser(me.userId, async (tx) => {
    const [member] = await tx
      .select({ id: user.id })
      .from(groupMembers)
      .innerJoin(user, eq(user.id, groupMembers.userId))
      .where(eq(user.email, email));
    if (member) return null;
    return replaceInvitation(tx, me.groupId, { email, role, companyIds: role === "owner" ? [] : companyIds });
  });
  if (!token) return { error: "Essa pessoa já faz parte do grupo." };

  revalidatePath("/pessoas");
  return deliverInvitation(me, { email, role }, token);
}

export async function resendInvitation(invitationId: string): Promise<ActionState> {
  const me = await requirePermission("people:manage");
  const renewed = await asUser(me.userId, async (tx) => {
    const [invitation] = await tx
      .select({ email: invitations.email, role: invitations.role, companyIds: invitations.companyIds })
      .from(invitations)
      .where(and(eq(invitations.id, invitationId), isNull(invitations.acceptedAt)));
    if (!invitation) return null;
    return { invitation, token: await replaceInvitation(tx, me.groupId, invitation) };
  });
  if (!renewed) return { error: "Este convite não está mais pendente." };

  revalidatePath("/pessoas");
  return deliverInvitation(me, renewed.invitation, renewed.token);
}

/** Cria o convite e invalida o link anterior da mesma pessoa. Devolve o token do link novo. */
async function replaceInvitation(
  tx: Tx,
  groupId: string,
  invitation: { email: string; role: Role; companyIds: string[] },
) {
  const { token, tokenHash, expiresAt } = newInviteToken();
  await tx.delete(invitations).where(and(eq(invitations.email, invitation.email), isNull(invitations.acceptedAt)));
  await tx.insert(invitations).values({ ...invitation, groupId, tokenHash, expiresAt });
  return token;
}

/** Manda o convite por e-mail. Se não der, o convite continua valendo e o dono envia o link. */
async function deliverInvitation(
  me: { name: string; groupName: string },
  { email, role }: { email: string; role: Role },
  token: string,
): Promise<ActionState> {
  const link = `${process.env.BETTER_AUTH_URL}/convite/${token}`;
  if (!isEmailConfigured()) return { ok: `Convite criado para ${email}. Copie o link abaixo e envie.`, link };
  try {
    await sendEmail(invitationEmail({ to: email, invitedBy: me.name, groupName: me.groupName, role, url: link }));
  } catch (error) {
    console.error("Falha ao enviar o convite por e-mail:", error);
    return { error: "O convite foi criado, mas o e-mail não saiu. Copie o link abaixo e envie.", link };
  }
  return { ok: `Convite enviado para ${email}.`, link };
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
