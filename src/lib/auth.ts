import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  // Conta nova só com convite. A tela de convite cria a conta pelo servidor.
  disabledPaths: ["/sign-up/email"],
  // No banco, porque na hospedagem serverless a memória não é compartilhada.
  rateLimit: { storage: "database" },
  plugins: [nextCookies()],
});
