"use client";

import { useState } from "react";
import { CompanyPicker } from "@/components/company-picker";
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
      {role !== "owner" &&
        (companies.length > 0 ? (
          <CompanyPicker companies={companies} initialIds={companyIds} />
        ) : (
          <p className="text-muted">Nenhuma empresa cadastrada ainda.</p>
        ))}
    </>
  );
}
