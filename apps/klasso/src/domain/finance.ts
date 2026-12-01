// Cálculos financeiros do Klasso, sempre em centavos (inteiros).
// Cada matrícula carrega o SNAPSHOT da oferta no momento do contrato: mudar o preço da oferta depois
// não altera contratos anteriores. Nada aqui presume quantidade de parcelas: ela vem do contrato.

export type ProductKind = 'tecnico' | 'rapido';

export type ContractSnapshot = {
  kind: ProductKind;
  /** valor da matrícula / do curso rápido, em centavos */
  enrollmentFeeCents: number;
  /** mensalidade em centavos (0 para curso rápido) */
  monthlyFeeCents: number;
  /** quantidade de mensalidades contratadas (0 para curso rápido) */
  installments: number;
  /** comissão de referência do responsável principal, em centavos */
  commissionCents: number;
};

function cents(n: number, campo: string) {
  if (!Number.isInteger(n) || n < 0) throw new Error(`${campo} inválido: ${n} (centavos inteiros ≥ 0)`);
  return n;
}

export function validateSnapshot(s: ContractSnapshot): ContractSnapshot {
  cents(s.enrollmentFeeCents, 'valor da matrícula');
  cents(s.monthlyFeeCents, 'mensalidade');
  cents(s.commissionCents, 'comissão');
  if (!Number.isInteger(s.installments) || s.installments < 0) throw new Error(`parcelas inválidas: ${s.installments}`);
  if (s.kind === 'rapido' && (s.monthlyFeeCents !== 0 || s.installments !== 0)) {
    throw new Error('curso rápido não tem mensalidade');
  }
  return s;
}

export type RevenueSummary = {
  count: number;
  /** receita inicial prevista: matrículas + cursos rápidos */
  initialCents: number;
  /** novas mensalidades previstas por mês */
  monthlyNewCents: number;
  /** total contratado: inicial + mensalidade × parcelas */
  contractedCents: number;
  /** comissões de referência */
  commissionCents: number;
};

export function summarize(contracts: ContractSnapshot[]): RevenueSummary {
  return contracts.map(validateSnapshot).reduce<RevenueSummary>(
    (acc, c) => ({
      count: acc.count + 1,
      initialCents: acc.initialCents + c.enrollmentFeeCents,
      monthlyNewCents: acc.monthlyNewCents + c.monthlyFeeCents,
      contractedCents: acc.contractedCents + c.enrollmentFeeCents + c.monthlyFeeCents * c.installments,
      commissionCents: acc.commissionCents + c.commissionCents,
    }),
    { count: 0, initialCents: 0, monthlyNewCents: 0, contractedCents: 0, commissionCents: 0 },
  );
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatBRL = (centavos: number) => brl.format(centavos / 100);

/** Converte "R$ 1.234,56" / "1234,56" / "1234.56" em centavos. */
export function parseBRL(texto: string): number {
  const limpo = texto.replace(/[R$\s]/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(limpo)) throw new Error(`valor inválido: ${texto}`);
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  return Math.round(Number(normal) * 100);
}
