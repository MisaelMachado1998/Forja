import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getUser } from "@/lib/session";
import { signOut } from "../(app)/actions";

export const metadata: Metadata = { title: "Sem acesso" };

export default async function NoAccessPage() {
  const user = await getUser();
  if (!user) redirect("/entrar");
  return (
    <AuthShell
      title="Você não faz parte de nenhum grupo"
      subtitle={`A conta ${user.email} não tem acesso a empresas. Peça um convite a quem administra o grupo.`}
    >
      <form action={signOut}><button className="btn w-full">Sair</button></form>
    </AuthShell>
  );
}
