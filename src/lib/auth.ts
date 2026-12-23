import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { passwordResetEmail, sendEmail } from "./email";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    resetPasswordTokenExpiresIn: 60 * 60,
    // Quem trocou a senha pode ter perdido a conta para alguém: sai de todos os aparelhos.
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, token }) {
      const url = `${process.env.BETTER_AUTH_URL}/redefinir-senha/${token}`;
      // Envia depois de responder. Se esperasse, a demora revelaria quais e-mails têm conta.
      after(async () => {
        try {
          await sendEmail(passwordResetEmail(user.email, url));
        } catch (error) {
          console.error("Falha ao enviar o e-mail de recuperação de senha:", error);
        }
      });
    },
    // O link usado já foi apagado. Aqui saem os outros que a pessoa tenha pedido.
    async onPasswordReset({ user }) {
      await db.delete(schema.verification).where(eq(schema.verification.value, user.id));
    },
  },
  // Quem ler o banco não consegue montar um link de recuperação.
  verification: { storeIdentifier: "hashed" },
  // Conta nova só com convite. A tela de convite cria a conta pelo servidor.
  disabledPaths: ["/sign-up/email"],
  // No banco, porque na hospedagem serverless a memória não é compartilhada.
  rateLimit: { storage: "database" },
  plugins: [nextCookies()],
});

/** Confere o link antes de mostrar o formulário. Não gasta o link. */
export async function isPasswordResetTokenValid(token: string) {
  const { internalAdapter } = await auth.$context;
  const found = await internalAdapter.findVerificationValue(`reset-password:${token}`);
  return Boolean(found && found.expiresAt > new Date());
}
