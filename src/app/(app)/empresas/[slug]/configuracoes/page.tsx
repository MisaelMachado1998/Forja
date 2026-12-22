import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { CompanyFields } from "@/components/company-fields";
import { ConfirmButton } from "@/components/confirm-button";
import { getCompany } from "@/lib/queries";
import { requirePermission } from "@/lib/session";
import { setCompanyArchived, updateCompany } from "../../../actions";

export const metadata: Metadata = { title: "Configurações da empresa" };

export default async function CompanySettingsPage({ params }: PageProps<"/empresas/[slug]/configuracoes">) {
  await requirePermission("companies:manage");
  const company = await getCompany((await params).slug);
  return (
    <>
      <div>
        <h1 className="title">Configurações</h1>
        <p className="mt-1 text-muted">{company.name}</p>
      </div>
      <ActionForm action={updateCompany.bind(null, company.id)} submitLabel="Salvar" className="card p-6">
        <CompanyFields values={company} />
      </ActionForm>
      <section className="card flex flex-col gap-3 p-6">
        <h2 className="text-base font-semibold">Arquivar empresa</h2>
        <p className="text-muted">Ela some para todos, mas nada é apagado. Você pode restaurar pela tela inicial.</p>
        <ConfirmButton
          action={setCompanyArchived.bind(null, company.id, true)}
          label="Arquivar"
          confirmLabel={`Arquivar ${company.name}`}
        />
      </section>
    </>
  );
}
