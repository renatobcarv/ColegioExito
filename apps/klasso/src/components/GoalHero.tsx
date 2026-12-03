import type { Progress } from '@/domain/goals';
import { Icon, Track, num, statusDe } from './ui';

/** Meta mensal: elemento dominante da tela. */
export function GoalHero({ titulo, p, mesRotulo }: { titulo: string; p: Progress; mesRotulo: string }) {
  const st = statusDe(p);
  const encerrado = p.remainingDays === 0 && p.totalDays > 0;
  const atingida = p.status === 'atingida' || p.status === 'superada';
  return (
    <section className="card hero" aria-labelledby="meta-mensal">
      <div className="hero__top">
        <div>
          <p className="eyebrow" id="meta-mensal">{titulo} · {mesRotulo}</p>
          <div className="hero__num num">
            <strong>{p.confirmed}</strong>
            <span>/ {p.target} matrículas confirmadas</span>
          </div>
          <span className="badge">{st.rotulo}{p.exceededBy > 0 ? ` · +${p.exceededBy}` : ''}</span>
        </div>
        <div className="pace" aria-label="Ritmo necessário">
          <small>{encerrado ? 'Resultado do mês' : 'Ritmo necessário'}</small>
          <strong className="num">{encerrado ? `${num(p.percent)}%` : p.requiredPace === null ? '—' : `${num(p.requiredPace)}/dia`}</strong>
          <small>
            {encerrado
              ? `Média de ${num(p.confirmed / p.totalDays)}/dia em ${p.totalDays} dias`
              : p.requiredPace === null
                ? 'Não há dias de trabalho no calendário'
                : `Plano original: ${p.originalPace === null ? '—' : num(p.originalPace)}/dia`}
          </small>
        </div>
      </div>
      <Track value={p.confirmed} max={p.target} label={`${p.confirmed} de ${p.target} matrículas`} ok={atingida} />
      <div className="hero__facts">
        <span><b className="num">{p.remaining}</b> restantes</span>
        <span>{encerrado ? <>Mês encerrado · <b className="num">{p.totalDays}</b> dias de trabalho</> : <><b className="num">{p.remainingDays}</b> de {p.totalDays} dias disponíveis pela frente</>}</span>
        <span>
          {p.gap >= 0 ? <><b className="num">+{p.gap}</b> {encerrado ? 'acima' : 'à frente'} do plano</> : <><b className="num">{p.gap}</b> {encerrado ? 'abaixo' : 'atrás'} do plano</>}
          <span className="sr"> (planejado até ontem: {p.plannedToDate})</span>
        </span>
        <span><b className="num">{num(p.percent)}%</b> da meta</span>
      </div>
    </section>
  );
}

export function WeekDay({ p }: { p: Progress }) {
  return (
    <div className="grid grid--3">
      <section className="card stat">
        <p className="eyebrow">Meta da semana</p>
        <div className="stat__v num">{p.week.confirmed} <span>/ {p.week.replanned}</span></div>
        <Track value={p.week.confirmed} max={p.week.replanned} label="Andamento da semana" ok={p.week.replanned > 0 && p.week.confirmed >= p.week.replanned} />
        <div className="stat__sub">Plano original da semana: {p.week.planned}. Inclui o replanejado de hoje até domingo.</div>
      </section>
      <section className="card stat">
        <p className="eyebrow">Meta de hoje</p>
        {p.today.available ? (
          <>
            <div className="stat__v num">{p.today.confirmed} <span>/ {p.today.replanned}</span></div>
            <Track value={p.today.confirmed} max={p.today.replanned} label="Andamento de hoje" ok={p.today.replanned > 0 && p.today.confirmed >= p.today.replanned} />
            <div className="stat__sub">Plano original de hoje: {p.today.planned}.</div>
          </>
        ) : (
          <>
            <div className="stat__v">Folga</div>
            <div className="stat__sub">Hoje não está no seu calendário de trabalho. {p.today.confirmed > 0 ? `${p.today.confirmed} confirmada(s) hoje contam no mês.` : ''}</div>
          </>
        )}
      </section>
      <section className="card stat">
        <p className="eyebrow">Plano × realizado</p>
        <div className="stat__v num">{p.confirmed} <span>/ {p.plannedToDate} planejadas até ontem</span></div>
        <div className="stat__sub">
          <Icon name={p.gap >= 0 ? 'check' : 'alert'} /> {p.gap >= 0 ? `No ritmo, com ${p.gap} de folga.` : `Faltam ${-p.gap} para alcançar o plano original.`}
        </div>
      </section>
    </div>
  );
}
