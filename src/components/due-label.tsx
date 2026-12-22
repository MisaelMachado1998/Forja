import { describeDue, dueColor, formatDay } from "@/lib/dates";

export function DueLabel({ day, done }: { day: string | null; done?: boolean }) {
  if (!day) return <span className="text-muted">Sem prazo</span>;
  if (done) return <span className="text-muted">{formatDay(day)}</span>;
  const due = describeDue(day);
  return <span className={`font-semibold ${dueColor[due.tone]}`}>{due.text}</span>;
}
