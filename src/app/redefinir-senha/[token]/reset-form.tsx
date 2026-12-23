"use client";

import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import type { ActionState } from "@/lib/action-state";
import { authClient } from "@/lib/auth-client";

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();

  async function reset(_: ActionState, form: FormData): Promise<ActionState> {
    const newPassword = String(form.get("password"));
    if (newPassword !== form.get("confirmation")) return { error: "As senhas não são iguais." };

    const { error } = await authClient.resetPassword({ newPassword, token });
    if (!error) {
      router.push("/entrar?senha=nova");
      return {};
    }
    if (error.code === "INVALID_TOKEN") return { error: "O link venceu ou já foi usado. Peça um novo." };
    if (error.status === 429) return { error: "Muitas tentativas. Espere um pouco e tente de novo." };
    return { error: "Não foi possível salvar a senha agora. Tente de novo." };
  }

  return (
    <ActionForm action={reset} submitLabel="Salvar nova senha">
      <label className="flex flex-col gap-1.5">
        <span className="label">Nova senha (mínimo de 10 caracteres)</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} className="field" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Repita a nova senha</span>
        <input name="confirmation" type="password" autoComplete="new-password" required minLength={10} maxLength={128} className="field" />
      </label>
    </ActionForm>
  );
}
