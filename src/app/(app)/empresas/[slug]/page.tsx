import type { Metadata } from "next";
import Link from "next/link";
import { can, moduleInfo, visibleModules } from "@/lib/permissions";
import { getCompany } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export async function generateMetadata({ params }: PageProps<"/empresas/[slug]">): Promise<Metadata> {
  return { title: (await getCompany((await params).slug)).name };
}

export default async function CompanyPage({ params }: PageProps<"/empresas/[slug]">) {
  const me = await requireMember();
  const company = await getCompany((await params).slug);
  const modules = visibleModules(me.role, company.modules);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="title">{company.name}</h1>
          <p className="mt-1 text-muted">{company.segment}</p>
        </div>
        {can(me.role, "companies:manage") && (
          <Link href={`/empresas/${company.slug}/configuracoes`} className="btn">Configurações</Link>
        )}
      </div>
      {modules.length === 0 && (
        <p className="card p-6 text-muted">Nenhum módulo desta empresa está disponível para você.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {modules.map((m) => (
          <section key={m} className="card flex flex-col gap-2 p-5">
            <h2 className="text-base font-semibold">{moduleInfo[m].label}</h2>
            <p className="text-muted">{moduleInfo[m].description}</p>
            <p className="text-[13px] text-muted">Em construção.</p>
          </section>
        ))}
      </div>
    </>
  );
}
