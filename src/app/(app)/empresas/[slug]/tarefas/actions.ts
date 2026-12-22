"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser } from "@/db";
import { taskStatus, tasks } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { getCompanyWith } from "@/lib/queries";
import { requirePermission } from "@/lib/session";
import { assignablePeople } from "@/lib/tasks";

const emptyToNull = (value: unknown) => (value === "" ? null : value);

const taskInput = z.object({
  title: z.string().trim().min(1, "Informe o título.").max(160, "Use até 160 letras no título."),
  description: z.string().trim().max(5000, "Use até 5.000 letras na descrição."),
  status: z.enum(taskStatus.enumValues),
  assigneeId: z.preprocess(emptyToNull, z.string().nullable()),
  dueDate: z.preprocess(emptyToNull, z.iso.date("Informe um prazo válido.").nullable()),
});

const refresh = () => revalidatePath("/", "layout");

/** Cria o card, ou altera se `taskId` vier preenchido. */
export async function saveTask(
  slug: string,
  taskId: string | null,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const me = await requirePermission("tasks:edit");
  const company = await getCompanyWith(slug, "tasks");
  const input = taskInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0]!.message };

  const error = await asUser(me.userId, async (tx) => {
    const { assigneeId } = input.data;
    if (assigneeId) {
      const [current] = taskId
        ? await tx.select({ assigneeId: tasks.assigneeId }).from(tasks).where(eq(tasks.id, taskId))
        : [];
      const people = await assignablePeople(tx, company.id);
      if (assigneeId !== current?.assigneeId && !people.some((p) => p.id === assigneeId)) {
        return "Essa pessoa não tem acesso às tarefas desta empresa.";
      }
    }
    if (!taskId) {
      await tx.insert(tasks).values({ ...input.data, companyId: company.id });
      return null;
    }
    const updated = await tx.update(tasks).set(input.data).where(eq(tasks.id, taskId)).returning({ id: tasks.id });
    return updated.length ? null : "Card não encontrado.";
  });
  if (error) return { error };
  refresh();
  return { ok: taskId ? "Alterações salvas." : "Card criado." };
}

export async function moveTask(taskId: string, form: FormData) {
  const me = await requirePermission("tasks:edit");
  const status = z.enum(taskStatus.enumValues).parse(form.get("status"));
  await asUser(me.userId, (tx) => tx.update(tasks).set({ status }).where(eq(tasks.id, taskId)));
  refresh();
}

export async function deleteTask(slug: string, taskId: string) {
  const me = await requirePermission("tasks:edit");
  await asUser(me.userId, (tx) => tx.delete(tasks).where(eq(tasks.id, taskId)));
  refresh();
  redirect(`/empresas/${slug}/tarefas`);
}
