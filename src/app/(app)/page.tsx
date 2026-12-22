import Link from "next/link";
import { CompanyAvatar } from "@/components/company-avatar";
import { can, moduleInfo, visibleModules } from "@/lib/permissions";
import { listArchivedCompanies, listCompanies } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { setCompanyArchived } from "./actions";

export default async function HomePage() {
  const me = await requireMember();
  const canManage = can(me.role, "companies:manage");
  const companies = await listCompanies();
  const archived = canManage ? await listArchivedCompanies() : [];

  return (
    <>
      <div>
        <h1 className="title">Olá, {me.name.split(" ")[0]}</h1>
        <p className="mt-1 text-muted">{canManage ? `Empresas de ${me.groupName}` : "Empresas liberadas para você"}</p>
      </div>

      {companies.length === 0 && (
        <div className="card flex flex-col items-start gap-4 p-6">
          <p className="text-muted">
            {canManage
              ? "Cadastre a primeira empresa para começar."
              : "Nenhuma empresa foi liberada para você ainda. Fale com quem te convidou."}
          </p>
          {canManage && <Link href="/empresas/nova" className="btn btn-primary">Adicionar empresa</Link>}
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {companies.map((c) => (
          <li key={c.id}>
            <Link href={`/empresas/${c.slug}`} className="card flex h-full flex-col gap-4 p-5 hover:border-indigo-300">
              <span className="flex items-center gap-3">
                <CompanyAvatar name={c.name} color={c.color} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{c.name}</span>
                  <span className="block truncate text-[13px] text-muted">{c.segment}</span>
                </span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                {visibleModules(me.role, c.modules).map((m) => (
                  <span key={m} className="pill">{moduleInfo[m].label}</span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {archived.length > 0 && (
        <details>
          <summary className="text-muted">Empresas arquivadas ({archived.length})</summary>
          <ul className="card mt-3 divide-y divide-line px-5">
            {archived.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                {c.name}
                <form action={setCompanyArchived.bind(null, c.id, false)}>
                  <button className="btn">Restaurar</button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
