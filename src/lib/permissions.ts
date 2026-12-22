// O que cada papel pode fazer. Para mudar uma permissão, mude aqui.
//
// Quem enxerga qual empresa também é garantido no banco (drizzle/0001_isolamento.sql):
// se o papel "owner" deixar de ser o único que gerencia, mude lá também.
import type { companyModule, memberRole } from "@/db/schema";

export type Role = (typeof memberRole.enumValues)[number];
export type Module = (typeof companyModule.enumValues)[number];

export type Permission =
  | "companies:manage" // criar, editar e arquivar empresas
  | "people:manage" // convidar, mudar papel e liberar empresas
  | "tasks:view"
  | "finance:view";

const permissions: Record<Role, readonly Permission[]> = {
  owner: ["companies:manage", "people:manage", "tasks:view", "finance:view"],
  finance: ["finance:view"],
  employee: ["tasks:view"],
};

export const can = (role: Role, permission: Permission) => permissions[role].includes(permission);

export const roleInfo: Record<Role, { label: string; description: string }> = {
  owner: { label: "Dono", description: "Acesso total a todas as empresas, inclusive pessoas e permissões." },
  finance: { label: "Financeiro", description: "Só o financeiro das empresas liberadas." },
  employee: { label: "Funcionário", description: "Só as tarefas das empresas liberadas." },
};

export const moduleInfo: Record<Module, { label: string; description: string; permission: Permission }> = {
  tasks: { label: "Tarefas", description: "Quadros com colunas e cards.", permission: "tasks:view" },
  finance: {
    label: "Financeiro",
    description: "Lançamentos e contas a pagar e a receber.",
    permission: "finance:view",
  },
};

/** Módulos ligados na empresa que este papel pode abrir. */
export const visibleModules = (role: Role, modules: readonly Module[]) =>
  modules.filter((m) => can(role, moduleInfo[m].permission));
