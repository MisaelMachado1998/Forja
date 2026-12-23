import { z } from "zod";

// A Gelabox manda reais com centavos (1234.56); aqui tudo é em centavos.
const reais = z.number().transform((value) => Math.round(value * 100));

/** Resposta de GET /api/integracao/forja/financeiro, na vendas-api da Gelabox. */
export const gelaboxResponse = z
  .object({
    saldo: reais,
    entradasMes: reais,
    saidasMes: reais,
    aPagar: reais,
    aPagarQuantidade: z.int(),
    aPagarAtrasadas: z.int(),
    aReceber: reais,
    contas: z.array(z.object({ descricao: z.string(), categoria: z.string(), vencimento: z.iso.date(), valor: reais })),
  })
  .transform((r) => ({
    balance: r.saldo,
    monthIn: r.entradasMes,
    monthOut: r.saidasMes,
    toPay: r.aPagar,
    toPayCount: r.aPagarQuantidade,
    latePayCount: r.aPagarAtrasadas,
    toReceive: r.aReceber,
    bills: r.contas.map((c) => ({
      description: c.descricao,
      category: c.categoria,
      dueDate: c.vencimento,
      amountCents: c.valor,
    })),
  }));

export type GelaboxSnapshot = z.output<typeof gelaboxResponse>;
