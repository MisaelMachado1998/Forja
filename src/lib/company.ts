export const companyColors = [
  { value: "#4338CA", label: "Índigo" },
  { value: "#0F766E", label: "Verde-azulado" },
  { value: "#B45309", label: "Âmbar" },
  { value: "#BE123C", label: "Vermelho" },
  { value: "#0369A1", label: "Azul" },
  { value: "#6D28D9", label: "Roxo" },
] as const;

export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  // "nova" é a rota de cadastro.
  return !slug || slug === "nova" ? `empresa-${slug || "1"}` : slug;
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words[0]!.charAt(0) + words.at(-1)!.charAt(0) : name.trim().slice(0, 2);
  return letters.toUpperCase();
}
