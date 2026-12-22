import { redirect } from "next/navigation";
import { moduleInfo, visibleModules } from "@/lib/permissions";
import { getCompany } from "@/lib/queries";
import { requireMember } from "@/lib/session";

/** Abre direto no primeiro módulo que a pessoa pode usar. */
export default async function CompanyPage({ params }: PageProps<"/empresas/[slug]">) {
  const me = await requireMember();
  const company = await getCompany((await params).slug);
  const [first] = visibleModules(me.role, company.modules);
  if (first) redirect(`/empresas/${company.slug}/${moduleInfo[first].path}`);
  return <p className="card p-6 text-muted">Nenhum módulo desta empresa está disponível para você.</p>;
}
