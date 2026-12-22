import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { EntryFields } from "@/components/entry-fields";
import { formatDay, today } from "@/lib/dates";
import { getEntry } from "@/lib/finance";
import { getCompanyWith } from "@/lib/queries";
import { requirePermission } from "@/lib/session";
import { deleteEntry, updateEntry } from "../actions";

export const metadata: Metadata = { title: "Lançamento" };

export default async function EntryPage({ params }: PageProps<"/empresas/[slug]/financeiro/[id]">) {
  await requirePermission("finance:edit");
  const { slug, id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const company = await getCompanyWith(slug, "finance");
  const entry = await getEntry(company.id, id);
  return (
    <>
      <Link href={`/empresas/${slug}/financeiro`} className="font-medium text-brand">← Voltar aos lançamentos</Link>
      <div className="card flex flex-col gap-5 p-6">
        <h2 className="text-base font-semibold">Editar lançamento</h2>
        <ActionForm action={updateEntry.bind(null, entry.id)} submitLabel="Salvar">
          <EntryFields values={entry} />
        </ActionForm>
        <ConfirmButton action={deleteEntry.bind(null, slug, entry.id)} label="Excluir" confirmLabel="Excluir de vez" />
        <p className="text-[13px] text-muted">
          Última alteração: {entry.updatedByName ?? "pessoa removida"}, {formatDay(today(entry.updatedAt))}
        </p>
      </div>
    </>
  );
}
