import type { taskStatus } from "@/db/schema";

export type TaskStatus = (typeof taskStatus.enumValues)[number];

export const taskColumns: { status: TaskStatus; label: string; dot: string }[] = [
  { status: "todo", label: "A fazer", dot: "bg-slate-400" },
  { status: "doing", label: "Em andamento", dot: "bg-blue-600" },
  { status: "review", label: "Em revisão", dot: "bg-amber-600" },
  { status: "done", label: "Concluído", dot: "bg-emerald-600" },
];

export const statusLabel = (status: TaskStatus) => taskColumns.find((c) => c.status === status)!.label;
