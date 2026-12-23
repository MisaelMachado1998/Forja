/** Sem acentos nem maiúsculas, para "monoculo" achar "Monóculo". */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function searchByName<T extends { name: string }>(items: T[], query: string): T[] {
  const words = normalize(query).split(/\s+/);
  return items.filter((item) => {
    const name = normalize(item.name);
    return words.every((word) => name.includes(word));
  });
}
