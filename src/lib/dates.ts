// Datas sem hora, no formato AAAA-MM-DD, sempre no fuso do Brasil.
const isoInBrazil = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

export const today = (now = new Date()) => isoInBrazil.format(now);

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** Primeiro dia do mês e primeiro dia do mês seguinte. */
export function monthOf(day: string): { start: string; end: string } {
  const start = `${day.slice(0, 7)}-01`;
  return { start, end: `${addDays(start, 31).slice(0, 7)}-01` };
}

export function formatDay(day: string): string {
  const [year, month, date] = day.split("-");
  return year === today().slice(0, 4) ? `${date}/${month}` : `${date}/${month}/${year}`;
}

const timeInBrazil = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", timeStyle: "short" });

/** Dia e hora de algo que já aconteceu: "hoje, 09:12", "ontem, 16:40" ou "03/12, 10:05". */
export function formatMoment(moment: Date, now = new Date()): string {
  const day = today(moment);
  const label = day === today(now) ? "hoje" : day === addDays(today(now), -1) ? "ontem" : formatDay(day);
  return `${label}, ${timeInBrazil.format(moment)}`;
}

export type Due = { text: string; tone: "late" | "soon" | "normal" };

export function describeDue(day: string, now = today()): Due {
  if (day < now) return { text: `Atrasado · ${formatDay(day)}`, tone: "late" };
  if (day === now) return { text: "Hoje", tone: "soon" };
  if (day === addDays(now, 1)) return { text: "Amanhã", tone: "soon" };
  return { text: formatDay(day), tone: "normal" };
}

export const dueColor = { late: "text-red-700", soon: "text-amber-700", normal: "text-muted" } as const;
