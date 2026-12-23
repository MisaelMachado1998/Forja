"use client";

import { startTransition, useOptimistic } from "react";

type Props = {
  label: string;
  done: boolean;
  /** Sem isto, o item é só leitura. */
  edit?: { set: (done: boolean) => Promise<void>; remove: () => Promise<void> };
};

export function ChecklistItem({ label, done, edit }: Props) {
  // Mostra a marcação na hora. Se o servidor recusar, volta ao valor salvo.
  const [checked, setChecked] = useOptimistic(done);

  return (
    <li className="flex items-center gap-2">
      <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5">
        <input
          type="checkbox"
          className="size-[18px] shrink-0 accent-emerald-600"
          checked={checked}
          disabled={!edit}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            startTransition(async () => {
              setChecked(next);
              await edit?.set(next);
            });
          }}
        />
        <span className={`min-w-0 break-words ${checked ? "text-muted line-through" : ""}`}>{label}</span>
      </label>
      {edit && (
        <button
          type="button"
          aria-label={`Remover “${label}”`}
          className="size-10 shrink-0 rounded-lg text-lg text-muted hover:bg-canvas"
          onClick={() => startTransition(edit.remove)}
        >
          ×
        </button>
      )}
    </li>
  );
}
