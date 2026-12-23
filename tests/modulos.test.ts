import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { asUser, db } from "@/db";
import {
  companies,
  companyAccess,
  financeEntries,
  financeSettings,
  groupMembers,
  groups,
  taskChecklistItems,
  taskComments,
  taskMoves,
  tasks,
  user,
} from "@/db/schema";
import { adminUrl } from "./urls";

const admin = drizzle(adminUrl);
let companyA = "";
let companyB = "";

const entry = (companyId: string) => ({
  companyId,
  kind: "expense" as const,
  description: "Aluguel",
  amountCents: 1000,
  dueDate: "2026-12-10",
});
const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "não falhou",
    (e: Error) => String((e.cause as Error | undefined)?.message ?? e.message),
  );
const count = {
  entries: async (id: string) => (await asUser(id, (tx) => tx.select().from(financeEntries))).length,
  settings: async (id: string) => (await asUser(id, (tx) => tx.select().from(financeSettings))).length,
  tasks: async (id: string) => (await asUser(id, (tx) => tx.select().from(tasks))).length,
};

beforeAll(async () => {
  const ids = ["m-dono", "m-fin", "m-func", "m-vizinho"];
  await admin.insert(user).values(ids.map((id) => ({ id, name: id, email: `${id}@teste.com` })));
  const [g, other] = await admin.insert(groups).values([{ name: "Módulos" }, { name: "Vizinho" }]).returning();
  const base = { groupId: g!.id, color: "#4338CA", modules: ["tasks", "finance"] as ("tasks" | "finance")[] };
  const [a, b] = await admin
    .insert(companies)
    .values([{ ...base, name: "A", slug: "a" }, { ...base, name: "B", slug: "b" }])
    .returning();
  companyA = a!.id;
  companyB = b!.id;
  await admin.insert(groupMembers).values([
    { groupId: g!.id, userId: "m-dono", role: "owner" },
    { groupId: g!.id, userId: "m-fin", role: "finance" },
    { groupId: g!.id, userId: "m-func", role: "employee" },
    { groupId: other!.id, userId: "m-vizinho", role: "owner" },
  ]);
  await admin.insert(companyAccess).values(
    ["m-fin", "m-func"].map((userId) => ({ groupId: g!.id, companyId: companyA, userId })),
  );
  await asUser("m-dono", async (tx) => {
    await tx.insert(financeEntries).values([entry(companyA), entry(companyB)]);
    await tx.insert(financeSettings).values([{ companyId: companyA }, { companyId: companyB }]);
    await tx.insert(tasks).values([{ companyId: companyA, title: "a" }, { companyId: companyB, title: "b" }]);
  });
});

afterAll(async () => {
  await admin.$client.end();
  await db.$client.end();
});

it("cada papel lê só o próprio módulo, nas empresas liberadas", async () => {
  expect([await count.entries("m-dono"), await count.settings("m-dono"), await count.tasks("m-dono")]).toEqual([2, 2, 2]);
  expect([await count.entries("m-fin"), await count.settings("m-fin"), await count.tasks("m-fin")]).toEqual([1, 1, 0]);
  expect([await count.entries("m-func"), await count.settings("m-func"), await count.tasks("m-func")]).toEqual([0, 0, 1]);
  expect([await count.entries("m-vizinho"), await count.tasks("m-vizinho")]).toEqual([0, 0]);
});

it("o financeiro lança só nas empresas liberadas", async () => {
  expect(await failure(asUser("m-fin", (tx) => tx.insert(financeEntries).values(entry(companyB))))).toMatch(/row-level/);
  expect(await failure(asUser("m-func", (tx) => tx.insert(financeEntries).values(entry(companyA))))).toMatch(/row-level/);
  expect(await failure(asUser("m-vizinho", (tx) => tx.insert(financeEntries).values(entry(companyA))))).toMatch(/row-level/);
});

it("o funcionário move os cards das empresas liberadas, mas não cria, edita nem apaga", async () => {
  expect(await failure(asUser("m-func", (tx) => tx.insert(tasks).values({ companyId: companyA, title: "x" })))).toMatch(
    /row-level/,
  );
  // Sem filtro: alcança só o card da empresa liberada.
  const moved = await asUser("m-func", (tx) => tx.update(tasks).set({ status: "done" }).returning());
  expect(moved.map((t) => [t.companyId, t.status, t.updatedBy])).toEqual([[companyA, "done", "m-func"]]);
  for (const change of [{ title: "x" }, { description: "x" }, { assigneeId: "m-func" }, { dueDate: "2026-12-31" }]) {
    expect(await failure(asUser("m-func", (tx) => tx.update(tasks).set({ status: "todo", ...change })))).toMatch(/only_move/);
  }
  for (const id of ["m-fin", "m-vizinho"]) {
    expect(await asUser(id, (tx) => tx.update(tasks).set({ status: "todo" }).returning())).toEqual([]);
  }
  expect(await asUser("m-dono", (tx) => tx.update(tasks).set({ title: "a2" }).where(eq(tasks.companyId, companyA)).returning())).toHaveLength(1);
  expect(await asUser("m-func", (tx) => tx.delete(tasks).returning())).toEqual([]);
});

it("checklist e comentários seguem o acesso ao card", async () => {
  const [card] = await admin.select().from(tasks).where(eq(tasks.companyId, companyA));
  const inside = { companyId: companyA, taskId: card!.id };
  await asUser("m-dono", async (tx) => {
    await tx.insert(taskChecklistItems).values({ ...inside, label: "item" });
    await tx.insert(taskComments).values({ ...inside, body: "oi" });
  });
  const read = (id: string) =>
    asUser(id, async (tx) => [
      (await tx.select().from(taskChecklistItems)).length,
      (await tx.select().from(taskComments)).length,
    ]);
  expect(await read("m-dono")).toEqual([1, 1]);
  expect(await read("m-func")).toEqual([1, 1]);
  expect(await read("m-fin")).toEqual([0, 0]);
  expect(await read("m-vizinho")).toEqual([0, 0]);

  for (const id of ["m-func", "m-fin", "m-vizinho"]) {
    expect(await failure(asUser(id, (tx) => tx.insert(taskChecklistItems).values({ ...inside, label: "x" })))).toMatch(/row-level/);
    expect(await failure(asUser(id, (tx) => tx.insert(taskComments).values({ ...inside, body: "x" })))).toMatch(/row-level/);
    expect(await asUser(id, (tx) => tx.update(taskChecklistItems).set({ done: true }).returning())).toEqual([]);
    expect(await asUser(id, (tx) => tx.delete(taskChecklistItems).returning())).toEqual([]);
    expect(await asUser(id, (tx) => tx.delete(taskComments).returning())).toEqual([]);
  }
  // Card de uma empresa registrado como se fosse de outra.
  expect(
    await failure(asUser("m-dono", (tx) => tx.insert(taskComments).values({ ...inside, companyId: companyB, body: "x" }))),
  ).toMatch(/foreign key/);
});

it("o comentário leva o nome de quem escreveu, e só essa pessoa apaga", async () => {
  await admin.insert(user).values({ id: "m-socio", name: "m-socio", email: "m-socio@teste.com" });
  const [company] = await admin.select().from(companies).where(eq(companies.id, companyA));
  await admin.insert(groupMembers).values({ groupId: company!.groupId, userId: "m-socio", role: "owner" });
  const [card] = await admin.select().from(tasks).where(eq(tasks.companyId, companyA));
  const [comment] = await asUser("m-socio", (tx) =>
    tx.insert(taskComments).values({ companyId: companyA, taskId: card!.id, body: "oi", authorId: "m-dono" }).returning(),
  );
  expect(comment!.authorId).toBe("m-socio");
  const remove = (id: string) =>
    asUser(id, (tx) => tx.delete(taskComments).where(eq(taskComments.id, comment!.id)).returning());
  expect(await remove("m-dono")).toEqual([]);
  expect(await failure(asUser("m-socio", (tx) => tx.update(taskComments).set({ body: "outro" })))).toMatch(/permission denied/);
  expect(await remove("m-socio")).toHaveLength(1);
});

it("o histórico registra quem moveu, de onde e para onde, e ninguém altera", async () => {
  const [card] = await asUser("m-dono", (tx) =>
    tx.insert(tasks).values({ companyId: companyA, title: "histórico" }).returning(),
  );
  const mine = eq(tasks.id, card!.id);
  await asUser("m-func", (tx) => tx.update(tasks).set({ status: "doing" }).where(mine));
  // Editar sem trocar de coluna não entra no histórico.
  await asUser("m-dono", (tx) => tx.update(tasks).set({ title: "outro", status: "doing" }).where(mine));
  await asUser("m-dono", (tx) => tx.update(tasks).set({ status: "done" }).where(mine));

  const read = (id: string) =>
    asUser(id, (tx) => tx.select().from(taskMoves).where(eq(taskMoves.taskId, card!.id)).orderBy(taskMoves.createdAt));
  const expected = [["m-func", "todo", "doing"], ["m-dono", "doing", "done"]];
  for (const id of ["m-dono", "m-func"]) {
    expect((await read(id)).map((m) => [m.movedBy, m.fromStatus, m.toStatus])).toEqual(expected);
  }
  expect(await read("m-fin")).toEqual([]);
  expect(await read("m-vizinho")).toEqual([]);

  const fake = { companyId: companyA, taskId: card!.id, fromStatus: "todo", toStatus: "done" } as const;
  expect(await failure(asUser("m-dono", (tx) => tx.insert(taskMoves).values(fake)))).toMatch(/permission denied/);
  expect(await failure(asUser("m-dono", (tx) => tx.update(taskMoves).set({ toStatus: "todo" })))).toMatch(/permission denied/);
  expect(await failure(asUser("m-dono", (tx) => tx.delete(taskMoves)))).toMatch(/permission denied/);

  await asUser("m-dono", (tx) => tx.delete(tasks).where(mine));
  expect(await admin.select().from(taskMoves).where(eq(taskMoves.taskId, card!.id))).toEqual([]);
});

it("apagar o card apaga o checklist e os comentários", async () => {
  await asUser("m-dono", async (tx) => {
    const [card] = await tx.insert(tasks).values({ companyId: companyA, title: "temporário" }).returning();
    const inside = { companyId: companyA, taskId: card!.id };
    await tx.insert(taskChecklistItems).values({ ...inside, label: "item" });
    await tx.insert(taskComments).values({ ...inside, body: "oi" });
    await tx.delete(tasks).where(eq(tasks.id, card!.id));
    expect(await tx.select().from(taskChecklistItems).where(eq(taskChecklistItems.taskId, card!.id))).toEqual([]);
    expect(await tx.select().from(taskComments).where(eq(taskComments.taskId, card!.id))).toEqual([]);
  });
});

it("apagar uma conta deixa os cards dela sem responsável", async () => {
  await admin.insert(user).values({ id: "m-sai", name: "m-sai", email: "m-sai@teste.com" });
  const [card] = await asUser("m-dono", (tx) =>
    tx.insert(tasks).values({ companyId: companyA, title: "de quem sai", assigneeId: "m-sai" }).returning(),
  );
  await admin.delete(user).where(eq(user.id, "m-sai"));
  const [after] = await admin.select().from(tasks).where(eq(tasks.id, card!.id));
  expect(after!.assigneeId).toBeNull();
  await admin.delete(tasks).where(eq(tasks.id, card!.id));
});

it("o banco registra quem criou e quem alterou, sem aceitar outro nome", async () => {
  const [created] = await asUser("m-fin", (tx) =>
    tx.insert(financeEntries).values({ ...entry(companyA), createdBy: "m-dono", updatedBy: "m-dono" }).returning(),
  );
  expect([created!.createdBy, created!.updatedBy]).toEqual(["m-fin", "m-fin"]);
  const [changed] = await asUser("m-dono", (tx) =>
    tx.update(financeEntries).set({ amountCents: 5 }).where(eq(financeEntries.id, created!.id)).returning(),
  );
  expect([changed!.createdBy, changed!.updatedBy]).toEqual(["m-fin", "m-dono"]);
});

it("módulo desligado ou empresa arquivada some para todos", async () => {
  await admin.update(companies).set({ modules: ["tasks"] }).where(eq(companies.id, companyB));
  expect(await asUser("m-dono", (tx) => tx.select().from(financeEntries).where(eq(financeEntries.companyId, companyB)))).toEqual([]);
  await admin.update(companies).set({ archivedAt: new Date() }).where(eq(companies.id, companyB));
  expect(await asUser("m-dono", (tx) => tx.select().from(tasks).where(eq(tasks.companyId, companyB)))).toEqual([]);
});
