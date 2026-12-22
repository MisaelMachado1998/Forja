import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { EntryFields } from "@/components/entry-fields";
import { Stat } from "@/components/stat";
import { describeDue, dueColor, formatDay, today } from "@/lib/dates";
import { PAID_LIMIT, financeByCompany, getOpeningBalance, listEntries } from "@/lib/finance";
import { formatMoney, moneyInput } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getCompanyWith } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createEntry, setEntryPaid, setOpeningBalance } from "./actions";

export const metadata: Metadata = { title: "Financeiro" };

export default async function FinancePage({ params, searchParams }: PageProps<"/empresas/[slug]/financeiro">) {
  const me = await requireMember();
  const company = await getCompanyWith((await params).slug, "finance");
  const showPaid = (await searchParams).ver === "pagos";
  const canEdit = can(me.role, "finance:edit");
  const [summaries, entries, openingBalance] = await Promise.all([
    financeByCompany(),
    listEntries(company.id, showPaid),
    getOpeningBalance(company.id),
  ]);
  const s = summaries.get(company.id);
  const result = (s?.monthIn ?? 0) - (s?.monthOut ?? 0);
  const base = `/empresas/${company.slug}/financeiro`;
  const filter = "inline-flex min-h-10 items-center rounded-full border border-field bg-white px-4 font-medium aria-[current=true]:border-ink aria-[current=true]:bg-ink aria-[current=true]:text-white";

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Saldo em conta" value={formatMoney(s?.balance ?? 0)} note="Só o que já foi pago ou recebido" />
        <Stat label="Entradas do mês" value={formatMoney(s?.monthIn ?? 0)} note="Recebidas e previstas" />
        <Stat label="Saídas do mês" value={formatMoney(s?.monthOut ?? 0)} note="Pagas e previstas" />
        <Stat label="Resultado do mês" value={formatMoney(result)} tone={result < 0 ? "bad" : "good"} />
      </div>

      {canEdit && (
        <div className="flex flex-col gap-3">
          <details className="card px-5">
            <summary className="min-h-12 content-center font-semibold text-brand">Novo lançamento</summary>
            <ActionForm action={createEntry.bind(null, company.slug)} submitLabel="Salvar lançamento" clearOnSuccess className="pt-2 pb-5">
              <EntryFields defaultDueDate={today()} />
              <label className="flex items-center gap-2">
                <input type="checkbox" name="paid" className="size-4 accent-brand" />
                Já foi pago ou recebido
              </label>
            </ActionForm>
          </details>
          <details className="card px-5">
            <summary className="min-h-12 content-center font-semibold text-brand">Saldo inicial: {formatMoney(openingBalance)}</summary>
            <ActionForm action={setOpeningBalance.bind(null, company.slug)} submitLabel="Salvar saldo inicial" className="pt-2 pb-5">
              <label className="flex max-w-xs flex-col gap-1.5">
                <span className="label">Quanto havia em conta antes do primeiro lançamento</span>
                <input name="openingBalance" required inputMode="decimal" defaultValue={moneyInput(openingBalance)} className="field" />
              </label>
            </ActionForm>
          </details>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <nav aria-label="Filtrar lançamentos" className="flex gap-2">
          <Link href={base} aria-current={!showPaid} className={filter}>Em aberto</Link>
          <Link href={`${base}?ver=pagos`} aria-current={showPaid} className={filter}>Pagos e recebidos</Link>
        </nav>
        {entries.length === 0 && <p className="card p-6 text-muted">Nenhum lançamento aqui.</p>}
        <ul className="card divide-y divide-line empty:hidden">
          {entries.map((e) => {
            const due = describeDue(e.dueDate);
            const income = e.kind === "income";
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <Link href={`${base}/${e.id}`} className="font-medium break-words hover:underline">{e.description}</Link>
                  <p className="text-[13px] text-muted">
                    {e.category && `${e.category} · `}
                    {e.paidOn ? (
                      `${income ? "Recebido" : "Pago"} em ${formatDay(e.paidOn)}`
                    ) : (
                      <span className={dueColor[due.tone]}>{due.text}</span>
                    )}
                  </p>
                </div>
                <span className={`font-semibold tabular-nums ${income ? "text-emerald-700" : ""}`}>
                  {income ? "+" : "−"} {formatMoney(e.amountCents)}
                </span>
                {canEdit && (
                  <form action={setEntryPaid.bind(null, e.id, !e.paidOn)}>
                    <button className="btn">{e.paidOn ? "Reabrir" : income ? "Marcar recebido" : "Marcar pago"}</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
        {showPaid && entries.length === PAID_LIMIT && <p className="text-muted">Mostrando os {PAID_LIMIT} mais recentes.</p>}
      </section>
    </>
  );
}
