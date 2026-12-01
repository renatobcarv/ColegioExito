-- =====================================================================
-- Klasso · configuração da unidade REAL (rodar uma vez no SQL Editor do Supabase, depois das migrations)
--
-- Antes: crie cada pessoa em Authentication → Users → Add user (e-mail + senha, "Auto Confirm User").
-- Depois: troque os e-mails/nomes/papéis da lista "equipe" abaixo e rode tudo.
-- Pode rodar de novo para incluir pessoas: o que já existe é mantido.
--
-- Papéis: gestor (Henrique: visão consolidada e financeira) · coordenador · matriculador · financeiro · admin
-- Os valores dos cursos são os de REFERÊNCIA da especificação: confira com a gestão e ajuste.
-- =====================================================================
do $$
declare
  v_org uuid;
  v_br uuid;
  v_faltando text := '';
  p record;
  c record;
  -- (e-mail cadastrado em Authentication, nome que aparece no Klasso, papel)
  equipe text[][] := array[
    ['henrique@EXEMPLO.com.br', 'Henrique',          'gestor'],
    ['matriculador1@EXEMPLO.com.br', 'Matriculador 1', 'matriculador'],
    ['matriculador2@EXEMPLO.com.br', 'Matriculador 2', 'matriculador']
  ];
  i int;
begin
  insert into klasso.organizations (nome, slug) values ('TEC Mais', 'tec-mais') on conflict (slug) do nothing;
  select id into v_org from klasso.organizations where slug = 'tec-mais';

  select id into v_br from klasso.branches where organization_id = v_org and nome = 'TEC Mais Valparaíso de Goiás';
  if v_br is null then
    insert into klasso.branches (organization_id, nome, cidade, uf) values (v_org, 'TEC Mais Valparaíso de Goiás', 'Valparaíso de Goiás', 'GO')
    returning id into v_br;
  end if;

  -- cursos e ofertas (referência; ajuste os valores reais na tabela course_offers depois)
  for c in select * from (values
    ('Técnico em Enfermagem', 'tecnico', 29900, 33900, 24, 10000),
    ('Técnico em Segurança do Trabalho', 'tecnico', 29900, 33900, 24, 10000),
    ('Técnico em Administração', 'tecnico', 29900, 33900, 24, 10000),
    ('APH · Atendimento Pré-Hospitalar', 'rapido', 14900, 0, 0, 3000),
    ('Injetáveis', 'rapido', 12900, 0, 0, 3000)
  ) t(nome, produto, mat, mens, parc, com) loop
    insert into klasso.courses (organization_id, branch_id, nome, produto) values (v_org, v_br, c.nome, c.produto::klasso.produto)
    on conflict (branch_id, nome) do nothing;
    if not exists (select 1 from klasso.course_offers o join klasso.courses k on k.id = o.course_id where k.branch_id = v_br and k.nome = c.nome) then
      insert into klasso.course_offers (organization_id, branch_id, course_id, nome, matricula_cents, mensalidade_cents, parcelas, comissao_cents)
      select v_org, v_br, k.id, 'Padrão', c.mat, c.mens, c.parc, c.com from klasso.courses k where k.branch_id = v_br and k.nome = c.nome;
    end if;
  end loop;

  -- equipe: vincula cada e-mail do Supabase Auth à unidade
  for i in 1 .. array_length(equipe, 1) loop
    select u.id, u.email into p from auth.users u where lower(u.email) = lower(equipe[i][1]);
    if p.id is null then
      v_faltando := v_faltando || equipe[i][1] || ' ';
      continue;
    end if;
    insert into klasso.members (organization_id, branch_id, user_id, nome, email, papel)
    values (v_org, v_br, p.id, equipe[i][2], p.email, equipe[i][3]::klasso.papel)
    on conflict (branch_id, user_id) do update set nome = excluded.nome, papel = excluded.papel, ativo = true;
  end loop;

  if v_faltando <> '' then
    raise notice 'Estes e-mails ainda não existem em Authentication → Users e ficaram de fora: %', v_faltando;
  end if;
end $$;

-- conferência
select m.nome, m.email, m.papel from klasso.members m
join klasso.branches b on b.id = m.branch_id where b.nome = 'TEC Mais Valparaíso de Goiás' order by m.papel, m.nome;
