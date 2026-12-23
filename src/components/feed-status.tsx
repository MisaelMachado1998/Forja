import { formatMoment } from "@/lib/dates";
import type { Feed } from "@/lib/gelabox";

/** Diz de quando são os números que vieram da Gelabox. */
export function FeedStatus({ feed }: { feed: Feed }) {
  const text = feed.syncedAt
    ? `Dados da Gelabox, atualizados ${formatMoment(feed.syncedAt)}`
    : "Ainda não recebemos dados da Gelabox";
  return (
    <span className={`block text-[13px] ${feed.failed ? "text-amber-700" : "text-muted"}`}>
      {text}
      {feed.failed && ". A última tentativa falhou."}
    </span>
  );
}
