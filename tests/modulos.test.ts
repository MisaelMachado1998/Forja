import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { asUser, db } from "@/db";
import { companies, companyAccess, financeEntries, financeSettings, groupMembers, groups, tasks, user } from "@/db/schema";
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

it("o funcionário vê o card, mas não cria, move nem apaga", async () => {
  expect(await failure(asUser("m-func", (tx) => tx.insert(tasks).values({ companyId: companyA, title: "x" })))).toMatch(
    /row-level/,
  );
  expect(await asUser("m-func", (tx) => tx.update(tasks).set({ status: "done" }).returning())).toEqual([]);
  expect(await asUser("m-func", (tx) => tx.delete(tasks).returning())).toEqual([]);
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
