import { redirect } from 'next/navigation';
import { contexto, veEquipe } from '@/server/session';
import { hojeNoMes, mesAtual, painelGestao, progressoInstitucional, ultimasConfirmadas } from '@/server/queries';
import { curve } from '@/domain/goals';
import { monthDays } from '@/domain/dates';
import { MonthChart } from '@/components/MonthChart';
import { Ranking } from '@/components/Ranking';
import { AutoRefresh } from '@/components/AutoRefresh';
import { nomeMes, num, statusDe } from '@/components/ui';

// Painel para TV da sala da equipe: só contagens, nomes da equipe e cursos.
// Sem nomes de alunos, telefones, valores ou comissões (a tela fica à vista de visitantes).
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Painel da equipe' };

const ROT = { tecnico: 'Técnicos', rapido: 'Rápidos' } as const;
const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

export default async function TV() {
  const ctx = await contexto();
  if (!veEquipe(ctx.membro.papel)) redirect('/inicio');
  const mes = mesAtual();
  const [inst, painel, ultimas] = await Promise.all([progressoInstitucional(ctx, mes), painelGestao(ctx, { mes }), ultimasConfirmadas(ctx)]);
  const p = inst.progresso;
  const hoje = hojeNoMes(mes);

  return (
    <main className="tv">
      <header className="tv__top">
        <div className="tv__brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/tecmais-dark.png" alt="TEC Mais Cursos Técnicos" width={900} height={240} />
          <span>Valparaíso / GO · {nomeMes(mes)}</span>
        </div>
        <AutoRefresh segundos={60} />
      </header>

      {!p ? (
        <section className="tv__card"><p className="tv__big">Meta institucional do mês ainda não definida.</p></section>
      ) : (
        <div className="tv__grid">
          <section className="tv__card tv__hero" aria-label="Meta mensal">
            <p className="tv__k">Meta do mês · {statusDe(p).rotulo}</p>
            <p className="tv__num num"><strong>{p.confirmed}</strong><span>/ {p.target}</span></p>
            <div className="tv__track" role="progressbar" aria-valuemin={0} aria-valuemax={p.target} aria-valuenow={p.confirmed}><i style={{ width: `${Math.min(100, p.percent)}%` }} /></div>
            <div className="tv__facts num">
              <span><b>{num(p.percent)}%</b> da meta</span>
              <span><b>{p.remaining}</b> faltam</span>
              <span><b>{p.requiredPace === null ? '—' : num(p.requiredPace)}</b> por dia até o fim</span>
              <span><b>{p.remainingDays}</b> dias úteis</span>
            </div>
            <div className="tv__mini num">
              <div><span>Hoje</span><b>{p.today.confirmed}</b><em>/ {p.today.replanned}</em></div>
              <div><span>Semana</span><b>{p.week.confirmed}</b><em>/ {p.week.replanned}</em></div>
              {inst.produtos.map((x) => (
                <div key={x.produto}><span>{ROT[x.produto]}</span><b>{x.progresso.confirmed}</b><em>/ {x.progresso.target}</em></div>
              ))}
            </div>
          </section>

          <section className="tv__card tv__rank" aria-label="Ranking">
            <p className="tv__k">Ranking por % da meta</p>
            <Ranking compacto linhas={painel.linhas.map((l) => ({ id: l.id, nome: l.nome, meta: l.meta, progresso: l.progresso, confirmadas: l.presencial + l.remoto }))} />
          </section>

          <section className="tv__card tv__chart">
            <MonthChart titulo="Realizado × plano" pontos={curve(p, monthDays(mes), hoje)} meta={p.target} hoje={hoje} tema="escuro" altura={230} />
          </section>

          <section className="tv__card tv__feed" aria-label="Últimas confirmadas">
            <p className="tv__k">Últimas confirmadas</p>
            {ultimas.length === 0 ? <p className="tv__muted">Nenhuma ainda neste mês. A primeira é de quem?</p> : (
              <ul>
                {ultimas.map((u) => (
                  <li key={u.id}><b>{u.vendedor}</b><span>{u.curso}</span><em className="num">{hora(u.confirmado_em)}</em></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
