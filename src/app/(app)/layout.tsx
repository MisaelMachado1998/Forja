import { CompanyAvatar } from "@/components/company-avatar";
import { Logo } from "@/components/logo";
import { NavLink } from "@/components/nav-link";
import { can, roleInfo } from "@/lib/permissions";
import { listCompanies } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { signOut } from "./actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireMember();
  const companies = await listCompanies();

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-5 bg-side px-3.5 py-5 text-white md:sticky md:top-0 md:h-dvh md:w-62 md:overflow-y-auto">
        <div className="px-2"><Logo /></div>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          <NavLink href="/" exact>Início</NavLink>
          {can(me.role, "people:manage") && <NavLink href="/pessoas">Pessoas e permissões</NavLink>}
        </nav>
        <nav aria-label="Empresas" className="flex flex-col gap-1">
          <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-side-muted uppercase">Empresas</p>
          {companies.map((c) => (
            <NavLink key={c.id} href={`/empresas/${c.slug}`}>
              <CompanyAvatar name={c.name} color={c.color} />
              <span className="truncate">{c.name}</span>
            </NavLink>
          ))}
          {can(me.role, "companies:manage") && <NavLink href="/empresas/nova">+ Adicionar empresa</NavLink>}
        </nav>
        <div className="flex items-center gap-3 rounded-lg bg-[#1e2129] p-3 md:mt-auto">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{me.name}</p>
            <p className="truncate text-xs text-side-muted">{roleInfo[me.role].label} · {me.groupName}</p>
          </div>
          <form action={signOut}>
            <button className="min-h-10 rounded-lg px-2 text-[#c7cbd6] hover:bg-side-hover">Sair</button>
          </form>
        </div>
      </aside>
      <main className="flex w-full max-w-5xl min-w-0 flex-col gap-6 px-5 py-7 md:px-8">{children}</main>
    </div>
  );
}
