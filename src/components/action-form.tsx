"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/action-state";

type Props = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  submitLabel: string;
  /** Limpa os campos depois de salvar, para cadastrar o próximo. */
  clearOnSuccess?: boolean;
  /** Botão sem destaque, para ações repetidas em uma lista. */
  quiet?: boolean;
  className?: string;
  children: React.ReactNode;
};

export function ActionForm({ action, submitLabel, clearOnSuccess, quiet, className = "", children }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clearOnSuccess && state.ok) form.current?.reset();
  }, [clearOnSuccess, state]);

  return (
    <form
      ref={form}
      className={`flex flex-col gap-5 ${className}`}
      // Com `action={dispatch}` o React limpa os campos até quando dá erro.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className={quiet ? "btn" : "btn btn-primary"} disabled={pending}>
          {pending ? "Aguarde…" : submitLabel}
        </button>
        <Feedback state={state} />
      </div>
      {state.link && <CopyLink link={state.link} />}
    </form>
  );
}

export function Feedback({ state }: { state: ActionState }) {
  return (
    <p role="status" className={state.error ? "text-red-700" : "text-emerald-700"}>
      {state.error ?? state.ok}
    </p>
  );
}

function CopyLink({ link }: { link: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">Link do convite, caso queira mandar por outro meio. Vale 7 dias e não aparece de novo.</span>
      <input className="field font-mono text-xs" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
    </label>
  );
}
