"use client";

import { ActionForm } from "@/components/action-form";
import type { ActionState } from "@/lib/action-state";
import { authClient } from "@/lib/auth-client";

export function LoginForm({ next }: { next: string }) {
  // Chama a API de login pelo navegador porque é nela que vale o limite de tentativas.
  async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
    const { error } = await authClient.signIn.email({
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
    });
    if (!error) {
      window.location.assign(next);
      return {};
    }
    if (error.status === 401) return { error: "E-mail ou senha incorretos." };
    if (error.status === 429) return { error: "Muitas tentativas. Espere um pouco e tente de novo." };
    return { error: "Não foi possível entrar agora. Tente de novo." };
  }

  return (
    <ActionForm action={signIn} submitLabel="Entrar">
      <label className="flex flex-col gap-1.5">
        <span className="label">E-mail</span>
        <input name="email" type="email" autoComplete="username" required className="field" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Senha</span>
        <input name="password" type="password" autoComplete="current-password" required className="field" />
      </label>
    </ActionForm>
  );
}
