import type { Metadata } from "next";
import { AccessFields } from "@/components/access-fields";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { roleInfo } from "@/lib/permissions";
import { listCompanies, listPeople } from "@/lib/queries";
import { requirePermission } from "@/lib/session";
import { cancelInvitation, invitePerson, removeMember, resendInvitation, updateMember } from "../actions";

export const metadata: Metadata = { title: "Pessoas e permissões" };

const formatDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function PeoplePage() {
  const me = await requirePermission("people:manage");
  const { members, pending } = await listPeople();
  const companies = (await listCompanies()).map(({ id, name }) => ({ id, name }));

  const summary = (m: (typeof members)[number]) => {
    if (m.role === "owner") return "Todas as empresas";
    const names = companies.filter((c) => m.companyIds.includes(c.id)).map((c) => c.name);
    return names.join(", ") || "Nenhuma empresa liberada";
  };

  return (
    <>
      <h1 className="title">Pessoas e permissões</h1>

      <section className="card divide-y divide-line">
        {members.map((m) => (
          <details key={m.userId} className="group px-5">
            <summary className="grid min-h-16 list-none grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[1fr_1fr_6.5rem_3.5rem] [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block font-semibold">{m.name}{m.userId === me.userId && " (você)"}</span>
                <span className="block text-[13px] break-all text-muted">{m.email}</span>
              </span>
              <span className="col-start-1 text-muted sm:col-start-auto">{summary(m)}</span>
              <span className="pill col-start-2 row-start-1 justify-self-end sm:col-start-auto sm:row-start-auto sm:justify-self-start">{roleInfo[m.role].label}</span>
              <span className="justify-self-end font-medium text-brand group-open:hidden">Editar</span>
              <span className="hidden justify-self-end font-medium text-brand group-open:inline">Fechar</span>
            </summary>
            <div className="flex flex-col gap-5 border-t border-line py-5">
              <ActionForm action={updateMember.bind(null, m.userId)} submitLabel="Salvar permissões">
                <AccessFields companies={companies} role={m.role} companyIds={m.companyIds} />
              </ActionForm>
              <ConfirmButton
                action={removeMember.bind(null, m.userId)}
                label="Remover do grupo"
                confirmLabel={`Remover ${m.name}`}
              />
            </div>
          </details>
        ))}
      </section>

      <section className="card flex flex-col gap-4 p-6">
        <h2 className="text-base font-semibold">Convidar pessoa</h2>
        <ActionForm action={invitePerson} submitLabel="Convidar">
          <label className="flex flex-col gap-1.5">
            <span className="label">E-mail</span>
            <input name="email" type="email" required className="field" />
          </label>
          <AccessFields companies={companies} />
        </ActionForm>
      </section>

      {pending.length > 0 && (
        <section className="card p-6">
          <h2 className="text-base font-semibold">Convites pendentes</h2>
          <ul className="mt-2 divide-y divide-line">
            {pending.map((i) => (
              // Reenviar troca o id. A chave pelo e-mail mantém o aviso e o link na tela.
              <li key={i.email} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block break-all">{i.email}</span>
                  <span className="text-[13px] text-muted">
                    {i.expiresAt < new Date() ? "Venceu em" : "Vale até"} {formatDate.format(i.expiresAt)}
                  </span>
                </span>
                <span className="pill">{roleInfo[i.role].label}</span>
                <form action={cancelInvitation.bind(null, i.id)}>
                  <button className="btn">Cancelar convite</button>
                </form>
                <ActionForm action={resendInvitation.bind(null, i.id)} submitLabel="Reenviar" quiet>{null}</ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
