import { moneyInput } from "@/lib/money";

type Values = { kind: "income" | "expense"; description: string; category: string; amountCents: number; dueDate: string };

export function EntryFields({ values, defaultDueDate }: { values?: Values; defaultDueDate?: string }) {
  return (
    <>
      <fieldset className="flex gap-2">
        <legend className="label mb-2">Tipo</legend>
        {([["expense", "Saída"], ["income", "Entrada"]] as const).map(([value, label]) => (
          <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-field px-3 has-checked:border-brand has-checked:bg-brand-soft">
            <input type="radio" name="kind" value={value} defaultChecked={(values?.kind ?? "expense") === value} className="accent-brand" />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="label">Descrição</span>
          <input name="description" required maxLength={120} defaultValue={values?.description} className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Categoria (opcional)</span>
          <input name="category" maxLength={60} defaultValue={values?.category} className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Valor em reais</span>
          <input name="amount" required inputMode="decimal" placeholder="1.234,56" defaultValue={values && moneyInput(values.amountCents)} className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Vencimento</span>
          <input name="dueDate" type="date" required defaultValue={values?.dueDate ?? defaultDueDate} className="field" />
        </label>
      </div>
    </>
  );
}
