"use server";

import { sql } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser } from "@/db";
import type { ActionState } from "@/lib/action-state";
import { auth } from "@/lib/auth";
import { hashInviteToken } from "@/lib/invite-token";
import { findInvitation } from "@/lib/invitations";
import { getUser } from "@/lib/session";

const INVALID: ActionState = { error: "Este convite não vale mais. Peça um novo link." };

async function accept(userId: string, token: string): Promise<ActionState> {
  const { rows } = await asUser(userId, (tx) =>
    tx.execute<{ accepted: boolean }>(
      sql`select app.accept_invitation(${hashInviteToken(token)}) as accepted`,
    ),
  );
  if (!rows[0]?.accepted) return INVALID;
  redirect("/");
}

export async function acceptAsCurrentUser(token: string): Promise<ActionState> {
  const user = await getUser();
  if (!user) redirect(`/entrar?convite=${encodeURIComponent(token)}`);
  return accept(user.id, token);
}

const newAccount = z.object({
  name: z.string().trim().min(1, "Informe seu nome.").max(80, "Use até 80 letras no nome."),
  password: z
    .string()
    .min(10, "A senha precisa ter pelo menos 10 caracteres.")
    .max(128, "A senha pode ter até 128 caracteres."),
});

export async function createAccountAndAccept(
  token: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = newAccount.safeParse({ name: form.get("name"), password: form.get("password") });
  if (!input.success) return { error: input.error.issues[0]!.message };

  const invitation = await findInvitation(token);
  if (!invitation) return INVALID;

  let userId: string;
  try {
    // O e-mail vem do convite, nunca do formulário.
    const created = await auth.api.signUpEmail({ body: { ...input.data, email: invitation.email } });
    userId = created.user.id;
  } catch (error) {
    if (error instanceof APIError && error.body?.code?.startsWith("USER_ALREADY_EXISTS")) {
      return { error: "Este e-mail já tem uma conta. Use “Já tenho conta” abaixo." };
    }
    throw error;
  }
  return accept(userId, token);
}
