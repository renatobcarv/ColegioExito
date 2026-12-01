import { describe, expect, it } from 'vitest';
import { type ContractSnapshot, formatBRL, parseBRL, summarize } from './finance';

const tecnico24: ContractSnapshot = { kind: 'tecnico', enrollmentFeeCents: 29900, monthlyFeeCents: 33900, installments: 24, commissionCents: 10000 };
const rapido: ContractSnapshot = { kind: 'rapido', enrollmentFeeCents: 12900, monthlyFeeCents: 0, installments: 0, commissionCents: 3000 };

describe('cenário de referência', () => {
  it('10 técnicos/24 parcelas + 20 rápidos', () => {
    const s = summarize([...Array(10).fill(tecnico24), ...Array(20).fill(rapido)]);
    expect(s.count).toBe(30);
    expect(s.initialCents).toBe(557000); // R$ 5.570
    expect(s.monthlyNewCents).toBe(339000); // R$ 3.390/mês
    expect(s.contractedCents).toBe(8693000); // R$ 86.930
    expect(s.commissionCents).toBe(160000); // R$ 1.600
    expect(formatBRL(s.initialCents).replace(/\s/g, ' ')).toBe('R$ 5.570,00');
  });

  it('a quantidade de parcelas vem do contrato, não é presumida', () => {
    const t12 = { ...tecnico24, installments: 12 };
    expect(summarize([t12]).contractedCents).toBe(29900 + 33900 * 12);
  });

  it('recusa valores não inteiros ou negativos e curso rápido com mensalidade', () => {
    expect(() => summarize([{ ...rapido, enrollmentFeeCents: 129.5 }])).toThrow();
    expect(() => summarize([{ ...rapido, monthlyFeeCents: 100 }])).toThrow();
    expect(() => summarize([{ ...tecnico24, installments: -1 }])).toThrow();
  });
});

describe('moeda', () => {
  it.each([
    ['R$ 299,00', 29900], ['339', 33900], ['1.234,56', 123456], ['12.5', 1250], ['0,99', 99],
  ])('parseBRL(%s) = %i', (t, c) => expect(parseBRL(t)).toBe(c));
  it('recusa texto inválido', () => expect(() => parseBRL('abc')).toThrow());
});
