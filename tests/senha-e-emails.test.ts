import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/db";
import { session, user, verification } from "@/db/schema";
import { auth, isPasswordResetTokenValid } from "@/lib/auth";
import { invitationEmail, sendEmail } from "@/lib/email";

type Sent = { to: { address: string }; subject: string; text: string; html: string };
const { sent } = vi.hoisted(() => ({ sent: [] as Sent[] }));

vi.mock("nodemailer", () => ({
  createTransport: () => ({ sendMail: async (message: Sent) => void sent.push(message) }),
}));
// Fora de uma requisição do Next não existe "depois da resposta": roda na hora.
vi.mock("next/server", () => ({ after: (run: () => unknown) => run() }));

const email = "esquecida@teste.com";
const oldPassword = "senha-antiga-123";
const newPassword = "senha-nova-456";

const signIn = (password: string) => auth.api.signInEmail({ body: { email, password } });
const reset = (token: string) => auth.api.resetPassword({ body: { token, newPassword } });

async function requestToken() {
  await auth.api.requestPasswordReset({ body: { email } });
  return sent.at(-1)!.text.match(/\/redefinir-senha\/(\S+)/)![1]!;
}

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("SMTP_HOST", "smtp.teste.com");
  vi.stubEnv("EMAIL_FROM", "Forja <forja@teste.com>");
  await auth.api.signUpEmail({ body: { name: "Esquecida", email, password: oldPassword } });
});

beforeEach(() => {
  sent.length = 0;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.$client.end();
});

it("e-mail sem conta recebe a mesma resposta e nenhuma mensagem", async () => {
  const unknown = await auth.api.requestPasswordReset({ body: { email: "ninguem@teste.com" } });
  expect(sent).toEqual([]);
  expect(await auth.api.requestPasswordReset({ body: { email } })).toEqual(unknown);
  expect(sent.map((m) => m.to.address)).toEqual([email]);
});

it("o token do link não fica legível no banco", async () => {
  const token = await requestToken();
  const rows = await db.select().from(verification);
  expect(rows.length).toBeGreaterThan(0);
  expect(JSON.stringify(rows)).not.toContain(token);
});

it("link vencido ou inventado não vale", async () => {
  const token = await requestToken();
  await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
  expect(await isPasswordResetTokenValid(token)).toBe(false);
  await expect(reset(token)).rejects.toThrow();
  await expect(reset("inventado")).rejects.toThrow();
  await signIn(oldPassword);
});

it("trocar a senha encerra as sessões e invalida todos os links pedidos", async () => {
  await signIn(oldPassword);
  const [account] = await db.select().from(user).where(eq(user.email, email));
  const sessions = () => db.select().from(session).where(eq(session.userId, account!.id));
  expect((await sessions()).length).toBeGreaterThan(0);

  const other = await requestToken();
  const token = await requestToken();
  // Conferir o link, como a página faz, não pode gastá-lo.
  expect(await isPasswordResetTokenValid(token)).toBe(true);
  await reset(token);

  expect(await sessions()).toEqual([]);
  await expect(reset(token)).rejects.toThrow();
  await expect(reset(other)).rejects.toThrow();
  await expect(signIn(oldPassword)).rejects.toThrow();
  await signIn(newPassword);
});

it("nomes digitados por pessoas não viram HTML no convite", async () => {
  const url = "http://localhost:3000/convite/abc";
  await sendEmail(
    invitationEmail({ to: email, invitedBy: "<img src=x>", groupName: "Irmãos & Cia", role: "finance", url }),
  );
  expect(sent[0]!.html).toContain("&lt;img src=x&gt; convidou você para Irmãos &amp; Cia como Financeiro.");
  expect(sent[0]!.text).toContain(url);
});
