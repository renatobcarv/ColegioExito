// Motor de metas do Klasso.
// - A meta mensal é a referência; semanas e dias são desdobramentos inteiros.
// - Distribuição por dia útil disponível: cota do dia i = piso(M·i/N) − piso(M·(i−1)/N).
//   A soma das cotas é sempre exatamente M, e nenhum dia difere de outro em mais de 1.
// - Ritmo necessário = máximo(0, meta − confirmadas) / dias disponíveis restantes (hoje incluso).
//   Com zero dias restantes não há divisão: o ritmo é null e o status diz o porquê.
// - Só matrículas CONFIRMADAS entram aqui. Pendentes não contam.
import { type ISODate, assertISODate, weekStart } from './dates';

export type DailyQuota = { date: ISODate; quota: number };
export type WeeklyQuota = { weekStart: ISODate; from: ISODate; to: ISODate; days: number; quota: number };

function checkTarget(target: number) {
  if (!Number.isInteger(target) || target < 0) throw new Error(`meta inválida: ${target} (precisa ser inteiro ≥ 0)`);
}

function uniqueSorted(days: ISODate[]): ISODate[] {
  days.forEach((d) => assertISODate(d));
  return [...new Set(days)].sort();
}

/** Distribui uma meta inteira pelos dias informados (já filtrados como disponíveis). */
export function distribute(target: number, availableDays: ISODate[]): DailyQuota[] {
  checkTarget(target);
  const days = uniqueSorted(availableDays);
  const n = days.length;
  if (n === 0) return [];
  return days.map((date, idx) => {
    const i = idx + 1;
    return { date, quota: Math.floor((target * i) / n) - Math.floor((target * (i - 1)) / n) };
  });
}

/** Agrupa cotas diárias em semanas de segunda a domingo, inclusive semanas parciais do começo e do fim do mês. */
export function weekly(daily: DailyQuota[]): WeeklyQuota[] {
  const map = new Map<ISODate, WeeklyQuota>();
  for (const d of [...daily].sort((a, b) => a.date.localeCompare(b.date))) {
    const ws = weekStart(d.date);
    const w = map.get(ws);
    if (w) {
      w.to = d.date;
      w.days += 1;
      w.quota += d.quota;
    } else {
      map.set(ws, { weekStart: ws, from: d.date, to: d.date, days: 1, quota: d.quota });
    }
  }
  return [...map.values()];
}

export type GoalStatus = 'sem_meta' | 'em_andamento' | 'atingida' | 'superada' | 'sem_dias_restantes';

export type ProgressInput = {
  /** meta mensal (inteiro ≥ 0) */
  target: number;
  /** dias disponíveis do colaborador no mês (sem folgas, feriados e ausências) */
  availableDays: ISODate[];
  /** confirmadas por dia (America/Sao_Paulo); só confirmadas */
  confirmedByDay: Record<ISODate, number>;
  /** hoje (America/Sao_Paulo). Dias anteriores já passaram; hoje ainda conta como dia disponível. */
  today: ISODate;
};

export type Progress = {
  target: number;
  confirmed: number;
  remaining: number;
  /** quanto passou da meta (0 se não passou) */
  exceededBy: number;
  percent: number;
  status: GoalStatus;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  /** ritmo do plano original (meta / dias), null sem dias */
  originalPace: number | null;
  /** ritmo necessário daqui para frente, null sem dias restantes */
  requiredPace: number | null;
  /** planejado até ontem pelo plano original */
  plannedToDate: number;
  /** confirmadas − planejado até ontem (negativo = atrás do plano) */
  gap: number;
  /** plano original (não muda com o replanejamento) */
  originalPlan: DailyQuota[];
  /** restante replanejado nos dias que faltam (hoje incluso) */
  replan: DailyQuota[];
  today: { available: boolean; planned: number; replanned: number; confirmed: number };
  week: { weekStart: ISODate; planned: number; replanned: number; confirmed: number; from: ISODate | null; to: ISODate | null };
  weeks: (WeeklyQuota & { confirmed: number })[];
};

export function progress(input: ProgressInput): Progress {
  const { target, today } = input;
  checkTarget(target);
  assertISODate(today);
  const days = uniqueSorted(input.availableDays);
  const originalPlan = distribute(target, days);

  let confirmed = 0;
  for (const [d, n] of Object.entries(input.confirmedByDay)) {
    if (!Number.isInteger(n) || n < 0) throw new Error(`contagem inválida em ${d}: ${n}`);
    confirmed += n;
  }

  const elapsed = days.filter((d) => d < today);
  const remainingDaysList = days.filter((d) => d >= today);
  const remaining = Math.max(0, target - confirmed);
  const replan = distribute(remaining, remainingDaysList);
  const plannedToDate = originalPlan.filter((d) => d.date < today).reduce((s, d) => s + d.quota, 0);

  let status: GoalStatus;
  if (target === 0) status = confirmed > 0 ? 'superada' : 'sem_meta';
  else if (confirmed > target) status = 'superada';
  else if (confirmed === target) status = 'atingida';
  else if (remainingDaysList.length === 0) status = 'sem_dias_restantes';
  else status = 'em_andamento';

  const ws = weekStart(today);
  const inWeek = (d: ISODate) => weekStart(d) === ws;
  const weekDays = days.filter(inWeek);
  const confirmedInWeek = Object.entries(input.confirmedByDay).filter(([d]) => inWeek(d)).reduce((s, [, n]) => s + n, 0);
  const replannedWeekRest = replan.filter((d) => inWeek(d.date)).reduce((s, d) => s + d.quota, 0);
  const confirmedInWeekBeforeToday = Object.entries(input.confirmedByDay)
    .filter(([d]) => inWeek(d) && d < today)
    .reduce((s, [, n]) => s + n, 0);

  const weeks = weekly(originalPlan).map((w) => ({
    ...w,
    confirmed: Object.entries(input.confirmedByDay)
      .filter(([d]) => weekStart(d) === w.weekStart)
      .reduce((s, [, n]) => s + n, 0),
  }));

  return {
    target,
    confirmed,
    remaining,
    exceededBy: Math.max(0, confirmed - target),
    percent: target === 0 ? (confirmed > 0 ? 100 : 0) : Math.round((confirmed / target) * 1000) / 10,
    status,
    totalDays: days.length,
    elapsedDays: elapsed.length,
    remainingDays: remainingDaysList.length,
    originalPace: days.length ? target / days.length : null,
    requiredPace: remainingDaysList.length ? remaining / remainingDaysList.length : null,
    plannedToDate,
    gap: confirmed - plannedToDate,
    originalPlan,
    replan,
    today: {
      available: days.includes(today),
      planned: originalPlan.find((d) => d.date === today)?.quota ?? 0,
      replanned: replan.find((d) => d.date === today)?.quota ?? 0,
      confirmed: input.confirmedByDay[today] ?? 0,
    },
    week: {
      weekStart: ws,
      planned: originalPlan.filter((d) => inWeek(d.date)).reduce((s, d) => s + d.quota, 0),
      // o que a semana precisa entregar: o já feito antes de hoje + o replanejado de hoje até domingo
      replanned: confirmedInWeekBeforeToday + replannedWeekRest,
      confirmed: confirmedInWeek,
      from: weekDays[0] ?? null,
      to: weekDays.at(-1) ?? null,
    },
    weeks,
  };
}

/** Conciliação: a soma das metas individuais bate com a institucional? */
export function reconcile(institutional: number, individual: number[]) {
  checkTarget(institutional);
  individual.forEach(checkTarget);
  const sum = individual.reduce((s, n) => s + n, 0);
  return { institutional, sumIndividual: sum, difference: sum - institutional, matches: sum === institutional };
}
