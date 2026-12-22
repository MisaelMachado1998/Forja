import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { isPasswordResetTokenValid } from "@/lib/auth";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Criar nova senha" };

export default async function ResetPasswordPage({ params }: PageProps<"/redefinir-senha/[token]">) {
  const { token } = await params;
  if (!(await isPasswordResetTokenValid(token))) {
    return (
      <AuthShell title="Link inválido" subtitle="O link venceu ou já foi usado. Peça um novo.">
        <Link href="/recuperar-senha" className="btn w-full">Pedir novo link</Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Criar nova senha" subtitle="Ao salvar, sua conta sai de todos os aparelhos.">
      <ResetForm token={token} />
    </AuthShell>
  );
}
