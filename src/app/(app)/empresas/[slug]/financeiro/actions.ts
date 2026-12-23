"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser } from "@/db";
import { entryKind, financeEntries, financeSettings } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { today } from "@/lib/dates";
import { gelaboxByCompany } from "@/lib/finance";
import { parseMoney } from "@/lib/money";
import { getCompanyWith } from "@/lib/queries";
import { requirePermission } from "@/lib/session";

const money = z.string().transform((text, ctx) => {
  const cents = parseMoney(text);
  if (cents === null) ctx.addIssue({ code: "custom", message: "Informe um valor como 1.234,56." });
  return cents ?? 0;
});

const entryInput = z.object({
  kind: z.enum(entryKind.enumValues, "Escolha entrada ou saída."),
  description: z.string().trim().min(1, "Informe a descrição.").max(120, "Use até 120 letras na descrição."),
  category: z.string().trim().max(60, "Use até 60 letras na categoria."),
  amountCents: money.refine((v) => v > 0, "O valor precisa ser maior que zero."),
  dueDate: z.iso.date("Informe o vencimento."),
});

const readEntry = (form: FormData) =>
  entryInput.safeParse({
    kind: form.get("kind"),
    description: form.get("description"),
    category: form.get("category"),
    amountCents: form.get("amount"),
    dueDate: form.get("dueDate"),
  });

const FED: ActionState = { error: "O financeiro desta empresa vem da Gelabox. Lance por lá." };

const refresh = () => revalidatePath("/", "layout");

export async function createEntry(slug: string, _: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("finance:edit");
  const company = await getCompanyWith(slug, "finance");
  if ((await gelaboxByCompany()).has(company.id)) return FED;
  const input = readEntry(form);
  if (!input.success) return { error: input.error.issues[0]!.message };

  await asUser(me.userId, (tx) =>
    tx.insert(financeEntries).values({
      ...input.data,
      companyId: company.id,
      paidOn: form.get("paid") ? today() : null,
    }),
  );
  refresh();
  return { ok: "Lançamento salvo." };
}

export async function updateEntry(entryId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("finance:edit");
  const input = readEntry(form);
  if (!input.success) return { error: input.error.issues[0]!.message };

  const updated = await asUser(me.userId, (tx) =>
    tx
      .update(financeEntries)
      .set(input.data)
      .where(eq(financeEntries.id, entryId))
      .returning({ id: financeEntries.id }),
  );
  if (!updated.length) return { error: "Lançamento não encontrado." };
  refresh();
  return { ok: "Alterações salvas." };
}

export async function setEntryPaid(entryId: string, paid: boolean) {
  const me = await requirePermission("finance:edit");
  await asUser(me.userId, (tx) =>
    tx
      .update(financeEntries)
      .set({ paidOn: paid ? today() : null })
      .where(eq(financeEntries.id, entryId)),
  );
  refresh();
}

export async function deleteEntry(slug: string, entryId: string) {
  const me = await requirePermission("finance:edit");
  await asUser(me.userId, (tx) => tx.delete(financeEntries).where(eq(financeEntries.id, entryId)));
  refresh();
  redirect(`/empresas/${slug}/financeiro`);
}

export async function setOpeningBalance(slug: string, _: ActionState, form: FormData): Promise<ActionState> {
  const me = await requirePermission("finance:edit");
  const company = await getCompanyWith(slug, "finance");
  if ((await gelaboxByCompany()).has(company.id)) return FED;
  const input = money.safeParse(form.get("openingBalance"));
  if (!input.success) return { error: input.error.issues[0]!.message };

  const openingBalanceCents = input.data;
  await asUser(me.userId, (tx) =>
    tx
      .insert(financeSettings)
      .values({ companyId: company.id, openingBalanceCents })
      .onConflictDoUpdate({ target: financeSettings.companyId, set: { openingBalanceCents } }),
  );
  refresh();
  return { ok: "Saldo inicial salvo." };
}
