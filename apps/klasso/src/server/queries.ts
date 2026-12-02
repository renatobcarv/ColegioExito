import 'server-only';
import { asUser, type Tx } from '@/lib/db';
import { addDays, monthDays, todaySP, type ISODate } from '@/domain/dates';
import { progress, reconcile, type Progress } from '@/domain/goals';
import { summarize, type ContractSnapshot } from '@/domain/finance';
import type { Contexto } from './session';

// ---------------------------------------------------------------- mês de referência
export function mesAtual(): string {
  return todaySP().slice(0, 7);
}
export function mesValido(v: string | undefined | null): string {
  return v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : mesAtual();
}
export function limitesMes(mes: string) {
  const dias = monthDays(mes);
  return { de: dias[0]!, ate: dias.at(-1)! };
}
/** "Hoje" para o cálculo de ritmo: mês passado → depois do fim; mês futuro → primeiro dia. */
export function hojeNoMes(mes: string): ISODate {
  const hoje = todaySP();
  const { de, ate } = limitesMes(mes);
  if (hoje < de) return de;
  if (hoje > ate) return addDays(ate, 1);
  return hoje;
}

// ---------------------------------------------------------------- metas
type MetaVigente = { id: string; member_id: string | null; meta: number; versao: number };

async function metaVigente(tx: Tx, branch: string, member: string | null, mes: string, produto: Produto | null = null): Promise<MetaVigente | null> {
  const [r] = await tx<MetaVigente[]>`
    select id, member_id, meta, versao from klasso.metas_vigentes
    where branch_id = ${branch} and member_id is not distinct from ${member} and mes = ${mes + '-01'}::date
      and produto is not distinct from ${produto}::klasso.produto`;
  return r ?? null;
}

export type Produto = 'tecnico' | 'rapido';
export const PRODUTOS: Produto[] = ['tecnico', 'rapido'];
export type MetaProduto = { produto: Produto; meta: MetaVigente; progresso: Progress };
export type Painel = { meta: MetaVigente | null; progresso: Progress | null; diasDefinidos: number; produtos: MetaProduto[]; dias: string[] };

/** Metas por produto (opcionais): só as que foram definidas, com o mesmo calendário. */
async function porProduto(tx: Tx, branch: string, member: string | null, mes: string, dias: string[], conf: { dia: string; produto: Produto; total: number }[]): Promise<MetaProduto[]> {
  const out: MetaProduto[] = [];
  for (const produto of PRODUTOS) {
    const meta = await metaVigente(tx, branch, member, mes, produto);
    if (!meta) continue;
    const porDiaP: Record<string, number> = {};
    for (const c of conf) if (c.produto === produto) porDiaP[c.dia] = (porDiaP[c.dia] ?? 0) + c.total;
    out.push({ produto, meta, progresso: progress({ target: meta.meta, availableDays: dias, confirmedByDay: porDiaP, today: hojeNoMes(mes) }) });
  }
  return out;
}

export async function progressoIndividual(ctx: Contexto, memberId: string, mes: string): Promise<Painel> {
  const { de, ate } = limitesMes(mes);
  return asUser(ctx.userId, async (tx) => {
    const meta = await metaVigente(tx, ctx.membro.branch_id, memberId, mes);
    const dias = (await tx<{ dia: string }[]>`
      select dia::text from klasso.calendar_days where member_id = ${memberId} and tipo = 'trabalho' and dia between ${de} and ${ate} order by dia`).map((d) => d.dia);
    const conf = await tx<{ dia: string; produto: Produto; total: number }[]>`
      select confirmado_dia::text as dia, produto, count(*)::int as total from klasso.enrollments
      where responsavel_id = ${memberId} and status = 'confirmada' and confirmado_dia between ${de} and ${ate}
      group by confirmado_dia, produto`;
    const produtos = await porProduto(tx, ctx.membro.branch_id, memberId, mes, dias, conf);
    if (!meta) return { meta: null, progresso: null, diasDefinidos: dias.length, produtos, dias };
    const totalDia: Record<string, number> = {};
    for (const c of conf) totalDia[c.dia] = (totalDia[c.dia] ?? 0) + c.total;
    const p = progress({ target: meta.meta, availableDays: dias, confirmedByDay: totalDia, today: hojeNoMes(mes) });
    return { meta, progresso: p, diasDefinidos: dias.length, produtos, dias };
  });
}

export async function progressoInstitucional(ctx: Contexto, mes: string): Promise<Painel> {
  const { de, ate } = limitesMes(mes);
  return asUser(ctx.userId, async (tx) => {
    const meta = await metaVigente(tx, ctx.membro.branch_id, null, mes);
    const dias = (await tx<{ dia: string }[]>`select dia::text from klasso.dias_uteis_unidade(${ctx.membro.branch_id}, ${de}, ${ate})`).map((d) => d.dia);
    const conf = await tx<{ dia: string; produto: Produto; total: number }[]>`
      select dia::text, produto, total from klasso.confirmadas_por_dia_produto(${ctx.membro.branch_id}, ${de}, ${ate})`;
    const produtos = await porProduto(tx, ctx.membro.branch_id, null, mes, dias, conf);
    if (!meta) return { meta: null, progresso: null, diasDefinidos: dias.length, produtos, dias };
    const totalDia: Record<string, number> = {};
    for (const c of conf) totalDia[c.dia] = (totalDia[c.dia] ?? 0) + c.total;
    const p = progress({ target: meta.meta, availableDays: dias, confirmedByDay: totalDia, today: hojeNoMes(mes) });
    return { meta, progresso: p, diasDefinidos: dias.length, produtos, dias };
  });
}

// ---------------------------------------------------------------- matrículas
export type FiltrosMatricula = {
  mes?: string;
  membro?: string;
  produto?: 'tecnico' | 'rapido';
  expediente?: 'presencial' | 'remoto';
  status?: string;
  periodo?: 'criacao' | 'confirmacao';
};

export type LinhaMatricula = {
  id: string;
  aluno: string;
  telefone: string;
  curso: string;
  produto: 'tecnico' | 'rapido';
  expediente: 'presencial' | 'remoto';
  status: string;
  responsavel: string;
  responsavel_id: string;
  matricula_cents: string;
  mensalidade_cents: string;
  parcelas: number;
  criado_em: Date;
  confirmado_em: Date | null;
};

const STATUS = ['rascunho', 'contrato_pendente', 'pagamento_pendente', 'validacao', 'confirmada', 'cancelada', 'estornada'];

export async function listarMatriculas(ctx: Contexto, f: FiltrosMatricula, limite = 200): Promise<LinhaMatricula[]> {
  const mes = f.mes ? mesValido(f.mes) : null;
  const { de, ate } = mes ? limitesMes(mes) : { de: null, ate: null };
  const status = f.status && STATUS.includes(f.status) ? f.status : null;
  const porConfirmacao = f.periodo === 'confirmacao';
  return asUser(ctx.userId, (tx) => tx<LinhaMatricula[]>`
    select e.id, c.nome as aluno, c.telefone, e.curso_nome as curso, e.produto, e.expediente, e.status,
           m.nome as responsavel, e.responsavel_id, e.matricula_cents, e.mensalidade_cents, e.parcelas, e.criado_em, e.confirmado_em
    from klasso.enrollments e
    join klasso.contacts c on c.id = e.contact_id
    join klasso.members m on m.id = e.responsavel_id
    where e.branch_id = ${ctx.membro.branch_id}
      and (${f.membro ?? null}::uuid is null or e.responsavel_id = ${f.membro ?? null}::uuid)
      and (${f.produto ?? null}::klasso.produto is null or e.produto = ${f.produto ?? null}::klasso.produto)
      and (${f.expediente ?? null}::klasso.expediente is null or e.expediente = ${f.expediente ?? null}::klasso.expediente)
      and (${status}::klasso.status_matricula is null or e.status = ${status}::klasso.status_matricula)
      and (${de}::date is null or (
            case when ${porConfirmacao} then e.confirmado_dia between ${de}::date and ${ate}::date
                 else (e.criado_em at time zone 'America/Sao_Paulo')::date between ${de}::date and ${ate}::date end))
    order by e.criado_em desc
    limit ${limite}`);
}

export async function pendenciasMinhas(ctx: Contexto) {
  return asUser(ctx.userId, (tx) => tx<{ id: string; aluno: string; curso: string; status: string; criado_em: Date }[]>`
    select e.id, c.nome as aluno, e.curso_nome as curso, e.status, e.criado_em
    from klasso.enrollments e join klasso.contacts c on c.id = e.contact_id
    where e.responsavel_id = ${ctx.membro.id} and e.status in ('rascunho', 'contrato_pendente', 'pagamento_pendente', 'validacao')
    order by case e.status when 'validacao' then 1 when 'pagamento_pendente' then 2 when 'contrato_pendente' then 3 else 4 end, e.criado_em
    limit 8`);
}

export async function comissaoPropria(ctx: Contexto, mes: string) {
  const { de, ate } = limitesMes(mes);
  const [r] = await asUser(ctx.userId, (tx) => tx<{ total: string | null; qtd: number }[]>`
    select sum(valor_cents)::text as total, count(*) filter (where tipo = 'comissao')::int as qtd
    from klasso.commissions
    where member_id = ${ctx.membro.id} and (criado_em at time zone 'America/Sao_Paulo')::date between ${de} and ${ate}`);
  return { totalCents: Number(r?.total ?? 0), quantidade: r?.qtd ?? 0 };
}

export async function ofertasAtivas(ctx: Contexto) {
  return asUser(ctx.userId, (tx) => tx<{ id: string; curso: string; produto: 'tecnico' | 'rapido'; oferta: string; matricula_cents: string; mensalidade_cents: string; parcelas: number }[]>`
    select o.id, c.nome as curso, c.produto, o.nome as oferta, o.matricula_cents, o.mensalidade_cents, o.parcelas
    from klasso.course_offers o join klasso.courses c on c.id = o.course_id
    where o.branch_id = ${ctx.membro.branch_id} and o.ativo and c.ativo
    order by c.produto, c.nome`);
}

export async function membrosDaUnidade(ctx: Contexto) {
  return asUser(ctx.userId, (tx) => tx<{ id: string; nome: string; papel: string }[]>`
    select id, nome, papel from klasso.members where branch_id = ${ctx.membro.branch_id} and ativo order by papel, nome`);
}

// ---------------------------------------------------------------- painel da gestão
export type LinhaVendedor = {
  id: string;
  nome: string;
  meta: number | null;
  progresso: Progress | null;
  pendentes: number;
  presencial: number;
  remoto: number;
};

export async function painelGestao(ctx: Contexto, f: FiltrosMatricula & { mes: string }) {
  const mes = mesValido(f.mes);
  const { de, ate } = limitesMes(mes);
  const hoje = hojeNoMes(mes);
  const produto = f.produto ?? null;
  const expediente = f.expediente ?? null;

  return asUser(ctx.userId, async (tx) => {
    const vendedores = await tx<{ id: string; nome: string }[]>`
      select id, nome from klasso.members where branch_id = ${ctx.membro.branch_id} and ativo and papel = 'matriculador'
        and (${f.membro ?? null}::uuid is null or id = ${f.membro ?? null}::uuid)
      order by nome`;
    const metas = await tx<{ member_id: string | null; meta: number }[]>`
      select member_id, meta from klasso.metas_vigentes where branch_id = ${ctx.membro.branch_id} and mes = ${mes + '-01'}::date and produto is null`;
    const dias = await tx<{ member_id: string; dia: string }[]>`
      select member_id, dia::text from klasso.calendar_days where branch_id = ${ctx.membro.branch_id} and tipo = 'trabalho' and dia between ${de} and ${ate}`;
    const conf = await tx<{ responsavel_id: string; dia: string; expediente: string; total: number }[]>`
      select responsavel_id, confirmado_dia::text as dia, expediente, count(*)::int total
      from klasso.enrollments
      where branch_id = ${ctx.membro.branch_id} and status = 'confirmada' and confirmado_dia between ${de} and ${ate}
        and (${produto}::klasso.produto is null or produto = ${produto}::klasso.produto)
        and (${expediente}::klasso.expediente is null or expediente = ${expediente}::klasso.expediente)
      group by responsavel_id, confirmado_dia, expediente`;
    const pend = await tx<{ responsavel_id: string; n: number }[]>`
      select responsavel_id, count(*)::int n from klasso.enrollments
      where branch_id = ${ctx.membro.branch_id} and status in ('contrato_pendente', 'pagamento_pendente', 'validacao')
      group by responsavel_id`;

    const linhas: LinhaVendedor[] = vendedores.map((v) => {
      const meta = metas.find((m) => m.member_id === v.id)?.meta ?? null;
      const meusDias = dias.filter((d) => d.member_id === v.id).map((d) => d.dia);
      const minhas = conf.filter((c) => c.responsavel_id === v.id);
      const porDiaV: Record<string, number> = {};
      for (const c of minhas) porDiaV[c.dia] = (porDiaV[c.dia] ?? 0) + c.total;
      return {
        id: v.id,
        nome: v.nome,
        meta,
        progresso: meta === null ? null : progress({ target: meta, availableDays: meusDias, confirmedByDay: porDiaV, today: hoje }),
        pendentes: pend.find((p) => p.responsavel_id === v.id)?.n ?? 0,
        presencial: minhas.filter((c) => c.expediente === 'presencial').reduce((s, c) => s + c.total, 0),
        remoto: minhas.filter((c) => c.expediente === 'remoto').reduce((s, c) => s + c.total, 0),
      };
    });

    // institucional (todas as matrículas confirmadas da unidade, de todos os expedientes; filtros aplicados)
    const metaInst = metas.find((m) => m.member_id === null)?.meta ?? null;
    const diasUnidade = [...new Set(dias.map((d) => d.dia))].sort();
    const confInst: Record<string, number> = {};
    for (const c of conf) if (!f.membro || c.responsavel_id === f.membro) confInst[c.dia] = (confInst[c.dia] ?? 0) + c.total;
    const institucional = metaInst === null ? null : progress({ target: metaInst, availableDays: diasUnidade, confirmedByDay: confInst, today: hoje });

    // metas por produto (unidade, ou do matriculador filtrado), sempre com os filtros de expediente
    const confProd = await tx<{ dia: string; produto: Produto; total: number }[]>`
      select confirmado_dia::text as dia, produto, count(*)::int total from klasso.enrollments
      where branch_id = ${ctx.membro.branch_id} and status = 'confirmada' and confirmado_dia between ${de} and ${ate}
        and (${f.membro ?? null}::uuid is null or responsavel_id = ${f.membro ?? null}::uuid)
        and (${expediente}::klasso.expediente is null or expediente = ${expediente}::klasso.expediente)
      group by confirmado_dia, produto`;
    const diasProduto = f.membro ? dias.filter((d) => d.member_id === f.membro).map((d) => d.dia) : diasUnidade;
    const produtos = await porProduto(tx, ctx.membro.branch_id, f.membro ?? null, mes, diasProduto.sort(), confProd);
    const conciliacao = metaInst === null ? null : reconcile(metaInst, metas.filter((m) => m.member_id !== null).map((m) => m.meta));

    // receitas das matrículas confirmadas no mês (snapshot do contrato) e dinheiro efetivo
    const contratos = await tx<{ produto: 'tecnico' | 'rapido'; matricula_cents: string; mensalidade_cents: string; parcelas: number; comissao_cents: string }[]>`
      select produto, matricula_cents, mensalidade_cents, parcelas, comissao_cents from klasso.enrollments
      where branch_id = ${ctx.membro.branch_id} and status = 'confirmada' and confirmado_dia between ${de} and ${ate}
        and (${f.membro ?? null}::uuid is null or responsavel_id = ${f.membro ?? null}::uuid)
        and (${produto}::klasso.produto is null or produto = ${produto}::klasso.produto)
        and (${expediente}::klasso.expediente is null or expediente = ${expediente}::klasso.expediente)`;
    const snap: ContractSnapshot[] = contratos.map((c) => ({
      kind: c.produto,
      enrollmentFeeCents: Number(c.matricula_cents),
      monthlyFeeCents: Number(c.mensalidade_cents),
      installments: c.parcelas,
      commissionCents: Number(c.comissao_cents),
    }));
    const resumo = summarize(snap);
    const [dinheiro] = await tx<{ recebido: string | null; estornos: number; comissoes: string | null }[]>`
      select
        (select sum(p.valor_cents)::text from klasso.payments p join klasso.enrollments e on e.id = p.enrollment_id
          where p.branch_id = ${ctx.membro.branch_id} and p.tipo = 'pagamento'
            and (p.pago_em at time zone 'America/Sao_Paulo')::date between ${de} and ${ate}
            and (${f.membro ?? null}::uuid is null or e.responsavel_id = ${f.membro ?? null}::uuid)) as recebido,
        (select count(*)::int from klasso.enrollments where branch_id = ${ctx.membro.branch_id} and status = 'estornada'
            and (estornado_em at time zone 'America/Sao_Paulo')::date between ${de} and ${ate}
            and (${f.membro ?? null}::uuid is null or responsavel_id = ${f.membro ?? null}::uuid)) as estornos,
        (select sum(valor_cents)::text from klasso.commissions where branch_id = ${ctx.membro.branch_id}
            and (criado_em at time zone 'America/Sao_Paulo')::date between ${de} and ${ate}
            and (${f.membro ?? null}::uuid is null or member_id = ${f.membro ?? null}::uuid)) as comissoes`;

    return {
      mes,
      linhas,
      produtos,
      institucional,
      metaInstitucional: metaInst,
      conciliacao,
      resumo,
      recebidoCents: Number(dinheiro?.recebido ?? 0),
      estornos: dinheiro?.estornos ?? 0,
      // RLS devolve só as comissões que o usuário pode ver; o painel só mostra para quem vê financeiro
      comissoesCents: Number(dinheiro?.comissoes ?? 0),
      expedientes: {
        presencial: conf.filter((c) => c.expediente === 'presencial' && (!f.membro || c.responsavel_id === f.membro)).reduce((s, c) => s + c.total, 0),
        remoto: conf.filter((c) => c.expediente === 'remoto' && (!f.membro || c.responsavel_id === f.membro)).reduce((s, c) => s + c.total, 0),
      },
    };
  });
}

// ---------------------------------------------------------------- tela de metas
export async function metasDoMes(ctx: Contexto, mes: string) {
  const { de, ate } = limitesMes(mes);
  return asUser(ctx.userId, async (tx) => {
    const membros = await tx<{ id: string; nome: string }[]>`
      select id, nome from klasso.members where branch_id = ${ctx.membro.branch_id} and ativo and papel = 'matriculador' order by nome`;
    const vigentes = await tx<{ member_id: string | null; meta: number; versao: number; produto: Produto | null }[]>`
      select member_id, meta, versao, produto from klasso.metas_vigentes where branch_id = ${ctx.membro.branch_id} and mes = ${mes + '-01'}::date`;
    const historico = await tx<{ id: string; member_id: string | null; meta: number; versao: number; produto: Produto | null; justificativa: string | null; criado_em: Date; autor: string | null }[]>`
      select g.id, g.member_id, g.meta, g.versao, g.produto, g.justificativa, g.criado_em, m.nome as autor
      from klasso.monthly_goals g left join klasso.members m on m.id = g.criado_por
      where g.branch_id = ${ctx.membro.branch_id} and g.mes = ${mes + '-01'}::date
      order by g.criado_em desc limit 50`;
    const dias = await tx<{ member_id: string; trabalho: number; folgas: number; remoto: number }[]>`
      select member_id, count(*) filter (where tipo = 'trabalho')::int trabalho, count(*) filter (where tipo <> 'trabalho')::int folgas,
             count(*) filter (where tipo = 'trabalho' and expediente = 'remoto')::int remoto
      from klasso.calendar_days where branch_id = ${ctx.membro.branch_id} and dia between ${de} and ${ate} group by member_id`;
    return { membros, vigentes, historico, dias };
  });
}

export async function diasCalendario(ctx: Contexto, memberId: string, mes: string) {
  const { de, ate } = limitesMes(mes);
  return asUser(ctx.userId, (tx) => tx<{ dia: string; tipo: string; expediente: string | null }[]>`
    select dia::text, tipo, expediente from klasso.calendar_days where member_id = ${memberId} and dia between ${de} and ${ate} order by dia`);
}

// ---------------------------------------------------------------- painel de TV (sem dados de alunos)
export async function ultimasConfirmadas(ctx: Contexto, limite = 6) {
  return asUser(ctx.userId, (tx) => tx<{ id: string; curso: string; produto: Produto; vendedor: string; expediente: string; confirmado_em: Date }[]>`
    select e.id, e.curso_nome as curso, e.produto, m.nome as vendedor, e.expediente, e.confirmado_em
    from klasso.enrollments e join klasso.members m on m.id = e.responsavel_id
    where e.branch_id = ${ctx.membro.branch_id} and e.status = 'confirmada'
    order by e.confirmado_em desc limit ${limite}`);
}
