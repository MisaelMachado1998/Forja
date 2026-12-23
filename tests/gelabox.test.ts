import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { asUser, db } from "@/db";
import { companies, companyAccess, financeEntries, gelaboxFeeds, groupMembers, groups, user } from "@/db/schema";
import { addDays, today } from "@/lib/dates";
import { billsDueSoon, financeByCompany } from "@/lib/finance";
import { loadFeeds } from "@/lib/gelabox";
import { adminUrl } from "./urls";

let me = "g-dono";
vi.mock("@/lib/session", () => ({ requirePermission: async () => ({ userId: me }) }));

const admin = drizzle(adminUrl);
const fetchMock = vi.fn<typeof fetch>();
let gelabox = "";
let outra = "";

const answer = {
  saldo: 1234.56,
  entradasMes: 0.29,
  saidasMes: 10,
  aPagar: 300,
  aPagarQuantidade: 2,
  aPagarAtrasadas: 1,
  aReceber: 5,
  contas: [
    { descricao: "Repasse", categoria: "Fornecedores", vencimento: addDays(today(), -1), valor: 100.1 },
    { descricao: "Aluguel", categoria: "", vencimento: addDays(today(), 3), valor: 199.9 },
  ],
};
const respond = (body: unknown, status = 200) => fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
const row = async () => (await admin.select().from(gelaboxFeeds))[0]!;
const makeOld = () => admin.update(gelaboxFeeds).set({ attemptedAt: new Date(Date.now() - 11 * 60_000) });

beforeAll(async () => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GELABOX_URL", "https://gelabox.teste/financeiro");
  vi.stubEnv("GELABOX_KEY", "chave");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const ids = ["g-dono", "g-fin", "g-func", "g-vizinho"];
  await admin.insert(user).values(ids.map((id) => ({ id, name: id, email: `${id}@teste.com` })));
  const [g, other] = await admin.insert(groups).values([{ name: "Com Gelabox" }, { name: "Sem" }]).returning();
  const base = { groupId: g!.id, color: "#4338CA", modules: ["tasks" as const, "finance" as const] };
  const created = await admin
    .insert(companies)
    .values([{ ...base, name: "Gelabox", slug: "gelabox" }, { ...base, name: "Outra", slug: "outra" }])
    .returning();
  [gelabox, outra] = created.map((c) => c.id) as [string, string];
  await admin.insert(groupMembers).values([
    { groupId: g!.id, userId: "g-dono", role: "owner" },
    { groupId: g!.id, userId: "g-fin", role: "finance" },
    { groupId: g!.id, userId: "g-func", role: "employee" },
    { groupId: other!.id, userId: "g-vizinho", role: "owner" },
  ]);
  await admin.insert(companyAccess).values([
    { groupId: g!.id, companyId: outra, userId: "g-fin" },
    { groupId: g!.id, companyId: gelabox, userId: "g-func" },
  ]);
  const entry = { kind: "expense" as const, amountCents: 700, dueDate: today() };
  await asUser("g-dono", (tx) =>
    tx.insert(financeEntries).values([
      { ...entry, companyId: outra, description: "Digitada" },
      { ...entry, companyId: gelabox, description: "Antiga" },
    ]),
  );
});

beforeEach(async () => {
  me = "g-dono";
  fetchMock.mockReset();
  await admin.delete(gelaboxFeeds);
  await admin.insert(gelaboxFeeds).values({ companyId: gelabox });
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await admin.$client.end();
  await db.$client.end();
});

it("busca com a chave, converte para centavos e não repete antes de 10 minutos", async () => {
  respond(answer);
  const feed = (await loadFeeds(me)).get(gelabox)!;
  expect(feed).toMatchObject({ failed: false, snapshot: { balance: 123456, monthIn: 29, toPayCount: 2 } });
  expect(feed.syncedAt).toBeInstanceOf(Date);
  expect(new Headers(fetchMock.mock.calls[0]![1]!.headers).get("X-Forja-Key")).toBe("chave");
  await loadFeeds(me);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  await makeOld();
  respond({ ...answer, saldo: 1 });
  expect((await loadFeeds(me)).get(gelabox)!.snapshot!.balance).toBe(100);
});

it("duas páginas abertas juntas fazem uma busca só", async () => {
  fetchMock.mockImplementation(async () => Response.json(answer));
  await Promise.all([loadFeeds(me), loadFeeds(me), loadFeeds(me)]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("se a Gelabox falhar, mantém os últimos dados e a hora deles", async () => {
  respond(answer);
  await loadFeeds(me);
  const { syncedAt } = await row();
  for (const fail of [
    () => respond({}, 401),
    () => respond({ ...answer, saldo: "mil" }),
    () => fetchMock.mockRejectedValueOnce(new Error("fora do ar")),
  ]) {
    await makeOld();
    fail();
    expect((await loadFeeds(me)).get(gelabox)).toMatchObject({ failed: true, syncedAt, snapshot: { balance: 123456 } });
  }
});

it("os números da Gelabox substituem os lançamentos digitados nela", async () => {
  respond(answer);
  const totals = await financeByCompany();
  expect(totals.get(gelabox)).toMatchObject({ balance: 123456, toPay: 30000 });
  expect(totals.get(outra)).toMatchObject({ toPay: 700 });
  expect((await billsDueSoon(8)).map((b) => b.description)).toEqual(["Repasse", "Digitada", "Aluguel"]);
});

it("sem nenhum dado ainda, a empresa fica fora dos totais em vez de aparecer zerada", async () => {
  respond({}, 500);
  const totals = await financeByCompany();
  expect([...totals.keys()]).toEqual([outra]);
});

it("quem não vê o financeiro da empresa não vê nem dispara a busca", async () => {
  for (const id of ["g-fin", "g-func", "g-vizinho"]) expect((await loadFeeds(id)).size).toBe(0);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("o app não liga uma empresa à Gelabox por conta própria", async () => {
  const error = await asUser("g-dono", (tx) => tx.insert(gelaboxFeeds).values({ companyId: outra })).catch((e) => e);
  expect(String(error.cause?.message)).toMatch(/permission denied/);
  expect(await admin.select().from(gelaboxFeeds).where(eq(gelaboxFeeds.companyId, outra))).toEqual([]);
});
