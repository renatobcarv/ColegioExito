import { describe, expect, it } from 'vitest';
import { addDays, monthDays, weekday } from './dates';
import { curve, distribute, progress, rank, reconcile, weekly } from './goals';

/** 20 dias úteis de segunda a sexta a partir de 2026-12-01 (terça). */
function businessDays(start: string, n: number) {
  const out: string[] = [];
  let d = start;
  while (out.length < n) {
    const w = weekday(d);
    if (w !== 0 && w !== 6) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

describe('distribuição diária inteira', () => {
  it('meta 40 em 20 dias produz 2 por dia', () => {
    const plan = distribute(40, businessDays('2026-12-01', 20));
    expect(plan).toHaveLength(20);
    expect(plan.every((d) => d.quota === 2)).toBe(true);
  });

  it.each([
    [0, 20], [1, 20], [7, 3], [26, 10], [41, 20], [100, 22], [3, 7], [5, 1],
  ])('soma das cotas diárias de %i em %i dias é exatamente a meta', (m, n) => {
    const plan = distribute(m, businessDays('2026-12-01', n));
    expect(plan.reduce((s, d) => s + d.quota, 0)).toBe(m);
    const qs = plan.map((d) => d.quota);
    expect(Math.max(...qs) - Math.min(...qs)).toBeLessThanOrEqual(1);
    expect(qs.every((q) => Number.isInteger(q) && q >= 0)).toBe(true);
  });

  it('26 em 10 dias: seis dias de 3 e quatro de 2', () => {
    const qs = distribute(26, businessDays('2026-12-01', 10)).map((d) => d.quota);
    expect(qs.filter((q) => q === 3)).toHaveLength(6);
    expect(qs.filter((q) => q === 2)).toHaveLength(4);
  });

  it('zero dias não divide e não quebra', () => {
    expect(distribute(40, [])).toEqual([]);
  });

  it('recusa meta negativa ou fracionada', () => {
    expect(() => distribute(-1, ['2026-12-01'])).toThrow();
    expect(() => distribute(2.5, ['2026-12-01'])).toThrow();
  });

  it('ignora dias repetidos e ordena', () => {
    const plan = distribute(4, ['2026-12-03', '2026-12-01', '2026-12-03']);
    expect(plan.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-03']);
  });
});

describe('semanas', () => {
  it('soma semanal respeita o calendário real, com semanas parciais', () => {
    // dezembro/2026: dia 1 é terça; dias úteis seg–sex
    const days = monthDays('2026-12').filter((d) => ![0, 6].includes(weekday(d)));
    const plan = distribute(40, days);
    const weeks = weekly(plan);
    expect(weeks[0]).toMatchObject({ weekStart: '2026-11-30', from: '2026-12-01', to: '2026-12-04', days: 4 });
    expect(weeks.at(-1)).toMatchObject({ weekStart: '2026-12-28', from: '2026-12-28', to: '2026-12-31', days: 4 });
    expect(weeks.reduce((s, w) => s + w.quota, 0)).toBe(40);
    for (const w of weeks) {
      expect(w.quota).toBe(plan.filter((d) => d.date >= w.from && d.date <= w.to).reduce((s, d) => s + d.quota, 0));
    }
  });
});

describe('ritmo necessário', () => {
  const days = businessDays('2026-12-01', 20);

  it('14 realizadas após 10 dias: 26 restantes e ritmo 2,6', () => {
    const confirmedByDay: Record<string, number> = {};
    days.slice(0, 10).forEach((d, i) => (confirmedByDay[d] = i < 4 ? 2 : 1)); // 8 + 6 = 14
    const p = progress({ target: 40, availableDays: days, confirmedByDay, today: days[10]! });
    expect(p.confirmed).toBe(14);
    expect(p.remaining).toBe(26);
    expect(p.remainingDays).toBe(10);
    expect(p.requiredPace).toBeCloseTo(2.6);
    expect(p.originalPace).toBe(2);
    expect(p.plannedToDate).toBe(20);
    expect(p.gap).toBe(-6);
    expect(p.replan.reduce((s, d) => s + d.quota, 0)).toBe(26);
    // o plano original não muda com o replanejamento
    expect(p.originalPlan.every((d) => d.quota === 2)).toBe(true);
    expect(p.status).toBe('em_andamento');
  });

  it('pendentes não contam: só entra o que vem como confirmado', () => {
    const p = progress({ target: 10, availableDays: days, confirmedByDay: {}, today: days[0]! });
    expect(p.confirmed).toBe(0);
    expect(p.remaining).toBe(10);
  });

  it('zero dias restantes: sem divisão por zero', () => {
    const p = progress({ target: 40, availableDays: days, confirmedByDay: { [days[0]!]: 30 }, today: '2027-01-15' });
    expect(p.remainingDays).toBe(0);
    expect(p.requiredPace).toBeNull();
    expect(p.status).toBe('sem_dias_restantes');
    expect(p.remaining).toBe(10);
  });

  it('meta zero', () => {
    const p = progress({ target: 0, availableDays: days, confirmedByDay: {}, today: days[0]! });
    expect(p.status).toBe('sem_meta');
    expect(p.requiredPace).toBe(0);
    expect(p.percent).toBe(0);
  });

  it('meta atingida e superada', () => {
    const a = progress({ target: 5, availableDays: days, confirmedByDay: { [days[0]!]: 5 }, today: days[1]! });
    expect(a.status).toBe('atingida');
    expect(a.remaining).toBe(0);
    expect(a.requiredPace).toBe(0);
    const s = progress({ target: 5, availableDays: days, confirmedByDay: { [days[0]!]: 7 }, today: days[1]! });
    expect(s.status).toBe('superada');
    expect(s.exceededBy).toBe(2);
    expect(s.percent).toBe(140);
  });

  it('semana atual: planejado, replanejado e confirmado', () => {
    // hoje = segunda 07/12; na semana anterior (parcial) nada foi feito
    const p = progress({ target: 40, availableDays: days, confirmedByDay: {}, today: '2026-12-07' });
    expect(p.week.weekStart).toBe('2026-12-07');
    expect(p.week.planned).toBe(10);
    expect(p.week.confirmed).toBe(0);
    expect(p.week.replanned).toBeGreaterThanOrEqual(10);
    expect(p.today).toMatchObject({ available: true, planned: 2 });
  });

  it('hoje fora do calendário (folga) não recebe cota', () => {
    const p = progress({ target: 40, availableDays: days, confirmedByDay: {}, today: '2026-12-05' }); // sábado
    expect(p.today.available).toBe(false);
    expect(p.today.replanned).toBe(0);
  });
});

describe('conciliação institucional', () => {
  it('alerta quando a soma individual diverge da institucional', () => {
    expect(reconcile(100, [40, 30, 30]).matches).toBe(true);
    expect(reconcile(100, [40, 30, 20])).toMatchObject({ matches: false, difference: -10 });
  });
});

describe('curva do mês', () => {
  it('plano acumulado chega à meta no último dia útil e o realizado para em hoje', () => {
    const dias = monthDays('2026-12');
    const uteis = dias.filter((d) => ![0, 6].includes(weekday(d)));
    const p = progress({ target: 40, availableDays: uteis, confirmedByDay: { '2026-12-01': 2, '2026-12-03': 3 }, today: '2026-12-04' });
    const c = curve(p, dias, '2026-12-04');
    expect(c).toHaveLength(31);
    expect(c.at(-1)!.plan).toBe(40);
    expect(c.find((x) => x.date === '2026-12-03')!.actual).toBe(5);
    expect(c.find((x) => x.date === '2026-12-04')!.actual).toBe(5);
    expect(c.find((x) => x.date === '2026-12-05')!.actual).toBeNull();
    // sábado não soma plano
    expect(c.find((x) => x.date === '2026-12-05')!.plan).toBe(c.find((x) => x.date === '2026-12-04')!.plan);
  });
});

describe('ranking', () => {
  it('ordena por % da meta, empate divide a posição e sem meta vai para o fim', () => {
    const r = rank([
      { id: 'a', name: 'Ana', target: 40, confirmed: 20, percent: 50, status: 'em_andamento' },
      { id: 'b', name: 'Bruno', target: 20, confirmed: 15, percent: 75, status: 'em_andamento' },
      { id: 'c', name: 'Carla', target: 40, confirmed: 20, percent: 50, status: 'em_andamento' },
      { id: 'd', name: 'Davi', target: null, confirmed: 9, percent: null, status: null },
    ]);
    expect(r.map((x) => [x.id, x.position])).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', null]]);
  });
});
