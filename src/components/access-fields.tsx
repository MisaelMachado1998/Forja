"use client";

import { useState } from "react";
import { roleInfo, type Role } from "@/lib/permissions";

type Props = {
  companies: { id: string; name: string }[];
  role?: Role;
  companyIds?: string[];
};

export function AccessFields({ companies, role: initialRole = "employee", companyIds = [] }: Props) {
  const [role, setRole] = useState<Role>(initialRole);
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="label">Papel</span>
        <select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)} className="field">
          {(Object.keys(roleInfo) as Role[]).map((r) => (
            <option key={r} value={r}>{roleInfo[r].label}</option>
          ))}
        </select>
        <span className="text-[13px] text-muted">{roleInfo[role].description}</span>
      </label>
      {role !== "owner" && (
        <fieldset>
          <legend className="label mb-2">Empresas liberadas</legend>
          {companies.length === 0 && <p className="text-muted">Nenhuma empresa cadastrada ainda.</p>}
          <div className="flex flex-wrap gap-2">
            {companies.map((c) => (
              <label key={c.id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-field px-3 has-checked:border-brand has-checked:bg-brand-soft">
                <input type="checkbox" name="companyIds" value={c.id} defaultChecked={companyIds.includes(c.id)} className="size-4 accent-brand" />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </>
  );
}
