const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatMoney = (cents: number) => brl.format(cents / 100);

/** Centavos no formato de digitação: 123456 vira "1234,56". */
export const moneyInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Lê "1.234,56", "1234,5" ou "R$ 1.234". Devolve centavos, ou null se não entender. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/R\$|\s/g, "");
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean.replace(/\./g, "").replace(",", ".")) * 100);
  return cents <= 99_999_999_999 && cents >= -99_999_999_999 ? cents : null;
}
