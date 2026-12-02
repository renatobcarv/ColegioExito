import Link from 'next/link';
import { contexto, veEquipe } from '@/server/session';
import { comissaoPropria, hojeNoMes, listarMatriculas, mesAtual, mesValido, pendenciasMinhas, progressoIndividual, progressoInstitucional } from '@/server/queries';
import { curve } from '@/domain/goals';
import { monthDays } from '@/domain/dates';
import { MonthChart } from '@/components/MonthChart';
import { MetasProduto } from '@/components/Ranking';
import { GoalHero, WeekDay } from '@/components/GoalHero';
import { Empty, Flash, StatusBadge, Track, brl, dataHora, nomeMes, num } from '@/components/ui';

export const metadata = { title: 'Visão geral' };

export default async function Inicio({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const mes = mesValido(sp.mes);
  const equipe = veEquipe(ctx.membro.papel);
  const ehVendedor = ctx.membro.papel === 'matriculador';

  const [individual, institucional, pendencias, recentes, comissao] = await Promise.all([
    ehVendedor ? progressoIndividual(ctx, ctx.membro.id, mes) : null,
    progressoInstitucional(ctx, mes),
    pendenciasMinhas(ctx),
    listarMatriculas(ctx, ehVendedor ? { membro: ctx.membro.id } : {}, 6),
    ehVendedor ? comissaoPropria(ctx, mes) : null,
  ]);
  const principal = ehVendedor ? individual : institucional;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <p className="eyebrow">Olá, {ctx.membro.nome.split(' ')[0]}</p>
          <h1>Visão geral</h1>
        </div>
        {ctx.membro.dados_sinteticos && <span className="demo">Dados fictícios de demonstração</span>}
      </header>
      <Flash ok={sp.ok} erro={sp.erro} />

      {principal?.progresso ? (
        <>
          <GoalHero titulo={ehVendedor ? 'Minha meta mensal' : 'Meta mensal institucional'} p={principal.progresso} mesRotulo={nomeMes(mes)} />
          {mes === mesAtual() && <WeekDay p={principal.progresso} />}
          <MetasProduto produtos={principal.produtos} />
          <section className="card">
            <MonthChart
              titulo={`Realizado × plano em ${nomeMes(mes).toLowerCase()}`}
              pontos={curve(principal.progresso, monthDays(mes), hojeNoMes(mes))}
              meta={principal.progresso.target}
              hoje={hojeNoMes(mes)}
            />
          </section>
          {principal.diasDefinidos === 0 && (
            <div className="alert alert--warn" role="status">Seu calendário deste mês ainda não tem dias de trabalho. A gestão precisa criá-lo em Metas e calendário.</div>
          )}
        </>
      ) : (
        <section className="card">
          <Empty img="welcome" titulo={ehVendedor ? 'Sua meta deste mês ainda não foi definida' : 'A meta institucional deste mês ainda não foi definida'}>
            {equipe ? <Link href={`/metas?mes=${mes}`}>Definir metas e calendário</Link> : 'Fale com a gestão para liberar sua meta.'}
          </Empty>
        </section>
      )}

      <div className="grid grid--2">
        <section className="card" aria-labelledby="prio">
          <div className="card__head">
            <h2 id="prio">Ações prioritárias</h2>
            <Link className="btn btn--primary btn--sm" href="/matriculas?novo=1">Nova matrícula</Link>
          </div>
          {pendencias.length === 0 ? (
            <Empty img="goal-achieved" titulo="Nenhuma matrícula sua esperando ação" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Aluno</th><th>Curso</th><th>Etapa</th></tr></thead>
                <tbody>
                  {pendencias.map((p) => (
                    <tr key={p.id}>
                      <td><Link href={`/matriculas?foco=${p.id}`}>{p.aluno}</Link></td>
                      <td>{p.curso}</td>
                      <td><StatusBadge status={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="recentes">
          <div className="card__head">
            <h2 id="recentes">{ehVendedor ? 'Minhas matrículas recentes' : 'Matrículas recentes da unidade'}</h2>
            <Link className="small" href="/matriculas">Ver todas</Link>
          </div>
          {recentes.length === 0 ? (
            <Empty img="empty-leads" titulo="Nenhuma matrícula ainda" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Aluno</th><th>Curso</th><th>Status</th><th className="r">Registro</th></tr></thead>
                <tbody>
                  {recentes.map((m) => (
                    <tr key={m.id}><td>{m.aluno}</td><td>{m.curso}</td><td><StatusBadge status={m.status} /></td><td className="r num small">{dataHora(m.criado_em)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {ehVendedor && (
        <div className="grid grid--2">
          <section className="card stat" aria-labelledby="com">
            <p className="eyebrow" id="com">Minha comissão no mês</p>
            <div className="stat__v num">{brl(comissao!.totalCents)}</div>
            <div className="stat__sub">{comissao!.quantidade} matrícula(s) confirmada(s). Estornos aparecem como ajuste negativo. Valores de referência, sujeitos à confirmação da gestão.</div>
          </section>
          {institucional.progresso && (
            <section className="card stat" aria-labelledby="inst">
              <p className="eyebrow" id="inst">Meta da unidade</p>
              <div className="stat__v num">{institucional.progresso.confirmed} <span>/ {institucional.progresso.target}</span></div>
              <Track value={institucional.progresso.confirmed} max={institucional.progresso.target} label="Meta da unidade" />
              <div className="stat__sub">{num(institucional.progresso.percent)}% da meta institucional. Todas as matrículas da equipe, presenciais e remotas.</div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
