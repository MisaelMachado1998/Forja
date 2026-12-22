import { taskColumns, type TaskStatus } from "@/lib/task-status";

type Person = { id: string; name: string };
type Values = {
  title: string;
  description: string;
  status: TaskStatus;
  assigneeId: string | null;
  assignee: string | null;
  dueDate: string | null;
};

export function TaskFields({ people, values }: { people: Person[]; values?: Values }) {
  // Mantém o responsável atual na lista mesmo que ele tenha perdido o acesso.
  const current = values?.assigneeId;
  const options =
    current && !people.some((p) => p.id === current)
      ? [...people, { id: current, name: `${values.assignee} (sem acesso)` }]
      : people;
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="label">Título</span>
        <input name="title" required maxLength={160} defaultValue={values?.title} className="field" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Descrição (opcional)</span>
        <textarea name="description" rows={4} maxLength={5000} defaultValue={values?.description} className="field py-2" />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5">
          <span className="label">Coluna</span>
          <select name="status" defaultValue={values?.status ?? "todo"} className="field">
            {taskColumns.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Responsável</span>
          <select name="assigneeId" defaultValue={current ?? ""} className="field">
            <option value="">Ninguém</option>
            {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Prazo (opcional)</span>
          <input name="dueDate" type="date" defaultValue={values?.dueDate ?? ""} className="field" />
        </label>
      </div>
    </>
  );
}
