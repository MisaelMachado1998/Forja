import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  const { convite, senha } = await searchParams;
  const next = typeof convite === "string" ? `/convite/${encodeURIComponent(convite)}` : "/";
  if (await getUser()) redirect(next);
  return (
    <AuthShell title="Entrar" subtitle={senha === "nova" ? "Senha alterada. Entre com a nova." : "O acesso é só por convite."}>
      <LoginForm next={next} />
      <Link href="/recuperar-senha" className="font-medium text-brand">Esqueci minha senha</Link>
    </AuthShell>
  );
}
