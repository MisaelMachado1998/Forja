import "server-only";
import { eq, isNull, lt, or, sql } from "drizzle-orm";
import { cache } from "react";
import { asUser } from "@/db";
import { gelaboxFeeds } from "@/db/schema";
import { gelaboxResponse, type GelaboxSnapshot } from "./gelabox-snapshot";

const REFRESH_MINUTES = 10;
const TIMEOUT_MS = 5_000;

export type Feed = typeof gelaboxFeeds.$inferSelect;

/**
 * Dados da Gelabox por empresa ligada a ela. Não há tarefa agendada: quem abre
 * uma página busca de novo se a última tentativa tiver mais de 10 minutos. Se a
 * Gelabox não responder, valem os últimos dados recebidos.
 */
export const loadFeeds = cache(async (userId: string): Promise<Map<string, Feed>> => {
  // Marcar a tentativa antes de buscar evita que duas páginas busquem juntas.
  const due = await asUser(userId, (tx) =>
    tx
      .update(gelaboxFeeds)
      .set({ attemptedAt: sql`now()` })
      .where(
        or(
          isNull(gelaboxFeeds.attemptedAt),
          lt(gelaboxFeeds.attemptedAt, sql`now() - make_interval(mins => ${REFRESH_MINUTES})`),
        ),
      )
      .returning({ companyId: gelaboxFeeds.companyId }),
  );
  if (due.length) {
    const snapshot = await fetchSnapshot();
    const result = snapshot ? { snapshot, syncedAt: new Date(), failed: false } : { failed: true };
    await asUser(userId, async (tx) => {
      for (const { companyId } of due) {
        await tx.update(gelaboxFeeds).set(result).where(eq(gelaboxFeeds.companyId, companyId));
      }
    });
  }
  const feeds = await asUser(userId, (tx) => tx.select().from(gelaboxFeeds));
  return new Map(feeds.map((f) => [f.companyId, f]));
});

async function fetchSnapshot(): Promise<GelaboxSnapshot | null> {
  try {
    const url = process.env.GELABOX_URL;
    const key = process.env.GELABOX_KEY;
    if (!url || !key) throw new Error("Faltam as variáveis GELABOX_URL e GELABOX_KEY.");
    const response = await fetch(url, {
      headers: { "X-Forja-Key": key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`A Gelabox respondeu ${response.status}.`);
    return gelaboxResponse.parse(await response.json());
  } catch (error) {
    console.error("Não foi possível buscar os dados da Gelabox:", error);
    return null;
  }
}
