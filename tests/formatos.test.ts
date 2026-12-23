import { expect, it } from "vitest";
import { addDays, describeDue, formatMoment, monthOf, today } from "@/lib/dates";
import { moneyInput, parseMoney } from "@/lib/money";

it("lê valores digitados em reais", () => {
  expect(parseMoney("1.234,56")).toBe(123456);
  expect(parseMoney("R$ 1.234")).toBe(123400);
  expect(parseMoney("1234,5")).toBe(123450);
  expect(parseMoney("-50")).toBe(-5000);
  expect(parseMoney("0,29")).toBe(29);
});

it("recusa valores ambíguos em vez de adivinhar", () => {
  for (const text of ["", "abc", "12.34", "1,234.56", "1,2,3", "10,999"]) expect(parseMoney(text)).toBeNull();
});

it("o valor formatado para edição volta igual", () => {
  for (const cents of [1, 29, 123456, -5000]) expect(parseMoney(moneyInput(cents))).toBe(cents);
});

it("o dia vira à meia-noite do Brasil, não de Londres", () => {
  expect(today(new Date("2026-12-23T01:00:00Z"))).toBe("2026-12-22");
});

it("calcula mês e prazos", () => {
  expect(monthOf("2026-12-22")).toEqual({ start: "2026-12-01", end: "2027-01-01" });
  expect(monthOf("2027-02-10")).toEqual({ start: "2027-02-01", end: "2027-03-01" });
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(describeDue("2026-12-21", "2026-12-22").tone).toBe("late");
  expect(describeDue("2026-12-22", "2026-12-22").text).toBe("Hoje");
});

it("mostra quando o comentário foi feito, no horário do Brasil", () => {
  const now = new Date("2026-12-22T15:00:00Z");
  expect(formatMoment(new Date("2026-12-22T12:12:00Z"), now)).toBe("hoje, 09:12");
  expect(formatMoment(new Date("2026-12-22T02:30:00Z"), now)).toBe("ontem, 23:30");
  expect(formatMoment(new Date("2020-03-02T15:00:00Z"), now)).toBe("02/03/2020, 12:00");
});
