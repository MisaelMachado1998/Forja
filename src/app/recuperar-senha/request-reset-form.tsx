"use client";

import { ActionForm } from "@/components/action-form";
import type { ActionState } from "@/lib/action-state";
import { authClient } from "@/lib/auth-client";

export function RequestResetForm() {
  // Pelo navegador, como no login, porque é na API que vale o limite de tentativas.
  async function requestReset(_: ActionState, form: FormData): Promise<ActionState> {
    const { error } = await authClient.requestPasswordReset({ email: String(form.get("email")).trim() });
    if (error?.status === 429) return { error: "Muitos pedidos. Espere um minuto e tente de novo." };
    if (error) return { error: "Não foi possível pedir o link agora. Tente de novo." };
    // A mesma resposta com ou sem conta, para não revelar quem usa o app.
    return { ok: "Se este e-mail tiver uma conta, o link chega em instantes. Ele vale 1 hora. Confira também o spam." };
  }

  return (
    <ActionForm action={requestReset} submitLabel="Enviar link">
      <label className="flex flex-col gap-1.5">
        <span className="label">E-mail</span>
        <input name="email" type="email" autoComplete="username" required className="field" />
      </label>
    </ActionForm>
  );
}
