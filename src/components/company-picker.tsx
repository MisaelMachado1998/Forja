"use client";

import { useId, useState } from "react";
import { searchByName } from "@/lib/search";

const MAX_OPTIONS = 10;

type Props = {
  companies: { id: string; name: string }[];
  initialIds: string[];
};

/** Busca com seleção múltipla. Cada empresa escolhida vai no formulário como `companyIds`. */
export function CompanyPicker({ companies, initialIds }: Props) {
  const id = useId();
  const [selectedIds, setSelectedIds] = useState(initialIds);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selected = companies.filter((c) => selectedIds.includes(c.id));
  const matches = searchByName(companies, query);
  const options = matches.slice(0, MAX_OPTIONS);
  const activeOption = open ? options[active] : undefined;

  const toggle = (companyId: string) =>
    setSelectedIds((ids) => (ids.includes(companyId) ? ids.filter((i) => i !== companyId) : [...ids, companyId]));

  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (options.length) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((active + step + options.length) % options.length);
      }
    } else if (event.key === "Enter") {
      // Enter na busca escolhe a empresa, sem enviar o formulário.
      event.preventDefault();
      if (activeOption) toggle(activeOption.id);
    } else if (event.key === "Escape") {
      close();
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="label">Empresas liberadas</label>
      {selected.map((c) => (
        <input key={c.id} type="hidden" name="companyIds" value={c.id} />
      ))}
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={activeOption && `${id}-${activeOption.id}`}
          autoComplete="off"
          placeholder="Buscar empresa…"
          className="field"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onKeyDown={onKeyDown}
        />
        {open && (
          // Sem o preventDefault, o clique tiraria o foco da busca e fecharia a lista.
          <div
            onMouseDown={(e) => e.preventDefault()}
            className="absolute inset-x-0 top-full z-10 mt-1 rounded-lg border border-field bg-white p-1 shadow-lg"
          >
            <ul id={`${id}-list`} role="listbox" aria-label="Empresas" aria-multiselectable>
              {options.map((c, index) => {
                const checked = selectedIds.includes(c.id);
                return (
                  <li
                    key={c.id}
                    id={`${id}-${c.id}`}
                    role="option"
                    aria-selected={checked}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => toggle(c.id)}
                    className={`flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-3 ${index === active ? "bg-canvas" : ""} ${checked ? "font-medium text-brand" : ""}`}
                  >
                    <span className="min-w-0 break-words">{c.name}</span>
                    {checked && <span aria-hidden>✓</span>}
                  </li>
                );
              })}
            </ul>
            <p role="status" className="px-3 text-[13px] text-muted not-empty:py-2">
              {matches.length === 0
                ? "Nenhuma empresa encontrada."
                : matches.length > MAX_OPTIONS &&
                  `Mostrando ${MAX_OPTIONS} de ${matches.length}. Digite para achar as outras.`}
            </p>
          </div>
        )}
      </div>
      {selected.length === 0 ? (
        <p className="text-[13px] text-muted">Nenhuma empresa selecionada.</p>
      ) : (
        <ul aria-label="Empresas selecionadas" className="flex flex-wrap gap-2">
          {selected.map((c) => (
            <li key={c.id} className="flex min-h-8 items-center rounded-lg bg-brand-soft pl-3 font-medium text-indigo-800">
              <span className="min-w-0 break-words">{c.name}</span>
              <button type="button" aria-label={`Remover ${c.name}`} onClick={() => toggle(c.id)} className="min-h-8 px-3 text-base">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
