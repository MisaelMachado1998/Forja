import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";

export default function NotFound() {
  return (
    <AuthShell title="Página não encontrada" subtitle="Ela não existe ou você não tem acesso a ela.">
      <Link href="/" className="btn w-full">Voltar ao início</Link>
    </AuthShell>
  );
}
