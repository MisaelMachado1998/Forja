import Link from "next/link";
import { CompanyAvatar } from "@/components/company-avatar";
import { DueLabel } from "@/components/due-label";
import { FeedStatus } from "@/components/feed-status";
import { Stat } from "@/components/stat";
import { billsDueSoon, financeByCompany, gelaboxByCompany } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { can, visibleModules } from "@/lib/permissions";
import { listArchivedCompanies, listCompanies } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { statusLabel } from "@/lib/task-status";
import { openTasks, tasksByCompany } from "@/lib/tasks";
import { setCompanyArchived } from "./actions";

const LIST_SIZE = 8;

export default async function HomePage() {
  const me = await requireMember();
  const canManage = can(me.role, "companies:manage");
  const companies = await listCompanies();
  const uses = (module: "finance" | "tasks") =>
    companies.some((c) => visibleModules(me.role, c.modules).includes(module));
  const showFinance = uses("finance");
  const showTasks = uses("tasks");

  const [finance, feeds, bills, taskCounts, cards, archived] = await Promise.all([
    showFinance ? financeByCompany() : null,
    showFinance ? gelaboxByCompany() : null,
    showFinance ? billsDueSoon(LIST_SIZE) : [],
    showTasks ? tasksByCompany() : null,
    showTasks ? openTasks(LIST_SIZE) : [],
    canManage ? listArchivedCompanies() : [],
  ]);

  const sum = <T,>(rows: Map<string, T> | null, pick: (row: T) => number) =>
    [...(rows?.values() ?? [])].reduce((total, row) => total + pick(row), 0);
  const waiting = companies.filter((c) => feeds?.has(c.id) && !finance?.has(c.id)).map((c) => c.name);
  const billCount = sum(finance, (f) => f.toPayCount);
  const lateBills = sum(finance, (f) => f.latePayCount);
  const openCount = sum(taskCounts, (t) => t.open);
  const lateCount = sum(taskCounts, (t) => t.late);

  return (
    <>
      <div>
        <h1 className="title">Olá, {me.name.split(" ")[0]}</h1>
        <p className="mt-1 text-muted">{canManage ? `Resumo de ${me.groupName}` : "Empresas liberadas para você"}</p>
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

      {can(me.role, "finance:consolidated") && (showFinance || showTasks) && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {showFinance && (
            <>
              <Stat
                label="Saldo de todas as empresas"
                value={formatMoney(sum(finance, (f) => f.balance))}
                note={waiting.length ? `Ainda sem os dados de ${waiting.join(", ")}` : undefined}
              />
              <Stat
                label="A pagar em 7 dias"
                value={formatMoney(sum(finance, (f) => f.toPay))}
                note={`${billCount} ${billCount === 1 ? "conta" : "contas"}, ${lateBills} em atraso`}
                tone={lateBills ? "bad" : undefined}
              />
              <Stat label="A receber em 7 dias" value={formatMoney(sum(finance, (f) => f.toReceive))} note="Inclui o que já venceu" />
            </>
          )}
          {showTasks && (
            <Stat
              label="Tarefas atrasadas"
              value={String(lateCount)}
              note={`${openCount} ${openCount === 1 ? "card aberto" : "cards abertos"}`}
              tone={lateCount ? "warn" : undefined}
            />
          )}
        </div>
      )}

      {companies.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Empresas</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((c) => {
              const modules = visibleModules(me.role, c.modules);
              const f = finance?.get(c.id);
              const feed = feeds?.get(c.id);
              const t = taskCounts?.get(c.id);
              const result = (f?.monthIn ?? 0) - (f?.monthOut ?? 0);
              return (
                <li key={c.id}>
                  <Link href={`/empresas/${c.slug}`} className="card flex h-full flex-col gap-4 p-5 hover:border-indigo-300">
                    <span className="flex items-center gap-3">
                      <CompanyAvatar name={c.name} color={c.color} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">{c.name}</span>
                        <span className="block truncate text-[13px] text-muted">{c.segment}</span>
                      </span>
                    </span>
                    <span className="flex flex-col gap-2 border-t border-line pt-3">
                      {modules.includes("finance") && (
                        <>
                          {(f || !feed) && (
                            <>
                              <Row label="Saldo em conta" value={formatMoney(f?.balance ?? 0)} />
                              <Row
                                label="Resultado do mês"
                                value={formatMoney(result)}
                                color={result < 0 ? "text-red-700" : "text-emerald-700"}
                              />
                            </>
                          )}
                          {feed && <FeedStatus feed={feed} />}
                        </>
                      )}
                      {modules.includes("tasks") && (
                        <>
                          <Row label="Cards abertos" value={String(t?.open ?? 0)} />
                          <Row label="Atrasados" value={String(t?.late ?? 0)} color={t?.late ? "text-amber-700" : ""} />
                        </>
                      )}
                      {modules.length === 0 && <span className="text-muted">Nenhum módulo ligado</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-4 lg:grid-flow-col lg:auto-cols-fr">
        {showFinance && (
          <section className="card px-5 py-4">
            <h2 className="text-base font-semibold">Contas a pagar em 7 dias</h2>
            {bills.length === 0 && <p className="py-3 text-muted">Nenhuma conta vencida ou vencendo.</p>}
            <ul className="mt-1 divide-y divide-line">
              {bills.map((b, i) => (
                <li key={b.id ?? i}>
                  <Link href={`/empresas/${b.company.slug}/financeiro${b.id ? `/${b.id}` : ""}`} className="flex items-center gap-3 py-2.5 hover:underline">
                    <Dot color={b.company.color} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{b.description}</span>
                      <span className="block truncate text-xs text-muted">{b.company.name}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold tabular-nums">{formatMoney(b.amountCents)}</span>
                      <span className="block text-xs"><DueLabel day={b.dueDate} /></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {billCount > bills.length && <More total={billCount} shown={bills.length} />}
          </section>
        )}
        {showTasks && (
          <section className="card px-5 py-4">
            <h2 className="text-base font-semibold">Cards abertos</h2>
            {cards.length === 0 && <p className="py-3 text-muted">Nenhum card aberto.</p>}
            <ul className="mt-1 divide-y divide-line">
              {cards.map((t) => (
                <li key={t.id}>
                  <Link href={`/empresas/${t.company.slug}/tarefas/${t.id}`} className="flex items-center gap-3 py-2.5 hover:underline">
                    <Dot color={t.company.color} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {t.company.name} · {statusLabel(t.status)} · {t.assignee ?? "Sem responsável"}
                      </span>
                    </span>
                    <span className="text-xs"><DueLabel day={t.dueDate} /></span>
                  </Link>
                </li>
              ))}
            </ul>
            {openCount > cards.length && <More total={openCount} shown={cards.length} />}
          </section>
        )}
      </div>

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

function Row({ label, value, color = "" }: { label: string; value: string; color?: string }) {
  return (
    <span className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className={`font-semibold tabular-nums ${color}`}>{value}</span>
    </span>
  );
}

const Dot = ({ color }: { color: string }) => (
  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
);

const More = ({ total, shown }: { total: number; shown: number }) => (
  <p className="border-t border-line pt-3 text-[13px] text-muted">
    Mostrando {shown} de {total}. Abra a empresa para ver o resto.
  </p>
);
