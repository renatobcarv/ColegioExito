import { rank, type Progress } from '@/domain/goals';
import type { MetaProduto } from '@/server/queries';
import { Track, num, statusDe } from './ui';

export type LinhaRanking = { id: string; nome: string; meta: number | null; progresso: Progress | null; confirmadas: number };

/** Ranking por % da meta mensal. Mostra só contagens (sem dinheiro nem dados de alunos). */
export function Ranking({ linhas, compacto = false }: { linhas: LinhaRanking[]; compacto?: boolean }) {
  const r = rank(linhas.map((l) => ({
    id: l.id,
    name: l.nome,
    target: l.meta,
    confirmed: l.progresso?.confirmed ?? l.confirmadas,
    percent: l.progresso ? l.progresso.percent : null,
    status: l.progresso?.status ?? null,
  })));
  return (
    <ol className="rank" aria-label="Ranking por percentual da meta">
      {r.map((x) => {
        const prog = linhas.find((l) => l.id === x.id)?.progresso ?? null;
        const st = prog ? statusDe(prog) : null;
        const ok = x.status === 'atingida' || x.status === 'superada';
        const ritmo = prog && prog.remainingDays > 0 ? prog.requiredPace : null;
        return (
          <li key={x.id}>
            <span className="rank__pos" aria-label={x.position ? `${x.position}º lugar` : 'sem meta'}>{x.position ?? '—'}</span>
            <span className="rank__name">
              <strong>{x.name}</strong>
              <span className={`rank__bar${ok ? ' rank__bar--ok' : ''}`} aria-hidden="true"><i style={{ width: `${Math.min(100, x.percent ?? 0)}%` }} /></span>
              {!compacto && st && <span className="small muted">{st.rotulo}{ritmo != null && !ok ? ` · precisa de ${num(ritmo)}/dia` : ''}</span>}
            </span>
            <span className="rank__val">
              <strong>{x.percent === null ? '—' : `${num(x.percent)}%`}</strong>
              <span>{x.confirmed}{x.target ? ` / ${x.target}` : ' (sem meta)'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const ROTULO_PRODUTO = { tecnico: 'Cursos técnicos', rapido: 'Cursos rápidos' } as const;

/** Metas por produto (técnico × rápido), quando definidas. */
export function MetasProduto({ produtos }: { produtos: MetaProduto[] }) {
  if (produtos.length === 0) return null;
  return (
    <div className="prod">
      {produtos.map(({ produto, progresso: p }) => {
        const ok = p.status === 'atingida' || p.status === 'superada';
        return (
          <section key={produto} className="card stat" aria-label={`Meta de ${ROTULO_PRODUTO[produto]}`}>
            <p className="eyebrow">{ROTULO_PRODUTO[produto]}</p>
            <div className="stat__v num">{p.confirmed} <span>/ {p.target}</span></div>
            <Track value={p.confirmed} max={p.target} label={`${ROTULO_PRODUTO[produto]}: ${p.confirmed} de ${p.target}`} ok={ok} />
            <div className="stat__sub num">
              {statusDe(p).rotulo}
              {p.remaining > 0 && ` · ${p.remaining} restantes`}
              {p.remainingDays > 0 && p.requiredPace !== null && ` · ritmo necessário ${num(p.requiredPace)}/dia`}
              {` · ${p.gap >= 0 ? `+${p.gap}` : p.gap} em relação ao plano`}
            </div>
          </section>
        );
      })}
    </div>
  );
}
