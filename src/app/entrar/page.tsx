import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  const { convite } = await searchParams;
  const next = typeof convite === "string" ? `/convite/${encodeURIComponent(convite)}` : "/";
  if (await getUser()) redirect(next);
  return (
    <AuthShell title="Entrar" subtitle="O acesso é só por convite.">
      <LoginForm next={next} />
    </AuthShell>
  );
}
