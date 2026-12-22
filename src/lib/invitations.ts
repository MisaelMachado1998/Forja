import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { hashInviteToken } from "./invite-token";
import type { Role } from "./permissions";

/** Convite ainda válido para este link, ou null. */
export async function findInvitation(token: string) {
  const { rows } = await db.execute<{ email: string; role: Role; group_name: string }>(
    sql`select * from app.find_invitation(${hashInviteToken(token)})`,
  );
  return rows[0] ?? null;
}
