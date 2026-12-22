import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { findInvitation } from "@/lib/invitations";
import { roleInfo } from "@/lib/permissions";
import { getUser } from "@/lib/session";
import { signOut } from "../../(app)/actions";
import { acceptAsCurrentUser, createAccountAndAccept } from "./actions";

export const metadata: Metadata = { title: "Convite" };

export default async function InvitationPage({ params }: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const invitation = await findInvitation(token);
  if (!invitation) {
    return (
      <AuthShell title="Convite inválido" subtitle="O link venceu, já foi usado ou foi cancelado. Peça um novo.">
        <Link href="/entrar" className="btn w-full">Ir para o login</Link>
      </AuthShell>
    );
  }

  const user = await getUser();
  const title = `Convite para ${invitation.group_name}`;
  const subtitle = `${invitation.email} vai entrar como ${roleInfo[invitation.role].label}. ${roleInfo[invitation.role].description}`;

  if (user && user.email !== invitation.email) {
    return (
      <AuthShell title={title} subtitle={`O convite é para ${invitation.email}, mas você está como ${user.email}.`}>
        <form action={signOut}><button className="btn w-full">Sair desta conta</button></form>
      </AuthShell>
    );
  }
  if (user) {
    return (
      <AuthShell title={title} subtitle={subtitle}>
        <ActionForm action={acceptAsCurrentUser.bind(null, token)} submitLabel="Aceitar convite">{null}</ActionForm>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={title} subtitle={subtitle}>
      <ActionForm action={createAccountAndAccept.bind(null, token)} submitLabel="Criar conta e entrar">
        <label className="flex flex-col gap-1.5">
          <span className="label">Seu nome</span>
          <input name="name" autoComplete="name" required maxLength={80} className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Crie uma senha (mínimo de 10 caracteres)</span>
          <input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} className="field" />
        </label>
      </ActionForm>
      <Link href={`/entrar?convite=${encodeURIComponent(token)}`} className="font-medium text-brand">Já tenho conta</Link>
    </AuthShell>
  );
}
