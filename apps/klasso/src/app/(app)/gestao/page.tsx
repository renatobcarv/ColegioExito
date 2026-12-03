import Link from 'next/link';
import { redirect } from 'next/navigation';
import { contexto, veEquipe, veFinanceiro } from '@/server/session';
import { hojeNoMes, membrosDaUnidade, mesValido, painelGestao } from '@/server/queries';
import { curve } from '@/domain/goals';
import { monthDays } from '@/domain/dates';
import { MonthChart } from '@/components/MonthChart';
import { MetasProduto, Ranking } from '@/components/Ranking';
import { GoalHero } from '@/components/GoalHero';
import { Empty, Flash, Track, brl, nomeMes, num, statusDe } from '@/components/ui';

export const metadata = { title: 'Gestão da equipe' };

export default async function Gestao({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  if (!veEquipe(ctx.membro.papel)) redirect('/inicio');
  const dinheiro = veFinanceiro(ctx.membro.papel);
  const filtros = {
    mes: mesValido(sp.mes),
    membro: sp.membro && /^[0-9a-f-]{36}$/.test(sp.membro) ? sp.membro : undefined,
    produto: sp.produto === 'tecnico' || sp.produto === 'rapido' ? (sp.produto as 'tecnico' | 'rapido') : undefined,
    expediente: sp.expediente === 'presencial' || sp.expediente === 'remoto' ? (sp.expediente as 'presencial' | 'remoto') : undefined,
  };
  const [d, membros] = await Promise.all([painelGestao(ctx, filtros), membrosDaUnidade(ctx)]);
  const vendedores = membros.filter((m) => m.papel === 'matriculador');
  const temFiltro = Boolean(filtros.membro || filtros.produto || filtros.expediente);
  const drill = (extra: Record<string, string>) =>
    '/matriculas?' + new URLSearchParams({ mes: d.mes, periodo: 'confirmacao', status: 'confirmada', ...(filtros.membro ? { membro: filtros.membro } : {}), ...(filtros.produto ? { produto: filtros.produto } : {}), ...(filtros.expediente ? { expediente: filtros.expediente } : {}), ...extra }).toString();
  const totalExp = d.expedientes.presencial + d.expedientes.remoto;

  return (
    <div className="stack">
      <header className="page-head">
        <div><p className="eyebrow">Operação comercial · {nomeMes(d.mes)}</p><h1>Gestão da equipe</h1></div>
        <div className="inline-form">
          {ctx.membro.dados_sinteticos && <span className="demo">Dados fictícios de demonstração</span>}
          <Link className="btn btn--ghost" href="/tv" target="_blank" rel="noopener">Abrir painel para TV</Link>
        </div>
      </header>
      <Flash ok={sp.ok} erro={sp.erro} />

      <form className="filters card" method="get" aria-label="Filtros do painel" style={{ padding: '14px 18px' }}>
        <label className="f">Mês<input type="month" name="mes" defaultValue={d.mes} /></label>
        <label className="f">Matriculador
          <select name="membro" defaultValue={filtros.membro ?? ''}><option value="">Toda a equipe</option>{vendedores.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        </label>
        <label className="f">Produto
          <select name="produto" defaultValue={filtros.produto ?? ''}><option value="">Todos</option><option value="tecnico">Técnico</option><option value="rapido">Rápido</option></select>
        </label>
        <label className="f">Expediente
          <select name="expediente" defaultValue={filtros.expediente ?? ''}><option value="">Todos (consolidado)</option><option value="presencial">Presencial</option><option value="remoto">Remoto</option></select>
        </label>
        <button className="btn btn--primary" type="submit">Aplicar</button>
        {temFiltro && <Link className="btn btn--ghost" href={`/gestao?mes=${d.mes}`}>Limpar</Link>}
      </form>

      {d.institucional ? (
        <GoalHero titulo={temFiltro ? 'Meta institucional · visão filtrada' : 'Meta mensal institucional'} p={d.institucional} mesRotulo={nomeMes(d.mes)} />
      ) : (
        <section className="card"><Empty img="welcome" titulo="Meta institucional do mês não definida"><Link href={`/metas?mes=${d.mes}`}>Definir em Metas e calendário</Link></Empty></section>
      )}
      <MetasProduto produtos={d.produtos} />
      {d.institucional && (
        <div className="grid grid--chart">
          <section className="card">
            <MonthChart titulo={temFiltro ? 'Realizado × plano · visão filtrada' : 'Realizado × plano da unidade'} pontos={curve(d.institucional, monthDays(d.mes), hojeNoMes(d.mes))} meta={d.institucional.target} hoje={hojeNoMes(d.mes)} />
          </section>
          <section className="card" aria-labelledby="rk">
            <div className="card__head"><h2 id="rk">Ranking do mês</h2><span className="small muted">por % da meta</span></div>
            <Ranking linhas={d.linhas.map((l) => ({ id: l.id, nome: l.nome, meta: l.meta, progresso: l.progresso, confirmadas: l.presencial + l.remoto }))} />
          </section>
        </div>
      )}
      {d.conciliacao && !d.conciliacao.matches && (
        <div className="alert alert--warn" role="status">
          A soma das metas individuais ({d.conciliacao.sumIndividual}) {d.conciliacao.difference > 0 ? 'passa' : 'fica abaixo'} da meta institucional ({d.conciliacao.institutional}) em {Math.abs(d.conciliacao.difference)}. Revise em Metas e calendário.
        </div>
      )}

      <section className="card" aria-labelledby="equipe">
        <div className="card__head"><h2 id="equipe">Desempenho dos matriculadores</h2><span className="small muted">Só confirmadas contam. Pendentes aparecem à parte.</span></div>
        {d.linhas.length === 0 ? <Empty img="empty-leads" titulo="Nenhum matriculador ativo" /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Colaborador</th><th className="r">Confirmadas</th><th>Progresso</th><th className="r">Restantes</th><th className="r">Ritmo necessário</th><th className="r">Plano × real</th><th className="r">Presencial / remoto</th><th className="r">Pendentes</th></tr></thead>
              <tbody>
                {d.linhas.map((l) => {
                  const p = l.progresso;
                  return (
                    <tr key={l.id}>
                      <td><Link href={drill({ membro: l.id })}><strong>{l.nome}</strong></Link>{p && <><br /><span className={`badge badge--${statusDe(p).tom}`}>{statusDe(p).rotulo}</span></>}</td>
                      <td className="r num"><strong>{p?.confirmed ?? l.presencial + l.remoto}</strong> / {l.meta ?? '—'}</td>
                      <td>{p ? <><span className="mini-track" aria-hidden="true"><i style={{ width: `${Math.min(100, p.percent)}%` }} /></span><span className="num small">{num(p.percent)}%</span></> : <span className="small muted">sem meta</span>}</td>
                      <td className="r num">{p?.remaining ?? '—'}</td>
                      <td className="r num">{p ? (p.remainingDays === 0 ? (p.totalDays > 0 ? 'encerrado' : 'sem calendário') : `${num(p.requiredPace ?? 0)}/dia`) : '—'}<br /><span className="small muted">{p && p.remainingDays > 0 ? `${p.remainingDays} dias` : ''}</span></td>
                      <td className="r num">{p ? (p.gap >= 0 ? `+${p.gap}` : p.gap) : '—'}</td>
                      <td className="r num">{l.presencial} / {l.remoto}</td>
                      <td className="r num">{l.pendentes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid--3">
        <section className="card stat" aria-labelledby="exp">
          <p className="eyebrow" id="exp">Expedientes (confirmadas)</p>
          <div className="stat__v num">{totalExp} <span>no total</span></div>
          <Track value={d.expedientes.presencial} max={Math.max(totalExp, 1)} label="Participação do presencial" />
          <div className="stat__sub num">
            <Link href={drill({ expediente: 'presencial' })}>Presencial: {d.expedientes.presencial}</Link> · <Link href={drill({ expediente: 'remoto' })}>Remoto: {d.expedientes.remoto}</Link>
            <br />O total consolida os dois expedientes; o filtro só recorta a visão.
          </div>
        </section>
        {dinheiro ? (
          <>
            <section className="card stat" aria-labelledby="rec">
              <p className="eyebrow" id="rec">Receita das confirmadas</p>
              <div className="stat__v num">{brl(d.resumo.initialCents)}</div>
              <div className="stat__sub num">
                Inicial prevista (matrícula + rápidos)
                <br />Novas mensalidades: <strong>{brl(d.resumo.monthlyNewCents)}/mês</strong>
                <br />Contratada (total dos contratos): <strong>{brl(d.resumo.contractedCents)}</strong>
              </div>
            </section>
            <section className="card stat" aria-labelledby="cx">
              <p className="eyebrow" id="cx">Dinheiro e ajustes</p>
              <div className="stat__v num">{brl(d.recebidoCents)} <span>recebido</span></div>
              <div className="stat__sub num">
                Pagamentos efetivos no mês (integração/manual).
                <br />Estornos no mês: <strong>{d.estornos}</strong>
                <br />Comissões (líquidas de estornos): <strong>{brl(d.comissoesCents)}</strong>
              </div>
            </section>
          </>
        ) : (
          <section className="card stat"><p className="eyebrow">Receitas e comissões</p><div className="stat__sub">Visíveis para gestão e financeiro.</div></section>
        )}
      </div>
      <p className="small muted">Contratado não é caixa nem lucro: é a soma dos contratos (matrícula + mensalidades × parcelas). Valores em reais, horário de Brasília.</p>
    </div>
  );
}
