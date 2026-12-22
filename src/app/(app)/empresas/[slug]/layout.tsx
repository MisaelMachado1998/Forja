import { CompanyAvatar } from "@/components/company-avatar";
import { TabLink } from "@/components/tab-link";
import { can, moduleInfo, visibleModules } from "@/lib/permissions";
import { getCompany } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export default async function CompanyLayout({ children, params }: LayoutProps<"/empresas/[slug]">) {
  const me = await requireMember();
  const company = await getCompany((await params).slug);
  const base = `/empresas/${company.slug}`;
  return (
    <>
      <header className="flex flex-col gap-4 border-b border-line">
        <div className="flex items-center gap-3">
          <CompanyAvatar name={company.name} color={company.color} />
          <div>
            <h1 className="title">{company.name}</h1>
            {company.segment && <p className="text-muted">{company.segment}</p>}
          </div>
        </div>
        <nav aria-label={company.name} className="flex gap-1 overflow-x-auto">
          {visibleModules(me.role, company.modules).map((m) => (
            <TabLink key={m} href={`${base}/${moduleInfo[m].path}`}>{moduleInfo[m].label}</TabLink>
          ))}
          {can(me.role, "companies:manage") && <TabLink href={`${base}/configuracoes`}>Configurações</TabLink>}
        </nav>
      </header>
      {children}
    </>
  );
}
