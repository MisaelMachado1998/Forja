import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, db } from "@/db";
import { companies, companyAccess, groupMembers, groups, invitations, user } from "@/db/schema";
import { newInviteToken } from "@/lib/invite-token";
import { adminUrl } from "./urls";

const admin = drizzle(adminUrl);
const ids = { anty: "", socio: "", gelabox: "", monoculo: "", outroGrupo: "", outraEmpresa: "" };

const people = ["anty", "socio", "financeira", "funcionario", "vizinho", "visitante"];
const company = (groupId: string, name: string) => ({ groupId, name, slug: name.toLowerCase(), color: "#4338CA" });

async function rejection(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: Error) => e,
  );
  return String((error?.cause as Error | undefined)?.message ?? error?.message ?? "não falhou");
}

const visibleCompanies = async (userId: string) =>
  (await asUser(userId, (tx) => tx.select().from(companies))).map((c) => c.name).sort();

beforeAll(async () => {
  await admin.insert(user).values(people.map((id) => ({ id, name: id, email: `${id}@teste.com` })));
  const [grupo, outro] = await admin
    .insert(groups)
    .values([{ name: "Grupo do Anty" }, { name: "Outro grupo" }])
    .returning();
  ids.anty = grupo!.id;
  ids.outroGrupo = outro!.id;
  const created = await admin
    .insert(companies)
    .values([company(ids.anty, "Gelabox"), company(ids.anty, "Monoculo"), company(ids.outroGrupo, "Vizinha")])
    .returning();
  [ids.gelabox, ids.monoculo, ids.outraEmpresa] = created.map((c) => c.id) as [string, string, string];
  await admin.insert(groupMembers).values([
    { groupId: ids.anty, userId: "anty", role: "owner" },
    { groupId: ids.anty, userId: "socio", role: "owner" },
    { groupId: ids.anty, userId: "financeira", role: "finance" },
    { groupId: ids.anty, userId: "funcionario", role: "employee" },
    { groupId: ids.outroGrupo, userId: "vizinho", role: "owner" },
  ]);
  await admin.insert(companyAccess).values([
    { groupId: ids.anty, companyId: ids.gelabox, userId: "financeira" },
    { groupId: ids.anty, companyId: ids.monoculo, userId: "funcionario" },
  ]);
});

afterAll(async () => {
  await admin.$client.end();
  await db.$client.end();
});

describe("quem vê o quê", () => {
  it("donos veem todas as empresas do próprio grupo e nenhuma de outro", async () => {
    expect(await visibleCompanies("anty")).toEqual(["Gelabox", "Monoculo"]);
    expect(await visibleCompanies("socio")).toEqual(["Gelabox", "Monoculo"]);
    expect(await visibleCompanies("vizinho")).toEqual(["Vizinha"]);
  });

  it("os outros papéis veem só as empresas liberadas", async () => {
    expect(await visibleCompanies("financeira")).toEqual(["Gelabox"]);
    expect(await visibleCompanies("funcionario")).toEqual(["Monoculo"]);
    expect(await visibleCompanies("visitante")).toEqual([]);
  });

  it("sem usuário na transação, nada aparece", async () => {
    expect(await db.select().from(companies)).toEqual([]);
    expect(await db.select().from(groupMembers)).toEqual([]);
  });

  it("o usuário de uma transação não vaza para a próxima", async () => {
    await Promise.all(Array.from({ length: 20 }, () => visibleCompanies("anty")));
    expect(await db.select().from(companies)).toEqual([]);
  });

  it("quem não é dono vê só a própria participação e nenhum convite", async () => {
    const members = await asUser("funcionario", (tx) => tx.select().from(groupMembers));
    expect(members.map((m) => m.userId)).toEqual(["funcionario"]);
    expect(await asUser("funcionario", (tx) => tx.select().from(invitations))).toEqual([]);
  });
});

describe("quem muda o quê", () => {
  it("quem não é dono não cria nem edita empresa", async () => {
    expect(
      await rejection(asUser("financeira", (tx) => tx.insert(companies).values(company(ids.anty, "Nova")))),
    ).toMatch(/row-level security/);
    const changed = await asUser("financeira", (tx) =>
      tx.update(companies).set({ name: "x" }).where(eq(companies.id, ids.gelabox)).returning(),
    );
    expect(changed).toEqual([]);
  });

  it("ninguém aumenta o próprio papel nem libera empresa para si", async () => {
    const promoted = await asUser("funcionario", (tx) =>
      tx.update(groupMembers).set({ role: "owner" }).returning(),
    );
    expect(promoted).toEqual([]);
    expect(
      await rejection(
        asUser("funcionario", (tx) =>
          tx.insert(companyAccess).values({ groupId: ids.anty, companyId: ids.gelabox, userId: "funcionario" }),
        ),
      ),
    ).toMatch(/row-level security/);
  });

  it("o dono não alcança outro grupo, nem misturando os ids", async () => {
    expect(
      await rejection(asUser("anty", (tx) => tx.insert(companies).values(company(ids.outroGrupo, "Invasora")))),
    ).toMatch(/row-level security/);
    // Empresa do vizinho registrada como se fosse do grupo do Anty.
    expect(
      await rejection(
        asUser("anty", (tx) =>
          tx.insert(companyAccess).values({ groupId: ids.anty, companyId: ids.outraEmpresa, userId: "funcionario" }),
        ),
      ),
    ).toMatch(/foreign key/);
    expect(await asUser("anty", (tx) => tx.delete(groupMembers).where(eq(groupMembers.userId, "vizinho")).returning()))
      .toEqual([]);
  });

  it("ninguém se adiciona a um grupo direto na tabela", async () => {
    expect(
      await rejection(
        asUser("visitante", (tx) =>
          tx.insert(groupMembers).values({ groupId: ids.anty, userId: "visitante", role: "owner" }),
        ),
      ),
    ).toMatch(/permission denied/);
  });

  it("o último dono não sai nem perde o papel", async () => {
    expect(
      await rejection(asUser("vizinho", (tx) => tx.update(groupMembers).set({ role: "employee" }))),
    ).toMatch(/last_owner/);
    expect(await rejection(asUser("vizinho", (tx) => tx.delete(groupMembers)))).toMatch(/last_owner/);
  });

  it("dois donos que se removem ao mesmo tempo não deixam o grupo sem dono", async () => {
    const [g] = await admin.insert(groups).values({ name: "Corrida" }).returning();
    await admin.insert(user).values(["a", "b"].map((id) => ({ id, name: id, email: `${id}@teste.com` })));
    await admin.insert(groupMembers).values(["a", "b"].map((userId) => ({ groupId: g!.id, userId, role: "owner" as const })));
    const remove = (me: string, other: string) =>
      asUser(me, async (tx) => {
        await tx.delete(groupMembers).where(eq(groupMembers.userId, other));
        await tx.execute(sql`select pg_sleep(0.2)`);
      });
    await Promise.allSettled([remove("a", "b"), remove("b", "a")]);
    const left = await admin.select().from(groupMembers).where(eq(groupMembers.groupId, g!.id));
    expect(left.length).toBeGreaterThanOrEqual(1);
  });
});

describe("convites", () => {
  async function invite(values: Partial<typeof invitations.$inferInsert>) {
    const { tokenHash, expiresAt } = newInviteToken();
    await admin.insert(invitations).values({
      groupId: ids.anty,
      email: "visitante@teste.com",
      role: "employee",
      companyIds: [ids.monoculo, ids.outraEmpresa],
      tokenHash,
      expiresAt,
      ...values,
    });
    return tokenHash;
  }
  const accept = async (userId: string, hash: string) =>
    (await asUser(userId, (tx) => tx.execute(sql`select app.accept_invitation(${hash}) as ok`))).rows[0]!.ok;

  it("vencido ou de outro e-mail não vale", async () => {
    const hash = await invite({ expiresAt: new Date(Date.now() - 1000) });
    expect(await accept("visitante", hash)).toBe(false);
    await admin.delete(invitations);
    const other = await invite({ email: "outra@teste.com" });
    expect(await accept("visitante", other)).toBe(false);
    await admin.delete(invitations);
  });

  it("vale uma vez e libera só empresas do próprio grupo", async () => {
    const hash = await invite({});
    expect(await accept("visitante", hash)).toBe(true);
    expect(await visibleCompanies("visitante")).toEqual(["Monoculo"]);
    await asUser("anty", (tx) => tx.delete(groupMembers).where(eq(groupMembers.userId, "visitante")));
    expect(await visibleCompanies("visitante")).toEqual([]);
    expect(await accept("visitante", hash)).toBe(false);
  });
});

it("toda tabela com dados de grupo ou empresa tem isolamento ligado", async () => {
  const { rows } = await admin.execute(sql`
    select distinct c.relname
    from pg_class c join pg_attribute a on a.attrelid = c.oid
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      and (a.attname in ('group_id', 'company_id') or c.relname = 'groups')
      and not c.relrowsecurity
  `);
  expect(rows).toEqual([]);
});
