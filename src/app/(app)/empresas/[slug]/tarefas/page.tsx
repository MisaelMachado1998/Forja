import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { DueLabel } from "@/components/due-label";
import { MoveTask } from "@/components/move-task";
import { TaskFields } from "@/components/task-fields";
import { can } from "@/lib/permissions";
import { getCompanyWith } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { taskColumns } from "@/lib/task-status";
import { listAssignable, listBoard } from "@/lib/tasks";
import { moveTask, saveTask } from "./actions";

export const metadata: Metadata = { title: "Tarefas" };

export default async function BoardPage({ params }: PageProps<"/empresas/[slug]/tarefas">) {
  const me = await requireMember();
  const company = await getCompanyWith((await params).slug, "tasks");
  const canEdit = can(me.role, "tasks:edit");
  const [cards, people] = await Promise.all([
    listBoard(company.id),
    canEdit ? listAssignable(company.id) : [],
  ]);

  return (
    <>
      {canEdit && (
        <details className="card px-5">
          <summary className="min-h-12 content-center font-semibold text-brand">Novo card</summary>
          <ActionForm action={saveTask.bind(null, company.slug, null)} submitLabel="Criar card" clearOnSuccess className="pt-2 pb-5">
            <TaskFields people={people} />
          </ActionForm>
        </details>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {taskColumns.map((column) => {
          const items = cards.filter((c) => c.status === column.status);
          return (
            <section key={column.status} className="flex flex-col gap-2.5 self-start rounded-xl bg-[#eceef2] p-3">
              <h2 className="flex items-center gap-2 px-1 font-semibold">
                <span className={`size-2.5 rounded-full ${column.dot}`} />
                {column.label}
                <span className="rounded-full bg-white px-2 text-xs leading-5 text-muted">{items.length}</span>
              </h2>
              {items.map((c) => (
                <article key={c.id} className="card flex flex-col gap-2.5 p-3">
                  <Link href={`/empresas/${company.slug}/tarefas/${c.id}`} className="font-semibold break-words hover:underline">{c.title}</Link>
                  <p className="flex flex-wrap justify-between gap-2 text-xs">
                    <DueLabel day={c.dueDate} done={c.status === "done"} />
                    <span className="text-muted">{c.assignee ?? "Sem responsável"}</span>
                  </p>
                  {(c.checklistTotal > 0 || c.comments > 0) && (
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                      {c.checklistTotal > 0 && <span>Checklist {c.checklistDone}/{c.checklistTotal}</span>}
                      {c.comments > 0 && <span>{c.comments} {c.comments === 1 ? "comentário" : "comentários"}</span>}
                    </p>
                  )}
                  {can(me.role, "tasks:move") && <MoveTask title={c.title} status={c.status} action={moveTask.bind(null, c.id)} />}
                </article>
              ))}
              {items.length === 0 && <p className="p-3 text-center text-[13px] text-muted">Nenhum card aqui</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
