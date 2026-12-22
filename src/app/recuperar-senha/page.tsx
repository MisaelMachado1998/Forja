import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AuthShell } from "@/components/auth-shell";
import { isEmailConfigured } from "@/lib/email";
import { RequestResetForm } from "./request-reset-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default async function RequestResetPage() {
  await connection(); // Lê o .env a cada acesso, não na compilação.
  const enabled = isEmailConfigured();
  return (
    <AuthShell
      title="Recuperar senha"
      subtitle={
        enabled
          ? "Informe o e-mail da sua conta para receber um link e criar uma nova senha."
          : "O envio de e-mails ainda não foi configurado. Fale com quem administra o Forja."
      }
    >
      {enabled && <RequestResetForm />}
      <Link href="/entrar" className="font-medium text-brand">Voltar para o login</Link>
    </AuthShell>
  );
}
