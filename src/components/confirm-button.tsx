"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/lib/action-state";
import { Feedback } from "./action-form";

/** Botão que pede um segundo clique antes de agir. */
export function ConfirmButton(props: {
  action: () => Promise<ActionState | void>;
  label: string;
  confirmLabel: string;
  small?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();
  const size = props.small ? "min-h-8 px-3 text-xs" : "";

  if (!asking) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`btn ${size}`} onClick={() => setAsking(true)}>{props.label}</button>
        <Feedback state={state} />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={`btn border-red-700 text-red-700 ${size}`}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await props.action();
            setState(result ?? {});
            setAsking(false);
          })
        }
      >
        {pending ? "Aguarde…" : props.confirmLabel}
      </button>
      <button type="button" className={`btn ${size}`} disabled={pending} onClick={() => setAsking(false)}>Voltar</button>
    </div>
  );
}
