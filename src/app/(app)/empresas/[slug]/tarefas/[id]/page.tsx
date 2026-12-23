import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { ChecklistItem } from "@/components/checklist-item";
import { ConfirmButton } from "@/components/confirm-button";
import { DueLabel } from "@/components/due-label";
import { TaskFields } from "@/components/task-fields";
import { initials } from "@/lib/company";
import { formatMoment } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { getCompanyWith } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { statusLabel } from "@/lib/task-status";
import { getTask, getTaskActivity, listAssignable } from "@/lib/tasks";
import {
  addChecklistItem,
  addComment,
  deleteChecklistItem,
  deleteComment,
  deleteTask,
  saveTask,
  setChecklistItem,
} from "../actions";

export const metadata: Metadata = { title: "Card" };

export default async function TaskPage({ params }: PageProps<"/empresas/[slug]/tarefas/[id]">) {
  const me = await requireMember();
  const { slug, id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const company = await getCompanyWith(slug, "tasks");
  const task = await getTask(company.id, id);
  const { checklist, comments, moves } = await getTaskActivity(task.id);
  const canEdit = can(me.role, "tasks:edit");
  const doneCount = checklist.filter((item) => item.done).length;

  return (
    <>
      <Link href={`/empresas/${slug}/tarefas`} className="font-medium text-brand">← Voltar ao quadro</Link>
      {canEdit ? (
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

      {(canEdit || checklist.length > 0) && (
        <section aria-labelledby="checklist" className="card flex flex-col gap-3 p-6">
          <div className="flex items-center justify-between">
            <h2 id="checklist" className="text-base font-semibold">Checklist</h2>
            {checklist.length > 0 && <span className="text-[13px] text-muted">{doneCount} de {checklist.length}</span>}
          </div>
          {checklist.length > 0 && (
            <>
              <div aria-hidden="true" className="h-1.5 rounded-full bg-line">
                <div
                  className="h-1.5 rounded-full bg-emerald-600"
                  style={{ width: `${(doneCount / checklist.length) * 100}%` }}
                />
              </div>
              <ul>
                {checklist.map((item) => (
                  <ChecklistItem
                    key={item.id}
                    label={item.label}
                    done={item.done}
                    edit={
                      canEdit
                        ? { set: setChecklistItem.bind(null, item.id), remove: deleteChecklistItem.bind(null, item.id) }
                        : undefined
                    }
                  />
                ))}
              </ul>
            </>
          )}
          {canEdit && (
            <ActionForm
              action={addChecklistItem.bind(null, slug, task.id)}
              submitLabel="Adicionar item"
              clearOnSuccess
              className="gap-3"
            >
              <input name="label" required maxLength={200} aria-label="Novo item" placeholder="Novo item…" className="field" />
            </ActionForm>
          )}
        </section>
      )}

      <section aria-labelledby="comentarios" className="card flex flex-col gap-4 p-6">
        <h2 id="comentarios" className="text-base font-semibold">Comentários</h2>
        {comments.length === 0 && <p className="text-muted">Nenhum comentário ainda.</p>}
        {comments.map((comment) => {
          const author = comment.author ?? "Pessoa removida";
          return (
            <article key={comment.id} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-indigo-800"
              >
                {initials(author)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg bg-canvas px-3 py-2.5">
                <p className="text-[13px] break-words">
                  <span className="font-semibold">{author}</span>
                  <span className="text-muted"> · {formatMoment(comment.createdAt)}</span>
                </p>
                <p className="leading-relaxed break-words whitespace-pre-wrap">{comment.body}</p>
                {canEdit && comment.authorId === me.userId && (
                  <ConfirmButton
                    action={deleteComment.bind(null, comment.id)}
                    label="Excluir"
                    confirmLabel="Excluir comentário"
                    small
                  />
                )}
              </div>
            </article>
          );
        })}
        {canEdit && (
          <ActionForm
            action={addComment.bind(null, slug, task.id)}
            submitLabel="Comentar"
            clearOnSuccess
            className="gap-3"
          >
            <textarea
              name="body"
              required
              rows={2}
              maxLength={2000}
              aria-label="Novo comentário"
              placeholder="Escreva um comentário…"
              className="field py-2"
            />
          </ActionForm>
        )}
      </section>

      <section aria-labelledby="historico" className="card flex flex-col gap-3 p-6">
        <h2 id="historico" className="text-base font-semibold">Histórico de movimentações</h2>
        {moves.length === 0 && <p className="text-muted">Este card ainda não mudou de coluna.</p>}
        {moves.length > 0 && (
          <ul className="flex flex-col gap-2">
            {moves.map((move) => (
              <li key={move.id} className="break-words">
                <span className="font-semibold">{move.person ?? "Pessoa removida"}</span> moveu de{" "}
                <span className="font-medium">{statusLabel(move.from)}</span> para{" "}
                <span className="font-medium">{statusLabel(move.to)}</span>
                <span className="text-muted"> · {formatMoment(move.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
