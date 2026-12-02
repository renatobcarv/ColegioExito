import Link from 'next/link';
import { contexto, podeDefinirMetas } from '@/server/session';
import { diasCalendario, hojeNoMes, mesAtual, mesValido, metasDoMes, progressoIndividual } from '@/server/queries';
import { monthDays } from '@/domain/dates';
import { MonthChart } from '@/components/MonthChart';
import { MetasProduto } from '@/components/Ranking';
import { ajustarDia, definirMeta, gerarCalendario } from '@/server/actions';
import { curve, reconcile, weekly } from '@/domain/goals';
import { GoalHero, WeekDay } from '@/components/GoalHero';
import { Empty, Flash, dataHora, diaCurto, nomeMes } from '@/components/ui';

export const metadata = { title: 'Metas e calendário' };

const TIPO_ROTULO: Record<string, string> = { trabalho: 'Trabalho', folga: 'Folga', feriado: 'Feriado', ausencia: 'Ausência' };

export default async function Metas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const mes = mesValido(sp.mes);
  const gestor = podeDefinirMetas(ctx.membro.papel);

  if (!gestor) {
    const meu = await progressoIndividual(ctx, ctx.membro.id, mes);
    return (
      <div className="stack">
        <header className="page-head"><div><p className="eyebrow">{nomeMes(mes)}</p><h1>Minha meta</h1></div></header>
        {meu.progresso ? (
          <>
            <GoalHero titulo="Minha meta mensal" p={meu.progresso} mesRotulo={nomeMes(mes)} />
            {mes === mesAtual() && <WeekDay p={meu.progresso} />}
            <MetasProduto produtos={meu.produtos} />
            <section className="card">
              <MonthChart titulo="Meu realizado × plano" pontos={curve(meu.progresso, monthDays(mes), hojeNoMes(mes))} meta={meu.progresso.target} hoje={hojeNoMes(mes)} />
            </section>
            <section className="card">
              <div className="card__head"><h2>Plano por semana</h2><span className="small muted">Plano original (não muda com o replanejamento)</span></div>
              <div className="table-wrap"><table>
                <thead><tr><th>Semana</th><th className="r">Dias</th><th className="r">Planejado</th><th className="r">Confirmadas</th></tr></thead>
                <tbody>{meu.progresso.weeks.map((w) => <tr key={w.weekStart}><td>{diaCurto(w.from)} a {diaCurto(w.to)}</td><td className="r num">{w.days}</td><td className="r num">{w.quota}</td><td className="r num">{w.confirmed}</td></tr>)}</tbody>
              </table></div>
            </section>
          </>
        ) : <section className="card"><Empty img="welcome" titulo="Sua meta deste mês ainda não foi definida">Fale com a gestão.</Empty></section>}
      </div>
    );
  }

  const d = await metasDoMes(ctx, mes);
  const geral = d.vigentes.filter((v) => v.produto === null);
  const inst = geral.find((v) => v.member_id === null);
  const conc = inst ? reconcile(inst.meta, geral.filter((v) => v.member_id !== null).map((v) => v.meta)) : null;
  const metaProd = (member: string | null, produto: 'tecnico' | 'rapido') => d.vigentes.find((v) => v.member_id === member && v.produto === produto);
  const linhasProd: { id: string | null; nome: string }[] = [{ id: null, nome: 'Unidade (institucional)' }, ...d.membros];
  const foco = sp.membro && d.membros.some((m) => m.id === sp.membro) ? sp.membro : d.membros[0]?.id;
  const [dias, focoProg] = foco ? await Promise.all([diasCalendario(ctx, foco, mes), progressoIndividual(ctx, foco, mes)]) : [[], null];
  const nomeFoco = d.membros.find((m) => m.id === foco)?.nome;
  const instForm = ctx.membro.papel === 'gestor' || ctx.membro.papel === 'admin';

  return (
    <div className="stack">
      <header className="page-head">
        <div><p className="eyebrow">{nomeMes(mes)}</p><h1>Metas e calendário</h1></div>
        <form method="get" className="inline-form"><label className="sr" htmlFor="mes">Mês</label><input id="mes" type="month" name="mes" defaultValue={mes} /><button className="btn btn--ghost" type="submit">Ver mês</button></form>
      </header>
      <Flash ok={sp.ok} erro={sp.erro} />
      {conc && !conc.matches && <div className="alert alert--warn" role="status">A soma das metas individuais é {conc.sumIndividual}; a institucional é {conc.institutional} (diferença {conc.difference > 0 ? '+' : ''}{conc.difference}).</div>}

      <section className="card" aria-labelledby="mi">
        <div className="card__head"><h2 id="mi">Meta institucional</h2><span className="small muted">Conta cada matrícula confirmada uma vez, presencial ou remota.</span></div>
        {instForm ? (
          <form action={definirMeta} className="filters">
            <input type="hidden" name="mes" value={mes} /><input type="hidden" name="member_id" value="" />
            <label className="f">Matrículas no mês<input type="number" name="meta" min={0} required defaultValue={inst?.meta ?? ''} style={{ width: 160 }} /></label>
            <label className="f" style={{ flex: 1, minWidth: 240 }}>Justificativa <small>obrigatória para alterar</small><input name="justificativa" maxLength={500} placeholder={inst ? 'Por que a meta mudou?' : 'Opcional na primeira definição'} /></label>
            <button className="btn btn--primary" type="submit">{inst ? `Salvar versão ${inst.versao + 1}` : 'Definir'}</button>
          </form>
        ) : <p>{inst ? `${inst.meta} matrículas (versão ${inst.versao}).` : 'Ainda não definida. Só a gestão define a meta institucional.'}</p>}
      </section>

      <section className="card" aria-labelledby="mind">
        <div className="card__head"><h2 id="mind">Metas individuais e calendário</h2><span className="small muted">Cada alteração vira uma nova versão com justificativa.</span></div>
        {d.membros.length === 0 ? <Empty img="empty-leads" titulo="Nenhum matriculador ativo" /> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Matriculador</th><th className="r">Dias de trabalho</th><th className="r">Meta atual</th><th>Alterar meta</th><th className="r">Calendário</th></tr></thead>
            <tbody>
              {d.membros.map((m) => {
                const v = geral.find((x) => x.member_id === m.id);
                const cal = d.dias.find((x) => x.member_id === m.id);
                return (
                  <tr key={m.id}>
                    <td><Link href={`/metas?mes=${mes}&membro=${m.id}#calendario`}><strong>{m.nome}</strong></Link></td>
                    <td className="r num">{cal?.trabalho ?? 0}{cal?.remoto ? <><br /><span className="small muted">{cal.remoto} remoto</span></> : null}</td>
                    <td className="r num">{v ? <>{v.meta} <span className="small muted">v{v.versao}</span></> : '—'}</td>
                    <td>
                      <form action={definirMeta} className="inline-form">
                        <input type="hidden" name="mes" value={mes} /><input type="hidden" name="member_id" value={m.id} />
                        <label className="sr" htmlFor={`meta-${m.id}`}>Meta de {m.nome}</label>
                        <input id={`meta-${m.id}`} type="number" name="meta" min={0} required defaultValue={v?.meta ?? ''} style={{ width: 90 }} />
                        <label className="sr" htmlFor={`just-${m.id}`}>Justificativa</label>
                        <input id={`just-${m.id}`} name="justificativa" maxLength={500} placeholder={v ? 'Justificativa' : 'Opcional'} style={{ minWidth: 150 }} />
                        <button className="btn btn--ghost btn--sm" type="submit">Salvar</button>
                      </form>
                    </td>
                    <td className="r">
                      {!cal?.trabalho && (
                        <form action={gerarCalendario}>
                          <input type="hidden" name="mes" value={mes} /><input type="hidden" name="member_id" value={m.id} /><input type="hidden" name="expediente" value="presencial" />
                          <button className="btn btn--ghost btn--sm" type="submit">Criar seg–sex</button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card" aria-labelledby="mprod">
        <div className="card__head"><h2 id="mprod">Metas por produto <small className="muted">(opcional)</small></h2><span className="small muted">Técnicos e rápidos com ritmo próprio, no mesmo calendário. A meta geral continua sendo a principal.</span></div>
        <div className="table-wrap"><table>
          <thead><tr><th>Meta de</th><th>Cursos técnicos</th><th>Cursos rápidos</th></tr></thead>
          <tbody>
            {linhasProd.map((m) => (
              <tr key={m.id ?? 'unidade'}>
                <td><strong>{m.nome}</strong></td>
                {(['tecnico', 'rapido'] as const).map((produto) => {
                  const atual = metaProd(m.id, produto);
                  const bloqueado = m.id === null && !instForm;
                  const idc = `p-${m.id ?? 'u'}-${produto}`;
                  return (
                    <td key={produto}>
                      {bloqueado ? (atual ? `${atual.meta} (v${atual.versao})` : '—') : (
                        <form action={definirMeta} className="inline-form">
                          <input type="hidden" name="mes" value={mes} /><input type="hidden" name="member_id" value={m.id ?? ''} /><input type="hidden" name="produto" value={produto} />
                          <label className="sr" htmlFor={idc}>Meta de {produto === 'tecnico' ? 'técnicos' : 'rápidos'} · {m.nome}</label>
                          <input id={idc} type="number" name="meta" min={0} required defaultValue={atual?.meta ?? ''} style={{ width: 80 }} />
                          <label className="sr" htmlFor={`${idc}-j`}>Justificativa</label>
                          <input id={`${idc}-j`} name="justificativa" maxLength={500} placeholder={atual ? 'Justificativa' : 'Opcional'} style={{ minWidth: 120 }} />
                          <button className="btn btn--ghost btn--sm" type="submit">{atual ? `v${atual.versao + 1}` : 'Definir'}</button>
                        </form>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      {foco && (
        <section className="card" id="calendario" aria-labelledby="cal">
          <div className="card__head">
            <h2 id="cal">Calendário de {nomeFoco}</h2>
            <form method="get" className="inline-form">
              <input type="hidden" name="mes" value={mes} />
              <label className="sr" htmlFor="membro">Colaborador</label>
              <select id="membro" name="membro" defaultValue={foco}>{d.membros.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
              <button className="btn btn--ghost btn--sm" type="submit">Ver</button>
            </form>
          </div>
          {focoProg?.progresso && (
            <p className="small muted">
              Plano: {weekly(focoProg.progresso.originalPlan).map((w) => `${diaCurto(w.from)}–${diaCurto(w.to)}: ${w.quota}`).join(' · ')}
              {' '}· Ritmo necessário agora: {focoProg.progresso.requiredPace === null ? 'sem dias restantes' : `${focoProg.progresso.requiredPace.toFixed(1).replace('.', ',')}/dia`}
            </p>
          )}
          {dias.length === 0 ? <Empty img="no-results" titulo="Sem dias lançados neste mês">Use “Criar seg–sex” na tabela acima.</Empty> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Dia</th><th>Situação</th><th>Cota do plano</th><th className="r">Ajustar</th></tr></thead>
              <tbody>
                {dias.map((x) => {
                  const cota = focoProg?.progresso?.originalPlan.find((p) => p.date === x.dia)?.quota;
                  return (
                    <tr key={x.dia}>
                      <td className="num">{diaCurto(x.dia)} <span className="small muted">{new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${x.dia}T00:00:00Z`))}</span></td>
                      <td>{TIPO_ROTULO[x.tipo]}{x.tipo === 'trabalho' && x.expediente ? ` · ${x.expediente === 'remoto' ? 'remoto' : 'presencial'}` : ''}</td>
                      <td className="num">{cota ?? '—'}</td>
                      <td>
                        <form action={ajustarDia} className="inline-form" style={{ justifyContent: 'flex-end', width: '100%' }}>
                          <input type="hidden" name="member_id" value={foco} /><input type="hidden" name="dia" value={x.dia} />
                          <label className="sr" htmlFor={`t-${x.dia}`}>Situação de {x.dia}</label>
                          <select id={`t-${x.dia}`} name="tipo" defaultValue={x.tipo} style={{ width: 130 }}>{Object.entries(TIPO_ROTULO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                          <label className="sr" htmlFor={`e-${x.dia}`}>Expediente de {x.dia}</label>
                          <select id={`e-${x.dia}`} name="expediente" defaultValue={x.expediente ?? 'presencial'} style={{ width: 130 }}><option value="presencial">Presencial</option><option value="remoto">Remoto</option></select>
                          <button className="btn btn--ghost btn--sm" type="submit">Salvar</button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
        </section>
      )}

      <section className="card" aria-labelledby="hist">
        <div className="card__head"><h2 id="hist">Histórico de alterações</h2></div>
        {d.historico.length === 0 ? <p className="small muted">Nenhuma meta registrada neste mês.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Quando</th><th>Meta de</th><th>Produto</th><th className="r">Valor</th><th className="r">Versão</th><th>Justificativa</th><th>Por</th></tr></thead>
            <tbody>{d.historico.map((h) => (
              <tr key={h.id}><td className="num small">{dataHora(h.criado_em)}</td><td>{h.member_id ? d.membros.find((m) => m.id === h.member_id)?.nome ?? 'Colaborador' : 'Institucional'}</td><td className="small">{h.produto === 'tecnico' ? 'Técnicos' : h.produto === 'rapido' ? 'Rápidos' : 'Todos'}</td><td className="r num">{h.meta}</td><td className="r num">{h.versao}</td><td className="small">{h.justificativa ?? '—'}</td><td className="small">{h.autor ?? '—'}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
