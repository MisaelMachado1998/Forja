import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { DueLabel } from "@/components/due-label";
import { TaskFields } from "@/components/task-fields";
import { can } from "@/lib/permissions";
import { getCompanyWith } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { statusLabel } from "@/lib/task-status";
import { getTask, listAssignable } from "@/lib/tasks";
import { deleteTask, saveTask } from "../actions";

export const metadata: Metadata = { title: "Card" };

export default async function TaskPage({ params }: PageProps<"/empresas/[slug]/tarefas/[id]">) {
  const me = await requireMember();
  const { slug, id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const company = await getCompanyWith(slug, "tasks");
  const task = await getTask(company.id, id);

  return (
    <>
      <Link href={`/empresas/${slug}/tarefas`} className="font-medium text-brand">← Voltar ao quadro</Link>
      {can(me.role, "tasks:edit") ? (
        <div className="card flex flex-col gap-5 p-6">
          <h2 className="text-base font-semibold">Editar card</h2>
          <ActionForm action={saveTask.bind(null, slug, task.id)} submitLabel="Salvar">
            <TaskFields people={await listAssignable(company.id)} values={task} />
          </ActionForm>
          <ConfirmButton action={deleteTask.bind(null, slug, task.id)} label="Excluir" confirmLabel="Excluir de vez" />
        </div>
      ) : (
        <article className="card flex flex-col gap-4 p-6">
          <h2 className="text-lg font-bold break-words">{task.title}</h2>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span className="pill">{statusLabel(task.status)}</span>
            <DueLabel day={task.dueDate} done={task.status === "done"} />
            <span className="text-muted">{task.assignee ?? "Sem responsável"}</span>
          </p>
          {task.description && <p className="leading-relaxed break-words whitespace-pre-wrap">{task.description}</p>}
        </article>
      )}
    </>
  );
}
