import { companyColors } from "@/lib/company";
import { moduleInfo, type Module } from "@/lib/permissions";

type Values = { name: string; segment: string; color: string; modules: Module[] };

export function CompanyFields({ values }: { values?: Values }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="label">Nome</span>
          <input name="name" required maxLength={80} defaultValue={values?.name} className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Segmento (opcional)</span>
          <input name="segment" maxLength={80} defaultValue={values?.segment} className="field" />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Cor</legend>
        <div className="flex flex-wrap gap-2">
          {companyColors.map((c, i) => (
            <input
              key={c.value}
              type="radio"
              name="color"
              value={c.value}
              aria-label={c.label}
              title={c.label}
              defaultChecked={values ? values.color === c.value : i === 0}
              className="size-9 cursor-pointer appearance-none rounded-full border-4 border-white ring-1 ring-field checked:ring-2 checked:ring-ink"
              style={{ backgroundColor: c.value }}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label mb-1">O que esta empresa usa</legend>
        {(Object.keys(moduleInfo) as Module[]).map((m) => (
          <label key={m} className="flex cursor-pointer items-start gap-3 border-b border-line py-3 last:border-0">
            <input type="checkbox" name="modules" value={m} defaultChecked={values?.modules.includes(m)} className="mt-0.5 size-4 accent-brand" />
            <span>
              <span className="block font-semibold">{moduleInfo[m].label}</span>
              <span className="text-muted">{moduleInfo[m].description}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </>
  );
}
