"use client";

import { AuthShell } from "@/components/auth-shell";

export default function ErrorPage() {
  return (
    <AuthShell title="Algo deu errado" subtitle="Não conseguimos carregar esta página. Tente de novo em instantes.">
      <button className="btn w-full" onClick={() => location.reload()}>Tentar de novo</button>
    </AuthShell>
  );
}
