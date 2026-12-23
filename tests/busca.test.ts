import { expect, it } from "vitest";
import { searchByName } from "@/lib/search";

const companies = ["Atlas Imóveis", "Gelabox", "Monóculo"].map((name) => ({ name }));
const search = (query: string) => searchByName(companies, query).map((c) => c.name);

it("busca empresas sem ligar para acentos, maiúsculas ou ordem das palavras", () => {
  expect(search("monoculo")).toEqual(["Monóculo"]);
  expect(search("GELA")).toEqual(["Gelabox"]);
  expect(search("imoveis atlas")).toEqual(["Atlas Imóveis"]);
  expect(search("xyz")).toEqual([]);
});

it("sem texto, mostra todas", () => {
  expect(search("  ")).toHaveLength(3);
});
