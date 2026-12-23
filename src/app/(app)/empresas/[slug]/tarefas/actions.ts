"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser, type Tx } from "@/db";
import { taskChecklistItems, taskComments, taskStatus, tasks } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { getCompanyWith } from "@/lib/queries";
import { requirePermission } from "@/lib/session";
import type { TaskStatus } from "@/lib/task-status";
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

export async function moveTask(taskId: string, target: TaskStatus) {
  const me = await requirePermission("tasks:move");
  const status = z.enum(taskStatus.enumValues).parse(target);
  await asUser(me.userId, (tx) => tx.update(tasks).set({ status }).where(eq(tasks.id, taskId)));
  refresh();
}

export async function deleteTask(slug: string, taskId: string) {
  const me = await requirePermission("tasks:edit");
  await asUser(me.userId, (tx) => tx.delete(tasks).where(eq(tasks.id, taskId)));
  refresh();
  redirect(`/empresas/${slug}/tarefas`);
}

/** Grava algo dentro do card, depois de conferir que ele é da empresa da página. */
async function addToTask(slug: string, taskId: string, insert: (tx: Tx, companyId: string) => Promise<unknown>) {
  const me = await requirePermission("tasks:edit");
  const company = await getCompanyWith(slug, "tasks");
  const found = await asUser(me.userId, async (tx) => {
    const [task] = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.companyId, company.id)));
    if (task) await insert(tx, company.id);
    return Boolean(task);
  });
  refresh();
  return found;
}

const checklistLabel = z.string().trim().min(1, "Escreva o item.").max(200, "Use até 200 letras no item.");
const commentBody = z.string().trim().min(1, "Escreva o comentário.").max(2000, "Use até 2.000 letras no comentário.");

export async function addChecklistItem(
  slug: string,
  taskId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const label = checklistLabel.safeParse(form.get("label"));
  if (!label.success) return { error: label.error.issues[0]!.message };
  const added = await addToTask(slug, taskId, (tx, companyId) =>
    tx.insert(taskChecklistItems).values({ companyId, taskId, label: label.data }),
  );
  return added ? { ok: "Item adicionado." } : { error: "Card não encontrado." };
}

export async function setChecklistItem(itemId: string, done: boolean) {
  const me = await requirePermission("tasks:edit");
  await asUser(me.userId, (tx) =>
    tx.update(taskChecklistItems).set({ done }).where(eq(taskChecklistItems.id, itemId)),
  );
  refresh();
}

export async function deleteChecklistItem(itemId: string) {
  const me = await requirePermission("tasks:edit");
  await asUser(me.userId, (tx) => tx.delete(taskChecklistItems).where(eq(taskChecklistItems.id, itemId)));
  refresh();
}

export async function addComment(
  slug: string,
  taskId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = commentBody.safeParse(form.get("body"));
  if (!body.success) return { error: body.error.issues[0]!.message };
  const added = await addToTask(slug, taskId, (tx, companyId) =>
    tx.insert(taskComments).values({ companyId, taskId, body: body.data }),
  );
  return added ? { ok: "Comentário publicado." } : { error: "Card não encontrado." };
}

/** O banco só deixa apagar o próprio comentário. */
export async function deleteComment(commentId: string) {
  const me = await requirePermission("tasks:edit");
  await asUser(me.userId, (tx) => tx.delete(taskComments).where(eq(taskComments.id, commentId)));
  refresh();
}
