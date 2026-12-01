-- =====================================================================
-- DADOS SINTÉTICOS (demonstração/homologação). Nada aqui é real.
-- Pessoas, telefones e e-mails são fictícios (domínio .test).
-- Ancorado no mês atual em America/Sao_Paulo.
-- =====================================================================
do $$
declare
  v_org uuid := '10000000-0000-4000-8000-000000000001';
  v_br  uuid := '20000000-0000-4000-8000-000000000001';
  v_mes date := date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  u record;
begin
  insert into klasso.organizations (id, nome, slug, dados_sinteticos)
  values (v_org, 'TEC Mais (demonstração)', 'tec-mais-demo', true) on conflict (id) do nothing;
  insert into klasso.branches (id, organization_id, nome, cidade, uf, dados_sinteticos)
  values (v_br, v_org, 'TEC Mais Valparaíso de Goiás (demo)', 'Valparaíso de Goiás', 'GO', true) on conflict (id) do nothing;

  -- usuários fictícios (no Supabase real, crie-os em Authentication e use os mesmos UUIDs ou ajuste aqui)
  for u in select * from (values
    ('30000000-0000-4000-8000-000000000001'::uuid, 'henrique@klasso.test', 'Henrique (gestor · demo)', 'gestor'::klasso.papel),
    ('30000000-0000-4000-8000-000000000002', 'coordenacao@klasso.test', 'Coordenação (demo)', 'coordenador'),
    ('30000000-0000-4000-8000-000000000003', 'ana@klasso.test', 'Matriculador A (demo)', 'matriculador'),
    ('30000000-0000-4000-8000-000000000004', 'bruno@klasso.test', 'Matriculador B (demo)', 'matriculador'),
    ('30000000-0000-4000-8000-000000000005', 'carla@klasso.test', 'Matriculador C (demo)', 'matriculador'),
    ('30000000-0000-4000-8000-000000000006', 'financeiro@klasso.test', 'Financeiro (demo)', 'financeiro')
  ) t(id, email, nome, papel) loop
    if to_regclass('auth.users') is not null and not exists (select 1 from auth.users where id = u.id) then
      insert into auth.users (id, email) values (u.id, u.email);
    end if;
    insert into klasso.members (id, organization_id, branch_id, user_id, nome, email, papel)
    values (('4' || substr(u.id::text, 2))::uuid, v_org, v_br, u.id, u.nome, u.email, u.papel)
    on conflict (branch_id, user_id) do nothing;
  end loop;

  -- cursos e ofertas com os valores de referência da especificação (configuráveis)
  insert into klasso.courses (id, organization_id, branch_id, nome, produto) values
    ('50000000-0000-4000-8000-000000000001', v_org, v_br, 'Técnico em Enfermagem', 'tecnico'),
    ('50000000-0000-4000-8000-000000000002', v_org, v_br, 'Técnico em Segurança do Trabalho', 'tecnico'),
    ('50000000-0000-4000-8000-000000000003', v_org, v_br, 'Técnico em Administração', 'tecnico'),
    ('50000000-0000-4000-8000-000000000004', v_org, v_br, 'APH · Atendimento Pré-Hospitalar', 'rapido'),
    ('50000000-0000-4000-8000-000000000005', v_org, v_br, 'Injetáveis', 'rapido')
  on conflict (id) do nothing;
  insert into klasso.course_offers (id, organization_id, branch_id, course_id, nome, matricula_cents, mensalidade_cents, parcelas, comissao_cents) values
    ('60000000-0000-4000-8000-000000000001', v_org, v_br, '50000000-0000-4000-8000-000000000001', 'Referência 24×', 29900, 33900, 24, 10000),
    ('60000000-0000-4000-8000-000000000002', v_org, v_br, '50000000-0000-4000-8000-000000000002', 'Referência 24×', 29900, 33900, 24, 10000),
    ('60000000-0000-4000-8000-000000000003', v_org, v_br, '50000000-0000-4000-8000-000000000003', 'Referência 24×', 29900, 33900, 24, 10000),
    ('60000000-0000-4000-8000-000000000004', v_org, v_br, '50000000-0000-4000-8000-000000000004', 'Referência', 12900, 0, 0, 3000),
    ('60000000-0000-4000-8000-000000000005', v_org, v_br, '50000000-0000-4000-8000-000000000005', 'Referência', 12900, 0, 0, 3000)
  on conflict (id) do nothing;

  -- calendário: segunda a sexta do mês; Matriculador C trabalha remoto às terças e quintas
  insert into klasso.calendar_days (member_id, branch_id, dia, tipo, expediente)
  select m.id, v_br, d::date, 'trabalho',
         case when m.nome like 'Matriculador C%' and extract(isodow from d) in (2, 4) then 'remoto' else 'presencial' end::klasso.expediente
  from klasso.members m
  cross join generate_series(v_mes, (v_mes + interval '1 month - 1 day'), interval '1 day') d
  where m.branch_id = v_br and m.papel = 'matriculador' and extract(isodow from d) between 1 and 5
  on conflict (member_id, dia) do nothing;

  -- metas do mês: institucional 100; individuais 40 + 30 + 30
  if not exists (select 1 from klasso.monthly_goals where branch_id = v_br and mes = v_mes) then
    insert into klasso.monthly_goals (organization_id, branch_id, member_id, mes, meta, versao, criado_por)
    select v_org, v_br, x.member_id, v_mes, x.meta, 1, '40000000-0000-4000-8000-000000000001'::uuid
    from (values (null::uuid, 100),
                 ('40000000-0000-4000-8000-000000000003'::uuid, 40),
                 ('40000000-0000-4000-8000-000000000004'::uuid, 30),
                 ('40000000-0000-4000-8000-000000000005'::uuid, 30)) x(member_id, meta);
  end if;
end $$;
