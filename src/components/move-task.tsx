"use client";

import { taskColumns, type TaskStatus } from "@/lib/task-status";

export function MoveTask(props: { title: string; status: TaskStatus; action: (form: FormData) => Promise<void> }) {
  return (
    <form action={props.action}>
      <select
        // Recria o campo quando o card muda de coluna.
        key={props.status}
        name="status"
        aria-label={`Mover “${props.title}”`}
        defaultValue={props.status}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="field min-h-9 text-[13px]"
      >
        {taskColumns.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}
      </select>
    </form>
  );
}
