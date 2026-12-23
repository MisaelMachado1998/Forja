import "server-only";
import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { asUser, type Tx } from "@/db";
import { companies, companyAccess, groupMembers, taskChecklistItems, taskComments, taskMoves, tasks, user } from "@/db/schema";
import { today } from "./dates";
import { requirePermission } from "./session";

const dueFirst = [sql`${tasks.dueDate} asc nulls last`, asc(tasks.createdAt)];

export async function tasksByCompany(): Promise<Map<string, { open: number; late: number }>> {
  const { userId } = await requirePermission("tasks:view");
  const rows = await asUser(userId, (tx) =>
    tx
      .select({
        companyId: tasks.companyId,
        open: sql`count(*)`.mapWith(Number),
        late: sql`count(*) filter (where ${tasks.dueDate} < ${today()})`.mapWith(Number),
      })
      .from(tasks)
      .where(ne(tasks.status, "done"))
      .groupBy(tasks.companyId),
  );
  return new Map(rows.map(({ companyId, ...counts }) => [companyId, counts]));
}

/** Cards em aberto de todas as empresas liberadas. Os atrasados vêm primeiro. */
export async function openTasks(limit: number) {
  const { userId } = await requirePermission("tasks:view");
  return asUser(userId, (tx) =>
    tx
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        dueDate: tasks.dueDate,
        assignee: user.name,
        company: { name: companies.name, slug: companies.slug, color: companies.color },
      })
      .from(tasks)
      .innerJoin(companies, eq(companies.id, tasks.companyId))
      .leftJoin(user, eq(user.id, tasks.assigneeId))
      .where(ne(tasks.status, "done"))
      .orderBy(...dueFirst)
      .limit(limit),
  );
}

export async function listBoard(companyId: string) {
  const { userId } = await requirePermission("tasks:view");
  return asUser(userId, (tx) =>
    tx
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        dueDate: tasks.dueDate,
        assignee: user.name,
        checklistTotal: tx.$count(taskChecklistItems, eq(taskChecklistItems.taskId, tasks.id)),
        checklistDone: tx.$count(
          taskChecklistItems,
          and(eq(taskChecklistItems.taskId, tasks.id), eq(taskChecklistItems.done, true)),
        ),
        comments: tx.$count(taskComments, eq(taskComments.taskId, tasks.id)),
      })
      .from(tasks)
      .leftJoin(user, eq(user.id, tasks.assigneeId))
      .where(eq(tasks.companyId, companyId))
      .orderBy(...dueFirst),
  );
}

export async function getTask(companyId: string, taskId: string) {
  const { userId } = await requirePermission("tasks:view");
  const [row] = await asUser(userId, (tx) =>
    tx
      .select({ task: tasks, assignee: user.name })
      .from(tasks)
      .leftJoin(user, eq(user.id, tasks.assigneeId))
      .where(and(eq(tasks.id, taskId), eq(tasks.companyId, companyId))),
  );
  if (!row) notFound();
  return { ...row.task, assignee: row.assignee };
}

export async function getTaskActivity(taskId: string) {
  const { userId } = await requirePermission("tasks:view");
  return asUser(userId, async (tx) => ({
    checklist: await tx
      .select({ id: taskChecklistItems.id, label: taskChecklistItems.label, done: taskChecklistItems.done })
      .from(taskChecklistItems)
      .where(eq(taskChecklistItems.taskId, taskId))
      .orderBy(asc(taskChecklistItems.createdAt), asc(taskChecklistItems.id)),
    comments: await tx
      .select({
        id: taskComments.id,
        body: taskComments.body,
        createdAt: taskComments.createdAt,
        authorId: taskComments.authorId,
        author: user.name,
      })
      .from(taskComments)
      .leftJoin(user, eq(user.id, taskComments.authorId))
      .where(eq(taskComments.taskId, taskId))
      .orderBy(asc(taskComments.createdAt), asc(taskComments.id)),
    moves: await tx
      .select({
        id: taskMoves.id,
        from: taskMoves.fromStatus,
        to: taskMoves.toStatus,
        createdAt: taskMoves.createdAt,
        person: user.name,
      })
      .from(taskMoves)
      .leftJoin(user, eq(user.id, taskMoves.movedBy))
      .where(eq(taskMoves.taskId, taskId))
      .orderBy(desc(taskMoves.createdAt), desc(taskMoves.id)),
  }));
}

/** Quem pode ser responsável por um card: donos e funcionários com a empresa liberada. */
export function assignablePeople(tx: Tx, companyId: string) {
  return tx
    .select({ id: user.id, name: user.name })
    .from(groupMembers)
    .innerJoin(user, eq(user.id, groupMembers.userId))
    .where(
      or(
        eq(groupMembers.role, "owner"),
        and(
          eq(groupMembers.role, "employee"),
          inArray(
            groupMembers.userId,
            tx.select({ id: companyAccess.userId }).from(companyAccess).where(eq(companyAccess.companyId, companyId)),
          ),
        ),
      ),
    )
    .orderBy(asc(user.name));
}

export async function listAssignable(companyId: string) {
  const { userId } = await requirePermission("tasks:edit");
  return asUser(userId, (tx) => assignablePeople(tx, companyId));
}
