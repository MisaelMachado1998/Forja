import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { CompanyFields } from "@/components/company-fields";
import { requirePermission } from "@/lib/session";
import { createCompany } from "../../actions";

export const metadata: Metadata = { title: "Nova empresa" };

export default async function NewCompanyPage() {
  await requirePermission("companies:manage");
  return (
    <>
      <h1 className="title">Nova empresa</h1>
      <ActionForm action={createCompany} submitLabel="Cadastrar empresa" className="card p-6">
        <CompanyFields />
      </ActionForm>
    </>
  );
}
