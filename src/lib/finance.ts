import "server-only";
import { and, asc, desc, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { asUser } from "@/db";
import { companies, financeEntries, financeSettings, user } from "@/db/schema";
import { addDays, monthOf, today } from "./dates";
import { requirePermission } from "./session";

export type FinanceSummary = {
  balance: number;
  monthIn: number;
  monthOut: number;
  toPay: number;
  toPayCount: number;
  latePayCount: number;
  toReceive: number;
};

/**
 * Números do financeiro por empresa. O Postgres só devolve as empresas liberadas.
 * - balance: saldo inicial + recebido - pago
 * - monthIn/monthOut: tudo que vence no mês, pago ou não
 * - toPay/toReceive: em aberto, vencido ou vencendo em 7 dias
 */
export async function financeByCompany(): Promise<Map<string, FinanceSummary>> {
  const { userId } = await requirePermission("finance:view");
  const now = today();
  const soon = addDays(now, 7);
  const month = monthOf(now);
  const e = financeEntries;
  const total = (condition: ReturnType<typeof sql>) =>
    sql`coalesce(sum(${e.amountCents}) filter (where ${condition}), 0)`.mapWith(Number);
  const count = (condition: ReturnType<typeof sql>) => sql`count(*) filter (where ${condition})`.mapWith(Number);
  const inMonth = sql`${e.dueDate} >= ${month.start} and ${e.dueDate} < ${month.end}`;
  const openSoon = sql`${e.paidOn} is null and ${e.dueDate} <= ${soon}`;

  return asUser(userId, async (tx) => {
    const totals = await tx
      .select({
        companyId: e.companyId,
        received: total(sql`${e.kind} = 'income' and ${e.paidOn} is not null`),
        paid: total(sql`${e.kind} = 'expense' and ${e.paidOn} is not null`),
        monthIn: total(sql`${e.kind} = 'income' and ${inMonth}`),
        monthOut: total(sql`${e.kind} = 'expense' and ${inMonth}`),
        toPay: total(sql`${e.kind} = 'expense' and ${openSoon}`),
        toPayCount: count(sql`${e.kind} = 'expense' and ${openSoon}`),
        latePayCount: count(sql`${e.kind} = 'expense' and ${e.paidOn} is null and ${e.dueDate} < ${now}`),
        toReceive: total(sql`${e.kind} = 'income' and ${openSoon}`),
      })
      .from(e)
      .groupBy(e.companyId);
    const settings = await tx.select().from(financeSettings);

    const result = new Map<string, FinanceSummary>();
    const empty = { balance: 0, monthIn: 0, monthOut: 0, toPay: 0, toPayCount: 0, latePayCount: 0, toReceive: 0 };
    for (const { companyId, received, paid, ...rest } of totals) {
      result.set(companyId, { ...rest, balance: received - paid });
    }
    for (const s of settings) {
      const current = result.get(s.companyId) ?? empty;
      result.set(s.companyId, { ...current, balance: current.balance + s.openingBalanceCents });
    }
    return result;
  });
}

/** Contas a pagar vencidas ou vencendo em 7 dias, de todas as empresas liberadas. */
export async function billsDueSoon(limit: number) {
  const { userId } = await requirePermission("finance:view");
  return asUser(userId, (tx) =>
    tx
      .select({
        id: financeEntries.id,
        description: financeEntries.description,
        amountCents: financeEntries.amountCents,
        dueDate: financeEntries.dueDate,
        company: { name: companies.name, slug: companies.slug, color: companies.color },
      })
      .from(financeEntries)
      .innerJoin(companies, eq(companies.id, financeEntries.companyId))
      .where(
        and(
          eq(financeEntries.kind, "expense"),
          isNull(financeEntries.paidOn),
          lte(financeEntries.dueDate, addDays(today(), 7)),
        ),
      )
      .orderBy(asc(financeEntries.dueDate), asc(financeEntries.description))
      .limit(limit),
  );
}

export const PAID_LIMIT = 100;

export async function listEntries(companyId: string, paid: boolean) {
  const { userId } = await requirePermission("finance:view");
  return asUser(userId, (tx) => {
    const query = tx.select().from(financeEntries);
    return paid
      ? query
          .where(and(eq(financeEntries.companyId, companyId), isNotNull(financeEntries.paidOn)))
          .orderBy(desc(financeEntries.paidOn), desc(financeEntries.createdAt))
          .limit(PAID_LIMIT)
      : query
          .where(and(eq(financeEntries.companyId, companyId), isNull(financeEntries.paidOn)))
          .orderBy(asc(financeEntries.dueDate), asc(financeEntries.createdAt));
  });
}

export async function getEntry(companyId: string, entryId: string) {
  const { userId } = await requirePermission("finance:view");
  const [entry] = await asUser(userId, (tx) =>
    tx
      .select({ entry: financeEntries, updatedByName: user.name })
      .from(financeEntries)
      .leftJoin(user, eq(user.id, financeEntries.updatedBy))
      .where(and(eq(financeEntries.id, entryId), eq(financeEntries.companyId, companyId))),
  );
  if (!entry) notFound();
  return { ...entry.entry, updatedByName: entry.updatedByName };
}

export async function getOpeningBalance(companyId: string) {
  const { userId } = await requirePermission("finance:view");
  const [row] = await asUser(userId, (tx) =>
    tx.select().from(financeSettings).where(eq(financeSettings.companyId, companyId)),
  );
  return row?.openingBalanceCents ?? 0;
}
