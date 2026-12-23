import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Board } from "@/components/board";
import { DueLabel } from "@/components/due-label";
import { TaskFields } from "@/components/task-fields";
import { can } from "@/lib/permissions";
import { getCompanyWith } from "@/lib/queries";
import { requireMember } from "@/lib/session";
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
      <Board
        move={can(me.role, "tasks:move") ? moveTask : undefined}
        cards={cards.map((c) => ({
          id: c.id,
          title: c.title,
          status: c.status,
          content: (
            <>
              <Link
                href={`/empresas/${company.slug}/tarefas/${c.id}`}
                // Sem isto o navegador arrasta o link, e não o card.
                draggable={false}
                className="font-semibold break-words hover:underline"
              >
                {c.title}
              </Link>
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
            </>
          ),
        }))}
      />
    </>
  );
}
