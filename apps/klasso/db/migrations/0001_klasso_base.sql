-- =====================================================================
-- Klasso · 0001 · base: organização, unidade, membros, cursos, calendário,
-- metas versionadas, contatos, matrículas, pagamentos, comissões, auditoria.
--
-- Tudo no schema "klasso", separado das tabelas do site do Colégio Êxito (schema public).
-- Regras:
--   * Toda tabela de negócio tem organização/unidade.
--   * Valores em centavos (bigint). Horários em timestamptz (UTC); dias de meta em America/Sao_Paulo.
--   * Leitura: RLS (nega por padrão). Escrita: só por funções que conferem o papel de quem chama.
--   * Snapshot da oferta na matrícula: mudar o preço depois não muda contrato antigo.
-- Idempotente: pode rodar de novo sem apagar dados.
-- =====================================================================

create schema if not exists klasso;
grant usage on schema klasso to authenticated;
revoke all on schema klasso from anon;

do $$ begin
  create type klasso.papel as enum ('admin', 'gestor', 'coordenador', 'matriculador', 'financeiro');
exception when duplicate_object then null; end $$;
do $$ begin
  create type klasso.produto as enum ('tecnico', 'rapido');
exception when duplicate_object then null; end $$;
do $$ begin
  create type klasso.expediente as enum ('presencial', 'remoto');
exception when duplicate_object then null; end $$;
do $$ begin
  create type klasso.status_matricula as enum ('rascunho', 'contrato_pendente', 'pagamento_pendente', 'validacao', 'confirmada', 'cancelada', 'estornada');
exception when duplicate_object then null; end $$;
do $$ begin
  create type klasso.tipo_dia as enum ('trabalho', 'folga', 'feriado', 'ausencia');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Organização, unidade e membros
-- ---------------------------------------------------------------------
create table if not exists klasso.organizations (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  dados_sinteticos boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists klasso.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id) on delete restrict,
  nome text not null check (char_length(nome) between 2 and 120),
  cidade text,
  uf char(2),
  fuso text not null default 'America/Sao_Paulo',
  dados_sinteticos boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists klasso.members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id) on delete restrict,
  branch_id uuid not null references klasso.branches (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  nome text not null check (char_length(nome) between 2 and 120),
  email text not null check (char_length(email) <= 200),
  papel klasso.papel not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (branch_id, user_id)
);
create index if not exists members_user on klasso.members (user_id) where ativo;

-- Funções de apoio às regras de acesso (security definer para não cair em recursão de RLS).
create or replace function klasso.meu_membro(p_branch uuid) returns klasso.members
language sql stable security definer set search_path = klasso, pg_temp as $$
  select m.* from klasso.members m
  where m.branch_id = p_branch and m.user_id = auth.uid() and m.ativo
  limit 1;
$$;

create or replace function klasso.minhas_unidades() returns setof uuid
language sql stable security definer set search_path = klasso, pg_temp as $$
  select branch_id from klasso.members where user_id = auth.uid() and ativo;
$$;

create or replace function klasso.tem_papel(p_branch uuid, p_papeis klasso.papel[]) returns boolean
language sql stable security definer set search_path = klasso, pg_temp as $$
  select exists (
    select 1 from klasso.members
    where branch_id = p_branch and user_id = auth.uid() and ativo and papel = any (p_papeis)
  );
$$;

-- Visão consolidada da unidade (gestão, coordenação, financeiro, admin)
create or replace function klasso.ve_equipe(p_branch uuid) returns boolean
language sql stable as $$ select klasso.tem_papel(p_branch, '{admin,gestor,coordenador,financeiro}') $$;
-- Dinheiro de terceiros (comissões, receita por pessoa): gestão, financeiro e admin. Coordenação não.
create or replace function klasso.ve_financeiro(p_branch uuid) returns boolean
language sql stable as $$ select klasso.tem_papel(p_branch, '{admin,gestor,financeiro}') $$;

-- ---------------------------------------------------------------------
-- Auditoria (ator e horário; sem dados sensíveis no campo "dados")
-- ---------------------------------------------------------------------
create table if not exists klasso.audit_logs (
  id bigint generated always as identity primary key,
  branch_id uuid references klasso.branches (id),
  ator_user uuid,
  ator_membro uuid,
  acao text not null,
  entidade text not null,
  entidade_id text,
  dados jsonb not null default '{}'::jsonb,
  em timestamptz not null default now()
);
create index if not exists audit_logs_branch_em on klasso.audit_logs (branch_id, em desc);

create or replace function klasso.auditar(p_branch uuid, p_acao text, p_entidade text, p_id text, p_dados jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = klasso, pg_temp as $$
  insert into klasso.audit_logs (branch_id, ator_user, ator_membro, acao, entidade, entidade_id, dados)
  values (p_branch, auth.uid(), (klasso.meu_membro(p_branch)).id, p_acao, p_entidade, p_id, coalesce(p_dados, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- Cursos e ofertas
-- ---------------------------------------------------------------------
create table if not exists klasso.courses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id),
  branch_id uuid not null references klasso.branches (id),
  nome text not null check (char_length(nome) between 2 and 120),
  produto klasso.produto not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (branch_id, nome)
);

create table if not exists klasso.course_offers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id),
  branch_id uuid not null references klasso.branches (id),
  course_id uuid not null references klasso.courses (id),
  nome text not null check (char_length(nome) between 2 and 120),
  matricula_cents bigint not null check (matricula_cents >= 0),
  mensalidade_cents bigint not null default 0 check (mensalidade_cents >= 0),
  parcelas integer not null default 0 check (parcelas >= 0),
  comissao_cents bigint not null default 0 check (comissao_cents >= 0),
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Calendário por colaborador (dias de trabalho, folgas, feriados, ausências)
-- ---------------------------------------------------------------------
create table if not exists klasso.calendar_days (
  member_id uuid not null references klasso.members (id) on delete cascade,
  branch_id uuid not null references klasso.branches (id),
  dia date not null,
  tipo klasso.tipo_dia not null default 'trabalho',
  expediente klasso.expediente,
  observacao text check (char_length(observacao) <= 200),
  atualizado_em timestamptz not null default now(),
  primary key (member_id, dia)
);
create index if not exists calendar_days_branch_dia on klasso.calendar_days (branch_id, dia);

-- ---------------------------------------------------------------------
-- Metas mensais versionadas (nunca se apaga: cada alteração é uma nova versão com justificativa)
-- member_id nulo = meta institucional da unidade
-- ---------------------------------------------------------------------
create table if not exists klasso.monthly_goals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id),
  branch_id uuid not null references klasso.branches (id),
  member_id uuid references klasso.members (id),
  mes date not null check (extract(day from mes) = 1),
  produto klasso.produto,
  meta integer not null check (meta >= 0),
  versao integer not null check (versao >= 1),
  justificativa text check (char_length(justificativa) <= 500),
  criado_por uuid references klasso.members (id),
  criado_em timestamptz not null default now(),
  check (versao = 1 or char_length(coalesce(justificativa, '')) >= 5)
);
-- (PostgreSQL 15+) nulos contam como iguais: meta institucional (membro nulo) e meta de todos os produtos (produto nulo)
create unique index if not exists monthly_goals_versao on klasso.monthly_goals (branch_id, member_id, mes, produto, versao) nulls not distinct;

create or replace view klasso.metas_vigentes with (security_invoker = true) as
select distinct on (branch_id, coalesce(member_id, '00000000-0000-0000-0000-000000000000'::uuid), mes, coalesce(produto::text, '*'))
  *
from klasso.monthly_goals
order by branch_id, coalesce(member_id, '00000000-0000-0000-0000-000000000000'::uuid), mes, coalesce(produto::text, '*'), versao desc;

-- ---------------------------------------------------------------------
-- Contatos (deduplicados por telefone normalizado na unidade)
-- ---------------------------------------------------------------------
create table if not exists klasso.contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id),
  branch_id uuid not null references klasso.branches (id),
  nome text not null check (char_length(nome) between 2 and 150),
  telefone text not null check (telefone ~ '^\d{10,13}$'),
  email text check (char_length(email) <= 150),
  responsavel_id uuid not null references klasso.members (id),
  criado_em timestamptz not null default now(),
  unique (branch_id, telefone)
);

-- ---------------------------------------------------------------------
-- Matrículas
-- ---------------------------------------------------------------------
create table if not exists klasso.enrollments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references klasso.organizations (id),
  branch_id uuid not null references klasso.branches (id),
  contact_id uuid not null references klasso.contacts (id),
  course_id uuid not null references klasso.courses (id),
  offer_id uuid not null references klasso.course_offers (id),
  -- snapshot do contrato (não muda se a oferta mudar)
  produto klasso.produto not null,
  curso_nome text not null,
  oferta_nome text not null,
  matricula_cents bigint not null check (matricula_cents >= 0),
  mensalidade_cents bigint not null check (mensalidade_cents >= 0),
  parcelas integer not null check (parcelas >= 0),
  comissao_cents bigint not null check (comissao_cents >= 0),
  -- atribuição (fixa na criação; pagamento depois não muda vendedor nem expediente)
  responsavel_id uuid not null references klasso.members (id),
  expediente klasso.expediente not null,
  status klasso.status_matricula not null default 'rascunho',
  captado_em timestamptz,
  negociado_em timestamptz,
  fechado_em timestamptz,
  confirmado_em timestamptz,
  confirmado_dia date,
  cancelado_em timestamptz,
  estornado_em timestamptz,
  chave_idempotencia text not null check (char_length(chave_idempotencia) between 8 and 80),
  observacao text check (char_length(observacao) <= 1000),
  criado_por uuid references klasso.members (id),
  criado_em timestamptz not null default now(),
  unique (branch_id, chave_idempotencia),
  check ((status = 'confirmada') = (confirmado_em is not null and cancelado_em is null and estornado_em is null) or status in ('cancelada', 'estornada'))
);
-- um aluno não tem duas matrículas ativas no mesmo curso (rematrícula = depois de cancelar/estornar)
create unique index if not exists enrollments_ativa_unica on klasso.enrollments (contact_id, course_id)
  where status not in ('cancelada', 'estornada');
create index if not exists enrollments_branch_dia on klasso.enrollments (branch_id, confirmado_dia) where status = 'confirmada';
create index if not exists enrollments_responsavel on klasso.enrollments (responsavel_id, status);

create table if not exists klasso.enrollment_contributors (
  enrollment_id uuid not null references klasso.enrollments (id) on delete cascade,
  member_id uuid not null references klasso.members (id),
  funcao text not null default 'apoio' check (char_length(funcao) <= 40),
  primary key (enrollment_id, member_id)
);

create table if not exists klasso.enrollment_events (
  id bigint generated always as identity primary key,
  enrollment_id uuid not null references klasso.enrollments (id) on delete cascade,
  de klasso.status_matricula,
  para klasso.status_matricula not null,
  motivo text check (char_length(motivo) <= 500),
  ator_membro uuid references klasso.members (id),
  origem text not null default 'manual' check (origem in ('manual', 'integracao')),
  em timestamptz not null default now()
);
create index if not exists enrollment_events_enr on klasso.enrollment_events (enrollment_id, em);

create table if not exists klasso.payments (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references klasso.branches (id),
  enrollment_id uuid not null references klasso.enrollments (id),
  provedor text not null check (provedor in ('manual', 'asaas')),
  id_externo text not null check (char_length(id_externo) between 1 and 120),
  tipo text not null default 'pagamento' check (tipo in ('pagamento', 'estorno')),
  valor_cents bigint not null check (valor_cents > 0),
  pago_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (provedor, id_externo, tipo)
);

create table if not exists klasso.commissions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references klasso.branches (id),
  enrollment_id uuid not null references klasso.enrollments (id),
  member_id uuid not null references klasso.members (id),
  tipo text not null check (tipo in ('comissao', 'estorno')),
  valor_cents bigint not null,
  criado_em timestamptz not null default now(),
  unique (enrollment_id, member_id, tipo),
  check ((tipo = 'comissao' and valor_cents >= 0) or (tipo = 'estorno' and valor_cents <= 0))
);

create table if not exists klasso.webhook_events (
  id bigint generated always as identity primary key,
  provedor text not null,
  id_evento text not null,
  tipo text,
  status text not null default 'recebido' check (status in ('recebido', 'processado', 'ignorado', 'erro')),
  detalhe text check (char_length(detalhe) <= 500),
  recebido_em timestamptz not null default now(),
  processado_em timestamptz,
  unique (provedor, id_evento)
);

-- =====================================================================
-- Regras de acesso (RLS): nega por padrão; leitura conforme o papel; escrita só por funções.
-- =====================================================================
alter table klasso.organizations enable row level security;
alter table klasso.branches enable row level security;
alter table klasso.members enable row level security;
alter table klasso.audit_logs enable row level security;
alter table klasso.courses enable row level security;
alter table klasso.course_offers enable row level security;
alter table klasso.calendar_days enable row level security;
alter table klasso.monthly_goals enable row level security;
alter table klasso.contacts enable row level security;
alter table klasso.enrollments enable row level security;
alter table klasso.enrollment_contributors enable row level security;
alter table klasso.enrollment_events enable row level security;
alter table klasso.payments enable row level security;
alter table klasso.commissions enable row level security;
alter table klasso.webhook_events enable row level security;

revoke all on all tables in schema klasso from anon, authenticated;
grant select on all tables in schema klasso to authenticated;
revoke all on all functions in schema klasso from public, anon;

drop policy if exists org_ve on klasso.organizations;
create policy org_ve on klasso.organizations for select to authenticated
  using (id in (select organization_id from klasso.branches where id in (select klasso.minhas_unidades())));

drop policy if exists branch_ve on klasso.branches;
create policy branch_ve on klasso.branches for select to authenticated using (id in (select klasso.minhas_unidades()));

drop policy if exists membros_ve on klasso.members;
create policy membros_ve on klasso.members for select to authenticated using (branch_id in (select klasso.minhas_unidades()));

drop policy if exists audit_ve on klasso.audit_logs;
create policy audit_ve on klasso.audit_logs for select to authenticated using (klasso.tem_papel(branch_id, '{admin,gestor}'));

drop policy if exists cursos_ve on klasso.courses;
create policy cursos_ve on klasso.courses for select to authenticated using (branch_id in (select klasso.minhas_unidades()));
drop policy if exists ofertas_ve on klasso.course_offers;
create policy ofertas_ve on klasso.course_offers for select to authenticated using (branch_id in (select klasso.minhas_unidades()));

drop policy if exists calendario_ve on klasso.calendar_days;
create policy calendario_ve on klasso.calendar_days for select to authenticated
  using (member_id = (klasso.meu_membro(branch_id)).id or klasso.ve_equipe(branch_id));

drop policy if exists metas_ve on klasso.monthly_goals;
create policy metas_ve on klasso.monthly_goals for select to authenticated
  using (
    branch_id in (select klasso.minhas_unidades())
    and (member_id is null or member_id = (klasso.meu_membro(branch_id)).id or klasso.ve_equipe(branch_id))
  );

drop policy if exists contatos_ve on klasso.contacts;
create policy contatos_ve on klasso.contacts for select to authenticated
  using (responsavel_id = (klasso.meu_membro(branch_id)).id or klasso.ve_equipe(branch_id));

-- visibilidade de uma matrícula: responsável, colaborador registrado ou visão de equipe
create or replace function klasso.pode_ver_matricula(p_id uuid) returns boolean
language sql stable security definer set search_path = klasso, pg_temp as $$
  select exists (
    select 1 from klasso.enrollments e
    where e.id = p_id and (
      e.responsavel_id = (klasso.meu_membro(e.branch_id)).id
      or klasso.ve_equipe(e.branch_id)
      or exists (select 1 from klasso.enrollment_contributors c
                 where c.enrollment_id = e.id and c.member_id = (klasso.meu_membro(e.branch_id)).id)
    )
  );
$$;

create or replace function klasso.colabora_em(p_enrollment uuid, p_branch uuid) returns boolean
language sql stable security definer set search_path = klasso, pg_temp as $$
  select exists (select 1 from klasso.enrollment_contributors c
                 where c.enrollment_id = p_enrollment and c.member_id = (klasso.meu_membro(p_branch)).id);
$$;

drop policy if exists matriculas_ve on klasso.enrollments;
create policy matriculas_ve on klasso.enrollments for select to authenticated
  using (
    responsavel_id = (klasso.meu_membro(branch_id)).id
    or klasso.ve_equipe(branch_id)
    or klasso.colabora_em(id, branch_id)
  );

drop policy if exists colaboradores_ve on klasso.enrollment_contributors;
create policy colaboradores_ve on klasso.enrollment_contributors for select to authenticated
  using (klasso.pode_ver_matricula(enrollment_id));

drop policy if exists eventos_ve on klasso.enrollment_events;
create policy eventos_ve on klasso.enrollment_events for select to authenticated
  using (klasso.pode_ver_matricula(enrollment_id));

drop policy if exists pagamentos_ve on klasso.payments;
create policy pagamentos_ve on klasso.payments for select to authenticated
  using (klasso.ve_financeiro(branch_id) or klasso.pode_ver_matricula(enrollment_id));

drop policy if exists comissoes_ve on klasso.commissions;
create policy comissoes_ve on klasso.commissions for select to authenticated
  using (member_id = (klasso.meu_membro(branch_id)).id or klasso.ve_financeiro(branch_id));

drop policy if exists webhooks_ve on klasso.webhook_events;
create policy webhooks_ve on klasso.webhook_events for select to authenticated
  using (exists (select 1 from klasso.members m where m.user_id = auth.uid() and m.ativo and m.papel in ('admin', 'financeiro')));

grant execute on function klasso.meu_membro(uuid), klasso.minhas_unidades(), klasso.tem_papel(uuid, klasso.papel[]),
  klasso.ve_equipe(uuid), klasso.ve_financeiro(uuid), klasso.pode_ver_matricula(uuid), klasso.colabora_em(uuid, uuid) to authenticated;
