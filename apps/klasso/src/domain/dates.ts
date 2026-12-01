// Datas de calendário como texto 'AAAA-MM-DD' (sem hora nem fuso). O dia de uma matrícula é calculado
// no banco em America/Sao_Paulo; aqui só lidamos com datas civis.

export type ISODate = string;

const RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertISODate(d: string): asserts d is ISODate {
  if (!RE.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) throw new Error(`data inválida: ${d}`);
}

export function addDays(d: ISODate, n: number): ISODate {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado */
export function weekday(d: ISODate): number {
  return new Date(`${d}T00:00:00Z`).getUTCDay();
}

/** Segunda-feira da semana da data (semana de segunda a domingo). */
export function weekStart(d: ISODate): ISODate {
  const w = weekday(d);
  return addDays(d, w === 0 ? -6 : 1 - w);
}

export function monthDays(month: string): ISODate[] {
  // month = 'AAAA-MM'
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error(`mês inválido: ${month}`);
  const out: ISODate[] = [];
  let d = `${month}-01`;
  while (d.startsWith(month)) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

/** Data de hoje em America/Sao_Paulo. */
export function todaySP(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
