// O que cada papel pode fazer. Para mudar uma permissão, mude aqui.
//
// As mesmas regras valem no banco (drizzle/0001_isolamento.sql e
// 0003_isolamento_modulos.sql), então mude lá também, em uma migração nova.
import type { companyModule, memberRole } from "@/db/schema";

export type Role = (typeof memberRole.enumValues)[number];
export type Module = (typeof companyModule.enumValues)[number];

export type Permission =
  | "companies:manage" // criar, editar e arquivar empresas
  | "people:manage" // convidar, mudar papel e liberar empresas
  | "tasks:view"
  | "tasks:edit" // criar, editar e mover cards
  | "finance:view"
  | "finance:edit" // cadastrar e editar lançamentos
  | "finance:consolidated"; // totais somando todas as empresas

const permissions: Record<Role, readonly Permission[]> = {
  owner: [
    "companies:manage",
    "people:manage",
    "tasks:view",
    "tasks:edit",
    "finance:view",
    "finance:edit",
    "finance:consolidated",
  ],
  finance: ["finance:view", "finance:edit"],
  employee: ["tasks:view"],
};

export const can = (role: Role, permission: Permission) => permissions[role].includes(permission);

export const roleInfo: Record<Role, { label: string; description: string }> = {
  owner: { label: "Dono", description: "Acesso total a todas as empresas, inclusive pessoas e permissões." },
  finance: { label: "Financeiro", description: "Vê e atualiza só o financeiro das empresas liberadas." },
  employee: { label: "Funcionário", description: "Vê só as tarefas das empresas liberadas, sem alterar." },
};

export const moduleInfo: Record<Module, { label: string; description: string; permission: Permission; path: string }> = {
  tasks: { label: "Tarefas", description: "Quadro com colunas e cards.", permission: "tasks:view", path: "tarefas" },
  finance: {
    label: "Financeiro",
    description: "Lançamentos e contas a pagar e a receber.",
    permission: "finance:view",
    path: "financeiro",
  },
};

/** Módulos ligados na empresa que este papel pode abrir. */
export const visibleModules = (role: Role, modules: readonly Module[]) =>
  modules.filter((m) => can(role, moduleInfo[m].permission));
