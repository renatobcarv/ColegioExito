import { randomUUID } from 'node:crypto';
import { contexto, podeCadastrar, podeConfirmar, veEquipe } from '@/server/session';
import { listarMatriculas, membrosDaUnidade, mesValido, ofertasAtivas, type FiltrosMatricula } from '@/server/queries';
import { avancarMatricula, cancelarMatricula, confirmarMatricula, criarMatricula } from '@/server/actions';
import { Empty, Flash, STATUS_ROTULO, StatusBadge, brl, dataHora, telefone } from '@/components/ui';

export const metadata = { title: 'Matrículas' };

const PROXIMA: Record<string, { para: string; rotulo: string } | undefined> = {
  rascunho: { para: 'contrato_pendente', rotulo: 'Contrato enviado' },
  contrato_pendente: { para: 'pagamento_pendente', rotulo: 'Contrato assinado' },
  pagamento_pendente: { para: 'validacao', rotulo: 'Pagamento informado' },
};

export default async function Matriculas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const equipe = veEquipe(ctx.membro.papel);
  const confirma = podeConfirmar(ctx.membro.papel);
  const f: FiltrosMatricula = {
    mes: sp.mes ? mesValido(sp.mes) : undefined,
    membro: equipe && sp.membro && /^[0-9a-f-]{36}$/.test(sp.membro) ? sp.membro : undefined,
    produto: sp.produto === 'tecnico' || sp.produto === 'rapido' ? sp.produto : undefined,
    expediente: sp.expediente === 'presencial' || sp.expediente === 'remoto' ? sp.expediente : undefined,
    status: sp.status && STATUS_ROTULO[sp.status] ? sp.status : undefined,
    periodo: sp.periodo === 'confirmacao' ? 'confirmacao' : 'criacao',
  };
  const [linhas, ofertas, membros] = await Promise.all([listarMatriculas(ctx, f), ofertasAtivas(ctx), equipe ? membrosDaUnidade(ctx) : Promise.resolve([])]);
  const vendedores = membros.filter((m) => m.papel === 'matriculador');
  const chave = randomUUID(); // mesma chave em reenvio/duplo clique = mesma matrícula
  const voltar = '/matriculas';

  return (
    <div className="stack">
      <header className="page-head">
        <div><p className="eyebrow">Operação comercial</p><h1>Matrículas</h1></div>
        {ctx.membro.dados_sinteticos && <span className="demo">Dados fictícios de demonstração</span>}
      </header>
      <Flash ok={sp.ok} erro={sp.erro} />

      {podeCadastrar(ctx.membro.papel) && (
        <section className="card">
          <details open={sp.novo === '1'}>
            <summary className="btn btn--primary" style={{ width: 'fit-content' }}>Nova matrícula</summary>
            <form action={criarMatricula} className="form" style={{ marginTop: 16 }} aria-label="Cadastro rápido de matrícula">
              <input type="hidden" name="chave" value={chave} />
              <div className="form-grid">
                <label className="f">Nome do aluno<input name="aluno" required minLength={3} maxLength={150} autoComplete="off" /></label>
                <label className="f">Celular com DDD<input name="telefone" required inputMode="tel" placeholder="(61) 99999-0000" /></label>
                <label className="f">E-mail <small>opcional</small><input name="email" type="email" /></label>
                <label className="f">Curso e oferta
                  <select name="offer_id" required>
                    {ofertas.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.curso} · {o.produto === 'tecnico' ? `${brl(Number(o.matricula_cents))} + ${o.parcelas}× ${brl(Number(o.mensalidade_cents))}` : brl(Number(o.matricula_cents))}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="f">Parcelas <small>técnico; vazio = padrão da oferta</small><input name="parcelas" type="number" min={1} max={120} /></label>
                <label className="f">Expediente
                  <select name="expediente" defaultValue="presencial"><option value="presencial">Presencial</option><option value="remoto">Remoto (home office)</option></select>
                </label>
                <label className="f">Etapa inicial
                  <select name="status" defaultValue="pagamento_pendente">
                    <option value="rascunho">Rascunho</option><option value="contrato_pendente">Contrato pendente</option><option value="pagamento_pendente">Pagamento pendente</option>
                  </select>
                </label>
                {equipe && (
                  <label className="f">Responsável principal
                    <select name="responsavel_id" defaultValue="">
                      <option value="">Eu ({ctx.membro.nome})</option>
                      {vendedores.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <label className="f">Observação <small>opcional</small><textarea name="observacao" rows={2} maxLength={1000} /></label>
              <div><button className="btn btn--primary" type="submit">Registrar matrícula</button></div>
              <p className="small muted">O preço e a comissão ficam gravados como estão hoje na oferta. Mudanças de preço depois não alteram este contrato.</p>
            </form>
          </details>
        </section>
      )}

      <section className="card">
        <form className="filters" method="get" aria-label="Filtros">
          <label className="f">Mês<input type="month" name="mes" defaultValue={f.mes ?? ''} /></label>
          <label className="f">Data
            <select name="periodo" defaultValue={f.periodo}><option value="criacao">Do registro</option><option value="confirmacao">Da confirmação</option></select>
          </label>
          {equipe && (
            <label className="f">Matriculador
              <select name="membro" defaultValue={f.membro ?? ''}><option value="">Todos</option>{vendedores.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
            </label>
          )}
          <label className="f">Produto
            <select name="produto" defaultValue={f.produto ?? ''}><option value="">Todos</option><option value="tecnico">Técnico</option><option value="rapido">Rápido</option></select>
          </label>
          <label className="f">Expediente
            <select name="expediente" defaultValue={f.expediente ?? ''}><option value="">Todos</option><option value="presencial">Presencial</option><option value="remoto">Remoto</option></select>
          </label>
          <label className="f">Status
            <select name="status" defaultValue={f.status ?? ''}><option value="">Todos</option>{Object.entries(STATUS_ROTULO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <button className="btn btn--ghost" type="submit">Filtrar</button>
        </form>

        {linhas.length === 0 ? (
          <Empty img="no-results" titulo="Nenhuma matrícula com estes filtros" />
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr">Matrículas ({linhas.length})</caption>
              <thead>
                <tr><th>Aluno</th><th>Curso</th><th>Responsável</th><th>Expediente</th><th>Status</th><th className="r">Contrato</th><th className="r">Registro</th><th className="r">Ações</th></tr>
              </thead>
              <tbody>
                {linhas.map((m) => {
                  const prox = PROXIMA[m.status];
                  const aberta = !['confirmada', 'cancelada', 'estornada'].includes(m.status);
                  return (
                    <tr key={m.id} id={`m-${m.id}`} style={sp.foco === m.id ? { background: '#EEF3FF' } : undefined}>
                      <td><strong>{m.aluno}</strong><br /><span className="small muted num">{telefone(m.telefone)}</span></td>
                      <td>{m.curso}<br /><span className="small muted">{m.produto === 'tecnico' ? 'Técnico' : 'Rápido'}</span></td>
                      <td>{m.responsavel}</td>
                      <td>{m.expediente === 'remoto' ? 'Remoto' : 'Presencial'}</td>
                      <td><StatusBadge status={m.status} /></td>
                      <td className="r num small">
                        {brl(Number(m.matricula_cents))}
                        {m.produto === 'tecnico' && <><br />{m.parcelas}× {brl(Number(m.mensalidade_cents))}</>}
                      </td>
                      <td className="r num small">{dataHora(m.criado_em)}{m.confirmado_em && <><br />conf. {dataHora(m.confirmado_em)}</>}</td>
                      <td>
                        <div className="actions">
                          {prox && (
                            <form action={avancarMatricula}>
                              <input type="hidden" name="id" value={m.id} /><input type="hidden" name="para" value={prox.para} /><input type="hidden" name="voltar" value={voltar} />
                              <button className="btn btn--ghost btn--sm" type="submit">{prox.rotulo}</button>
                            </form>
                          )}
                          {confirma && (m.status === 'pagamento_pendente' || m.status === 'validacao') && (
                            <form action={confirmarMatricula}>
                              <input type="hidden" name="id" value={m.id} /><input type="hidden" name="voltar" value={voltar} />
                              <button className="btn btn--primary btn--sm" type="submit">Confirmar</button>
                            </form>
                          )}
                          {confirma && m.status !== 'cancelada' && m.status !== 'estornada' && (
                            <details className="more">
                              <summary className="btn btn--danger btn--sm">{aberta ? 'Cancelar' : 'Estornar'}</summary>
                              <form action={cancelarMatricula} className="inline-form" style={{ marginTop: 6 }}>
                                <input type="hidden" name="id" value={m.id} /><input type="hidden" name="voltar" value={voltar} />
                                <label className="sr" htmlFor={`mot-${m.id}`}>Motivo</label>
                                <input id={`mot-${m.id}`} name="motivo" required minLength={5} placeholder="Motivo" style={{ minWidth: 180 }} />
                                <button className="btn btn--danger btn--sm" type="submit">OK</button>
                              </form>
                            </details>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
