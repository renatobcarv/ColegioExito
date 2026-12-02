// Testes das regras de negócio e de acesso NO BANCO, executando como cada usuário fictício
// pela mesma camada que o app usa (asUser → papel authenticated + auth.uid()).
// Pré-requisito: npm run db:local (banco local recriado com migrations + seed sintético).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres from 'postgres';

// O app conecta como "klasso_app" (privilégio mínimo, db/migrations/0004). Preparação e limpeza usam o administrador.
process.env.KLASSO_DATABASE_URL ??= 'postgres://klasso_app@localhost:55432/klasso';
const { asUser, asService, sql, traduzErro } = await import('@/lib/db');
const admin = postgres(process.env.KLASSO_TEST_ADMIN_URL ?? 'postgres://postgres@localhost:55432/klasso', { max: 2, onnotice: () => {} });
const adm = <T,>(fn: (tx: postgres.TransactionSql) => Promise<T>) => admin.begin(fn) as Promise<T>;

const U = {
  henrique: '30000000-0000-4000-8000-000000000001',
  coord: '30000000-0000-4000-8000-000000000002',
  ana: '30000000-0000-4000-8000-000000000003',
  bruno: '30000000-0000-4000-8000-000000000004',
  carla: '30000000-0000-4000-8000-000000000005',
  fin: '30000000-0000-4000-8000-000000000006',
};
const M = Object.fromEntries(Object.entries(U).map(([k, v]) => [k, '4' + v.slice(1)])) as Record<keyof typeof U, string>;
const BR = '20000000-0000-4000-8000-000000000001';
const OF_TEC = '60000000-0000-4000-8000-000000000001';
const OF_RAP = '60000000-0000-4000-8000-000000000004';
let seq = 0;
const chave = () => `teste-${Date.now()}-${++seq}-${Math.random().toString(36).slice(2, 8)}`;
const tel = () => `619${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function erroDe(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return traduzErro(e)?.codigo ?? (e as { code?: string }).code ?? 'erro';
  }
  return null;
}

async function criar(user: string, extra: Record<string, unknown> = {}) {
  const p = { branch_id: BR, chave_idempotencia: chave(), offer_id: OF_TEC, expediente: 'presencial', status: 'pagamento_pendente', contato: { nome: 'Aluno Teste', telefone: tel() }, ...extra };
  const [r] = await asUser(user, (tx) => tx`select klasso.criar_matricula(${tx.json(p as never)}) as id`);
  return r!.id as string;
}

beforeAll(async () => {
  // garante banco do teste limpo de execuções anteriores (somente dados de teste)
  await adm(async (tx) => {
    await tx`delete from klasso.enrollment_events where enrollment_id in (select id from klasso.enrollments where chave_idempotencia like 'teste-%')`;
    await tx`delete from klasso.commissions where enrollment_id in (select id from klasso.enrollments where chave_idempotencia like 'teste-%')`;
    await tx`delete from klasso.payments where enrollment_id in (select id from klasso.enrollments where chave_idempotencia like 'teste-%')`;
    await tx`delete from klasso.enrollment_contributors where enrollment_id in (select id from klasso.enrollments where chave_idempotencia like 'teste-%')`;
    await tx`delete from klasso.enrollments where chave_idempotencia like 'teste-%'`;
  });
});
afterAll(async () => {
  await sql().end();
  await admin.end();
});

describe('acesso entre usuários', () => {
  it('matriculador A não vê a carteira de B; gestão vê tudo', async () => {
    const id = await criar(U.ana);
    const vê = async (u: string) => (await asUser(u, (tx) => tx`select id from klasso.enrollments where id = ${id}`)).length;
    expect(await vê(U.ana)).toBe(1);
    expect(await vê(U.bruno)).toBe(0);
    expect(await vê(U.carla)).toBe(0);
    expect(await vê(U.henrique)).toBe(1);
    expect(await vê(U.coord)).toBe(1);
    expect(await vê(U.fin)).toBe(1);
    // contato (telefone) de A também não aparece para B
    const contatosB = await asUser(U.bruno, (tx) => tx`select c.id from klasso.contacts c join klasso.enrollments e on e.contact_id = c.id where e.id = ${id}`);
    expect(contatosB).toHaveLength(0);
  });

  it('matriculador não registra matrícula em nome de outro, não confirma e não define metas', async () => {
    expect(await erroDe(criar(U.ana, { responsavel_id: M.bruno }))).toBe('sem_permissao');
    const id = await criar(U.ana);
    expect(await erroDe(asUser(U.ana, (tx) => tx`select klasso.confirmar_matricula(${id})`))).toBe('sem_permissao');
    expect(await erroDe(asUser(U.ana, (tx) => tx`select klasso.definir_meta(${BR}, ${M.ana}, current_date, 99)`))).toBe('sem_permissao');
    expect(await erroDe(asUser(U.ana, (tx) => tx`insert into klasso.enrollments (id) values (gen_random_uuid())`))).toBe('sem_permissao');
    expect(await erroDe(asUser(U.ana, (tx) => tx`update klasso.monthly_goals set meta = 0`))).toBe('sem_permissao');
  });

  it('comissão: cada um vê só a sua; coordenação não vê a de terceiros; gestão e financeiro veem', async () => {
    const id = await criar(U.ana);
    await asUser(U.henrique, (tx) => tx`select klasso.confirmar_matricula(${id})`);
    const ver = async (u: string) => (await asUser(u, (tx) => tx`select valor_cents from klasso.commissions where enrollment_id = ${id}`)).length;
    expect(await ver(U.ana)).toBe(1);
    expect(await ver(U.bruno)).toBe(0);
    expect(await ver(U.coord)).toBe(0);
    expect(await ver(U.henrique)).toBe(1);
    expect(await ver(U.fin)).toBe(1);
  });

  it('calendário de outro colaborador não aparece para matriculador', async () => {
    const r = await asUser(U.ana, (tx) => tx`select distinct member_id from klasso.calendar_days`);
    expect(r.map((x) => x.member_id)).toEqual([M.ana]);
  });

  it('isolamento entre organizações: membro de outra unidade não vê nada da TEC Mais', async () => {
    const outro = '30000000-0000-4000-8000-0000000000ff';
    await adm(async (tx) => {
      await tx`insert into auth.users (id, email) values (${outro}, 'outra@klasso.test') on conflict do nothing`;
      await tx`insert into klasso.organizations (id, nome, slug, dados_sinteticos) values ('10000000-0000-4000-8000-0000000000ff', 'Outra (teste)', 'outra-teste', true) on conflict do nothing`;
      await tx`insert into klasso.branches (id, organization_id, nome, dados_sinteticos) values ('20000000-0000-4000-8000-0000000000ff', '10000000-0000-4000-8000-0000000000ff', 'Outra unidade (teste)', true) on conflict do nothing`;
      await tx`insert into klasso.members (organization_id, branch_id, user_id, nome, email, papel) values ('10000000-0000-4000-8000-0000000000ff', '20000000-0000-4000-8000-0000000000ff', ${outro}, 'Gestor de outra unidade', 'outra@klasso.test', 'gestor') on conflict do nothing`;
    });
    const n = await asUser(outro, async (tx) => {
      const [a] = await tx`select count(*)::int n from klasso.enrollments`;
      const [b] = await tx`select count(*)::int n from klasso.members where branch_id = ${BR}`;
      const [c] = await tx`select count(*)::int n from klasso.monthly_goals where branch_id = ${BR}`;
      return a!.n + b!.n + c!.n;
    });
    expect(n).toBe(0);
    expect(await erroDe(asUser(outro, (tx) => tx`select klasso.criar_matricula(${tx.json({ branch_id: BR, chave_idempotencia: chave(), offer_id: OF_TEC, expediente: 'presencial', contato: { nome: 'X Y', telefone: tel() } } as never)})`))).toBe('sem_acesso');
  });

  it('visitante sem login (anon) não lê nada', async () => {
    const r = await erroDe(admin.begin(async (tx) => {
      await tx.unsafe('set local role anon');
      return tx`select * from klasso.enrollments limit 1`;
    }));
    expect(r).toBe('sem_permissao');
  });
});

describe('usuário de conexão do app (klasso_app)', () => {
  it('sem assumir um usuário, não lê nem grava nada do Klasso nem do site', async () => {
    await adm((tx) => tx`create table if not exists public.segredo_do_site (x text)`);
    expect(await erroDe(sql()`select * from klasso.enrollments limit 1`)).toBe('sem_permissao');
    expect(await erroDe(sql()`select * from klasso.members limit 1`)).toBe('sem_permissao');
    expect(await erroDe(sql()`select * from public.segredo_do_site`)).toBe('sem_permissao');
    expect(await erroDe(sql()`insert into klasso.webhook_events (provedor, id_evento) values ('x', 'y')`)).toBe('sem_permissao');
    expect(await erroDe(sql().unsafe('set role postgres'))).toBe('sem_permissao');
  });
});

describe('integridade das matrículas', () => {
  it('duas confirmações simultâneas contam uma vez e geram uma comissão', async () => {
    const id = await criar(U.ana);
    const [a, b] = await Promise.all([
      asUser(U.henrique, (tx) => tx`select klasso.confirmar_matricula(${id}) as r`),
      asUser(U.fin, (tx) => tx`select klasso.confirmar_matricula(${id}) as r`),
    ]);
    expect([a[0]!.r, b[0]!.r].sort()).toEqual(['confirmada', 'ja_confirmada']);
    const [c] = await adm((tx) => tx`select count(*)::int n, sum(valor_cents)::int v from klasso.commissions where enrollment_id = ${id}`);
    expect(c).toMatchObject({ n: 1, v: 10000 });
    const [e] = await adm((tx) => tx`select count(*)::int n from klasso.enrollment_events where enrollment_id = ${id} and para = 'confirmada'`);
    expect(e!.n).toBe(1);
  });

  it('mesmo envio (mesma chave) não cria duas matrículas; aluno não tem duas ativas no mesmo curso', async () => {
    const k = chave();
    const telefone = tel();
    const p = { branch_id: BR, chave_idempotencia: k, offer_id: OF_RAP, expediente: 'remoto', contato: { nome: 'Aluno Duplo', telefone } };
    const [x, y] = await Promise.all([
      asUser(U.bruno, (tx) => tx`select klasso.criar_matricula(${tx.json(p as never)}) as id`),
      asUser(U.bruno, (tx) => tx`select klasso.criar_matricula(${tx.json(p as never)}) as id`),
    ]);
    expect(x[0]!.id).toBe(y[0]!.id);
    expect(await erroDe(criar(U.bruno, { offer_id: OF_RAP, contato: { nome: 'Aluno Duplo', telefone } }))).toBe('duplicada');
  });

  it('webhook repetido não duplica pagamento; pagamento não muda vendedor nem expediente', async () => {
    const id = await criar(U.carla, { expediente: 'remoto' });
    const pagar = (evento: string) =>
      asService((tx) => tx`select klasso.registrar_pagamento_integracao('asaas', ${evento}, 'PAYMENT_RECEIVED', 'pay_ext_1', ${id}, 29900, now()) as r`);
    const ev = `evt_${chave()}`;
    expect((await pagar(ev))[0]!.r).toBe('processado');
    expect((await pagar(ev))[0]!.r).toBe('duplicado');
    const [p] = await adm((tx) => tx`select count(*)::int n from klasso.payments where enrollment_id = ${id}`);
    expect(p!.n).toBe(1);
    const [m] = await adm((tx) => tx`select status, responsavel_id, expediente from klasso.enrollments where id = ${id}`);
    expect(m).toMatchObject({ status: 'validacao', responsavel_id: M.carla, expediente: 'remoto' });
    // usuário comum não consegue chamar a função de integração
    expect(await erroDe(asUser(U.henrique, (tx) => tx`select klasso.registrar_pagamento_integracao('asaas', 'x', 'y', 'z', ${id}, 1, now())`))).toBe('sem_permissao');
  });

  it('estorno cria ajuste rastreável e tira a matrícula da contagem', async () => {
    const id = await criar(U.ana);
    await asUser(U.fin, (tx) => tx`select klasso.confirmar_matricula(${id})`);
    expect(await erroDe(asUser(U.fin, (tx) => tx`select klasso.cancelar_matricula(${id}, 'x')`))).toBe('motivo');
    const [r] = await asUser(U.fin, (tx) => tx`select klasso.cancelar_matricula(${id}, 'Desistência antes do início') as r`);
    expect(r!.r).toBe('estornada');
    const [again] = await asUser(U.fin, (tx) => tx`select klasso.cancelar_matricula(${id}, 'Desistência antes do início') as r`);
    expect(again!.r).toBe('estornada');
    const com = await adm((tx) => tx`select tipo, valor_cents::int v from klasso.commissions where enrollment_id = ${id} order by tipo`);
    expect(com).toEqual([{ tipo: 'comissao', v: 10000 }, { tipo: 'estorno', v: -10000 }]);
    const ev = await adm((tx) => tx`select para from klasso.enrollment_events where enrollment_id = ${id} order by id`);
    expect(ev.map((e) => e.para)).toEqual(['pagamento_pendente', 'confirmada', 'estornada']);
    expect(await erroDe(asUser(U.fin, (tx) => tx`select klasso.confirmar_matricula(${id})`))).toBe('status_final');
  });

  it('alterar o preço da oferta não muda contrato anterior', async () => {
    const antes = await criar(U.bruno);
    await adm((tx) => tx`update klasso.course_offers set mensalidade_cents = 35900 where id = ${OF_TEC}`);
    try {
      const depois = await criar(U.bruno);
      const r = await adm((tx) => tx`select id, mensalidade_cents::int m from klasso.enrollments where id in (${antes}, ${depois})`);
      const by = Object.fromEntries(r.map((x) => [x.id, x.m]));
      expect(by[antes]).toBe(33900);
      expect(by[depois]).toBe(35900);
    } finally {
      await adm((tx) => tx`update klasso.course_offers set mensalidade_cents = 33900 where id = ${OF_TEC}`);
    }
  });

  it('pendente não conta como confirmada; filtros presencial + remoto reconciliam com o total', async () => {
    const [r] = await asUser(U.henrique, (tx) => tx`
      select count(*) filter (where status = 'confirmada')::int total,
             count(*) filter (where status = 'confirmada' and expediente = 'presencial')::int presencial,
             count(*) filter (where status = 'confirmada' and expediente = 'remoto')::int remoto,
             count(*) filter (where status = 'pagamento_pendente' and confirmado_em is not null)::int pendente_com_data
      from klasso.enrollments`);
    expect(r!.total).toBe(r!.presencial + r!.remoto);
    expect(r!.pendente_com_data).toBe(0);
  });
});

describe('metas versionadas', () => {
  it('alteração exige justificativa, guarda histórico e a vigente é a última versão', async () => {
    const mes = `${2100 + Math.floor(Math.random() * 800)}-0${1 + Math.floor(Math.random() * 9)}-01`; // mês distante e único: o teste pode rodar várias vezes
    await asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, ${M.bruno}, ${mes}::date, 30)`);
    expect(await erroDe(asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, ${M.bruno}, ${mes}::date, 35)`))).toBe('justificativa');
    await asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, ${M.bruno}, ${mes}::date, 35, 'Reforço de campanha')`);
    const hist = await adm((tx) => tx`select versao, meta from klasso.monthly_goals where member_id = ${M.bruno} and mes = ${mes}::date order by versao`);
    expect(hist).toEqual([{ versao: 1, meta: 30 }, { versao: 2, meta: 35 }]);
    const [vig] = await asUser(U.bruno, (tx) => tx`select meta from klasso.metas_vigentes where member_id = ${M.bruno} and mes = ${mes}::date`);
    expect(vig!.meta).toBe(35);
    // coordenação define individual, mas não a institucional
    expect(await erroDe(asUser(U.coord, (tx) => tx`select klasso.definir_meta(${BR}, null, ${mes}::date, 120)`))).toBe('sem_permissao');
    await asUser(U.coord, (tx) => tx`select klasso.definir_meta(${BR}, ${M.carla}, ${mes}::date, 20)`);
  });

  it('matriculador vê a meta institucional e a própria, não a dos colegas', async () => {
    const r = await asUser(U.ana, (tx) => tx`select member_id from klasso.metas_vigentes where branch_id = ${BR}`);
    const ids = new Set(r.map((x) => x.member_id));
    expect(ids.has(null)).toBe(true);
    expect(ids.has(M.ana)).toBe(true);
    expect(ids.has(M.bruno)).toBe(false);
  });

  it('meta por produto é independente da meta geral e versionada à parte', async () => {
    const mes = `${2100 + Math.floor(Math.random() * 800)}-0${1 + Math.floor(Math.random() * 9)}-01`;
    await asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, null, ${mes}::date, 100)`);
    await asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, null, ${mes}::date, 60, null, 'tecnico')`);
    await asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, null, ${mes}::date, 40, null, 'rapido')`);
    expect(await erroDe(asUser(U.henrique, (tx) => tx`select klasso.definir_meta(${BR}, null, ${mes}::date, 70, null, 'tecnico')`))).toBe('justificativa');
    const vig = await asUser(U.ana, (tx) => tx`select produto, meta, versao from klasso.metas_vigentes where branch_id = ${BR} and member_id is null and mes = ${mes}::date order by produto nulls first`);
    expect(vig).toEqual([{ produto: null, meta: 100, versao: 1 }, { produto: 'tecnico', meta: 60, versao: 1 }, { produto: 'rapido', meta: 40, versao: 1 }]);
  });

  it('matriculador vê o total da unidade por produto só em números', async () => {
    const r = await asUser(U.ana, (tx) => tx`select * from klasso.confirmadas_por_dia_produto(${BR}, '2000-01-01', '2999-12-31')`);
    expect(Object.keys(r[0] ?? { dia: 1, produto: 1, total: 1 }).sort()).toEqual(['dia', 'produto', 'total']);
    const total = r.reduce((s, x) => s + x.total, 0);
    const [real] = await adm((tx) => tx`select count(*)::int n from klasso.enrollments where branch_id = ${BR} and status = 'confirmada'`);
    expect(total).toBe(real!.n);
    expect(await erroDe(asUser('30000000-0000-4000-8000-0000000000ff', (tx) => tx`select * from klasso.confirmadas_por_dia_produto(${BR}, '2000-01-01', '2999-12-31')`))).toBe('sem_acesso');
  });

  it('auditoria registra ator e horário', async () => {
    const r = await asUser(U.henrique, (tx) => tx`select acao, ator_user, em from klasso.audit_logs where acao = 'meta.definida' order by em desc limit 1`);
    expect(r[0]).toMatchObject({ acao: 'meta.definida' });
    expect(r[0]!.ator_user).toBeTruthy();
    // matriculador não lê a auditoria
    expect(await asUser(U.ana, (tx) => tx`select 1 from klasso.audit_logs limit 1`)).toHaveLength(0);
  });
});
