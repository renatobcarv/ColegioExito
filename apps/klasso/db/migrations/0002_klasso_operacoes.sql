-- =====================================================================
-- Klasso · 0002 · operações de escrita (todas conferem o papel de quem chama)
-- =====================================================================

-- erro padronizado para o app traduzir
create or replace function klasso.erro(p_codigo text, p_msg text) returns void language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = p_msg, hint = p_codigo;
end $$;

-- ---------------------------------------------------------------------
-- Metas: cada alteração vira nova versão (com justificativa a partir da 2ª)
-- institucional: gestor/admin · individual: gestor/admin/coordenador
-- ---------------------------------------------------------------------
create or replace function klasso.definir_meta(
  p_branch uuid, p_member uuid, p_mes date, p_meta integer, p_justificativa text default null, p_produto klasso.produto default null
) returns klasso.monthly_goals
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v_eu klasso.members := klasso.meu_membro(p_branch);
  v_mes date := date_trunc('month', p_mes)::date;
  v_versao integer;
  v_linha klasso.monthly_goals;
begin
  if v_eu.id is null then perform klasso.erro('sem_acesso', 'Você não faz parte desta unidade.'); end if;
  if p_member is null and v_eu.papel not in ('admin', 'gestor') then
    perform klasso.erro('sem_permissao', 'Só a gestão define a meta institucional.');
  end if;
  if p_member is not null and v_eu.papel not in ('admin', 'gestor', 'coordenador') then
    perform klasso.erro('sem_permissao', 'Só a gestão ou a coordenação definem metas individuais.');
  end if;
  if p_member is not null and not exists (select 1 from klasso.members where id = p_member and branch_id = p_branch) then
    perform klasso.erro('membro_invalido', 'Colaborador não pertence a esta unidade.');
  end if;
  if p_meta is null or p_meta < 0 then perform klasso.erro('meta_invalida', 'A meta precisa ser um número inteiro maior ou igual a zero.'); end if;

  perform pg_advisory_xact_lock(hashtext('meta:' || p_branch || coalesce(p_member::text, '*') || v_mes || coalesce(p_produto::text, '*')));
  select coalesce(max(versao), 0) + 1 into v_versao from klasso.monthly_goals
  where branch_id = p_branch and member_id is not distinct from p_member and mes = v_mes and produto is not distinct from p_produto;

  if v_versao > 1 and char_length(coalesce(trim(p_justificativa), '')) < 5 then
    perform klasso.erro('justificativa', 'Para alterar uma meta já definida, escreva a justificativa (mínimo 5 caracteres).');
  end if;

  insert into klasso.monthly_goals (organization_id, branch_id, member_id, mes, produto, meta, versao, justificativa, criado_por)
  values (v_eu.organization_id, p_branch, p_member, v_mes, p_produto, p_meta, v_versao, nullif(trim(p_justificativa), ''), v_eu.id)
  returning * into v_linha;

  perform klasso.auditar(p_branch, 'meta.definida', 'monthly_goals', v_linha.id::text,
    jsonb_build_object('membro', p_member, 'mes', v_mes, 'meta', p_meta, 'versao', v_versao));
  return v_linha;
end $$;

-- ---------------------------------------------------------------------
-- Calendário: gestão/coordenação ajustam; o próprio colaborador só consulta
-- p_dias = [{"dia":"2026-12-01","tipo":"trabalho","expediente":"presencial","observacao":null}, ...]
-- ---------------------------------------------------------------------
create or replace function klasso.definir_calendario(p_member uuid, p_dias jsonb) returns integer
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v_branch uuid;
  v_n integer;
begin
  select branch_id into v_branch from klasso.members where id = p_member;
  if v_branch is null then perform klasso.erro('membro_invalido', 'Colaborador não encontrado.'); end if;
  if not klasso.tem_papel(v_branch, '{admin,gestor,coordenador}') then
    perform klasso.erro('sem_permissao', 'Só a gestão ou a coordenação ajustam o calendário.');
  end if;
  if jsonb_typeof(p_dias) <> 'array' or jsonb_array_length(p_dias) > 62 then
    perform klasso.erro('dias_invalidos', 'Envie até 62 dias.');
  end if;

  insert into klasso.calendar_days (member_id, branch_id, dia, tipo, expediente, observacao, atualizado_em)
  select p_member, v_branch, (d ->> 'dia')::date, coalesce((d ->> 'tipo')::klasso.tipo_dia, 'trabalho'),
         nullif(d ->> 'expediente', '')::klasso.expediente, left(nullif(d ->> 'observacao', ''), 200), now()
  from jsonb_array_elements(p_dias) d
  on conflict (member_id, dia) do update
    set tipo = excluded.tipo, expediente = excluded.expediente, observacao = excluded.observacao, atualizado_em = now();
  get diagnostics v_n = row_count;

  perform klasso.auditar(v_branch, 'calendario.ajustado', 'calendar_days', p_member::text, jsonb_build_object('dias', v_n));
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Matrícula: cadastro rápido, com snapshot da oferta e idempotência
-- ---------------------------------------------------------------------
create or replace function klasso.criar_matricula(p jsonb) returns uuid
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  v_eu klasso.members := klasso.meu_membro(v_branch);
  v_chave text := p ->> 'chave_idempotencia';
  v_existente uuid;
  v_oferta klasso.course_offers;
  v_curso klasso.courses;
  v_resp uuid;
  v_tel text := regexp_replace(coalesce(p #>> '{contato,telefone}', ''), '\D', '', 'g');
  v_contato uuid;
  v_status klasso.status_matricula := coalesce(nullif(p ->> 'status', ''), 'rascunho')::klasso.status_matricula;
  v_parcelas integer;
  v_id uuid;
  v_colab uuid;
begin
  if v_eu.id is null then perform klasso.erro('sem_acesso', 'Você não faz parte desta unidade.'); end if;
  if v_eu.papel = 'financeiro' then perform klasso.erro('sem_permissao', 'O financeiro valida matrículas, não as cadastra.'); end if;
  if v_chave is null or char_length(v_chave) < 8 then perform klasso.erro('chave', 'Chave de idempotência ausente.'); end if;

  -- mesma chave = mesmo envio (duplo clique, reenvio): devolve a matrícula já criada
  select id into v_existente from klasso.enrollments where branch_id = v_branch and chave_idempotencia = v_chave;
  if v_existente is not null then return v_existente; end if;

  if v_status not in ('rascunho', 'contrato_pendente', 'pagamento_pendente') then
    perform klasso.erro('status_invalido', 'Uma matrícula nova começa como rascunho, contrato pendente ou pagamento pendente.');
  end if;

  select * into v_oferta from klasso.course_offers where id = (p ->> 'offer_id')::uuid and branch_id = v_branch and ativo;
  if v_oferta.id is null then perform klasso.erro('oferta_invalida', 'Oferta não encontrada ou inativa.'); end if;
  select * into v_curso from klasso.courses where id = v_oferta.course_id;

  -- matriculador sempre é o responsável; gestão/coordenação podem atribuir a outra pessoa
  v_resp := coalesce((p ->> 'responsavel_id')::uuid, v_eu.id);
  if v_eu.papel = 'matriculador' and v_resp <> v_eu.id then
    perform klasso.erro('sem_permissao', 'Matriculador só registra matrícula em seu próprio nome.');
  end if;
  if not exists (select 1 from klasso.members where id = v_resp and branch_id = v_branch and ativo) then
    perform klasso.erro('membro_invalido', 'Responsável inválido.');
  end if;

  if char_length(v_tel) not between 10 and 13 then perform klasso.erro('telefone', 'Telefone com DDD inválido.'); end if;
  insert into klasso.contacts (organization_id, branch_id, nome, telefone, email, responsavel_id)
  values (v_eu.organization_id, v_branch, trim(p #>> '{contato,nome}'), v_tel, nullif(lower(trim(p #>> '{contato,email}')), ''), v_resp)
  on conflict (branch_id, telefone) do nothing
  returning id into v_contato;
  if v_contato is null then select id into v_contato from klasso.contacts where branch_id = v_branch and telefone = v_tel; end if;

  v_parcelas := case when v_curso.produto = 'rapido' then 0 else coalesce((p ->> 'parcelas')::integer, v_oferta.parcelas) end;
  if v_parcelas < 0 or v_parcelas > 120 then perform klasso.erro('parcelas', 'Quantidade de parcelas inválida.'); end if;

  begin
    insert into klasso.enrollments (
      organization_id, branch_id, contact_id, course_id, offer_id, produto, curso_nome, oferta_nome,
      matricula_cents, mensalidade_cents, parcelas, comissao_cents,
      responsavel_id, expediente, status, captado_em, negociado_em, fechado_em,
      chave_idempotencia, observacao, criado_por
    ) values (
      v_eu.organization_id, v_branch, v_contato, v_curso.id, v_oferta.id, v_curso.produto, v_curso.nome, v_oferta.nome,
      v_oferta.matricula_cents, case when v_curso.produto = 'rapido' then 0 else v_oferta.mensalidade_cents end, v_parcelas, v_oferta.comissao_cents,
      v_resp, (p ->> 'expediente')::klasso.expediente, v_status,
      coalesce((p ->> 'captado_em')::timestamptz, now()), (p ->> 'negociado_em')::timestamptz,
      coalesce((p ->> 'fechado_em')::timestamptz, case when v_status <> 'rascunho' then now() end),
      v_chave, left(nullif(trim(p ->> 'observacao'), ''), 1000), v_eu.id
    ) returning id into v_id;
  exception
    when unique_violation then
      select id into v_existente from klasso.enrollments where branch_id = v_branch and chave_idempotencia = v_chave;
      if v_existente is not null then return v_existente; end if;
      perform klasso.erro('duplicada', 'Este aluno já tem uma matrícula ativa neste curso.');
  end;

  for v_colab in select (x)::uuid from jsonb_array_elements_text(coalesce(p -> 'colaboradores', '[]'::jsonb)) x loop
    if v_colab <> v_resp and exists (select 1 from klasso.members where id = v_colab and branch_id = v_branch and ativo) then
      insert into klasso.enrollment_contributors (enrollment_id, member_id) values (v_id, v_colab) on conflict do nothing;
    end if;
  end loop;

  insert into klasso.enrollment_events (enrollment_id, de, para, ator_membro) values (v_id, null, v_status, v_eu.id);
  perform klasso.auditar(v_branch, 'matricula.criada', 'enrollments', v_id::text,
    jsonb_build_object('curso', v_curso.nome, 'responsavel', v_resp, 'status', v_status));
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Avanço no fluxo (sem confirmar): rascunho → contrato pendente → pagamento pendente → validação
-- ---------------------------------------------------------------------
create or replace function klasso.avancar_matricula(p_id uuid, p_para klasso.status_matricula, p_motivo text default null) returns klasso.status_matricula
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v klasso.enrollments;
  v_eu klasso.members;
  v_ordem text[] := array['rascunho', 'contrato_pendente', 'pagamento_pendente', 'validacao'];
begin
  select * into v from klasso.enrollments where id = p_id for update;
  if v.id is null then perform klasso.erro('nao_encontrada', 'Matrícula não encontrada.'); end if;
  v_eu := klasso.meu_membro(v.branch_id);
  if v_eu.id is null or not (v.responsavel_id = v_eu.id or klasso.ve_equipe(v.branch_id)) then
    perform klasso.erro('sem_permissao', 'Você não pode alterar esta matrícula.');
  end if;
  if p_para::text <> all (v_ordem) then perform klasso.erro('status_invalido', 'Use a confirmação ou o cancelamento para esse status.'); end if;
  if v.status::text <> all (v_ordem) then perform klasso.erro('status_final', 'Esta matrícula já foi encerrada.'); end if;
  if v.status = p_para then return v.status; end if;
  if array_position(v_ordem, p_para::text) < array_position(v_ordem, v.status::text) and not klasso.ve_equipe(v.branch_id) then
    perform klasso.erro('sem_permissao', 'Só a gestão volta uma matrícula de etapa.');
  end if;

  update klasso.enrollments set status = p_para,
    negociado_em = coalesce(negociado_em, case when p_para in ('contrato_pendente', 'pagamento_pendente', 'validacao') then now() end),
    fechado_em = coalesce(fechado_em, case when p_para in ('pagamento_pendente', 'validacao') then now() end)
  where id = p_id;
  insert into klasso.enrollment_events (enrollment_id, de, para, motivo, ator_membro) values (p_id, v.status, p_para, left(p_motivo, 500), v_eu.id);
  perform klasso.auditar(v.branch_id, 'matricula.status', 'enrollments', p_id::text, jsonb_build_object('de', v.status, 'para', p_para));
  return p_para;
end $$;

-- ---------------------------------------------------------------------
-- Confirmação: atômica e idempotente. Gera a comissão do responsável uma única vez.
-- Quem confirma: gestão, financeiro ou admin (regra de requisitos a definir com a gestão).
-- ---------------------------------------------------------------------
create or replace function klasso.confirmar_matricula(p_id uuid, p_motivo text default null) returns text
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v klasso.enrollments;
  v_eu klasso.members;
  v_agora timestamptz := now();
begin
  select * into v from klasso.enrollments where id = p_id for update;  -- trava: confirmações simultâneas viram fila
  if v.id is null then perform klasso.erro('nao_encontrada', 'Matrícula não encontrada.'); end if;
  v_eu := klasso.meu_membro(v.branch_id);
  if v_eu.id is null or v_eu.papel not in ('admin', 'gestor', 'financeiro') then
    perform klasso.erro('sem_permissao', 'Só a gestão ou o financeiro confirmam matrículas.');
  end if;
  if v.status = 'confirmada' then return 'ja_confirmada'; end if;
  if v.status in ('cancelada', 'estornada') then perform klasso.erro('status_final', 'Matrícula cancelada ou estornada não pode ser confirmada.'); end if;
  if v.status not in ('pagamento_pendente', 'validacao') then
    perform klasso.erro('etapa', 'A matrícula precisa estar em pagamento pendente ou validação para ser confirmada.');
  end if;

  update klasso.enrollments set status = 'confirmada', confirmado_em = v_agora,
    confirmado_dia = (v_agora at time zone 'America/Sao_Paulo')::date,
    fechado_em = coalesce(fechado_em, v_agora)
  where id = p_id;
  insert into klasso.commissions (branch_id, enrollment_id, member_id, tipo, valor_cents)
  values (v.branch_id, v.id, v.responsavel_id, 'comissao', v.comissao_cents)
  on conflict (enrollment_id, member_id, tipo) do nothing;
  insert into klasso.enrollment_events (enrollment_id, de, para, motivo, ator_membro) values (p_id, v.status, 'confirmada', left(p_motivo, 500), v_eu.id);
  perform klasso.auditar(v.branch_id, 'matricula.confirmada', 'enrollments', p_id::text, jsonb_build_object('responsavel', v.responsavel_id));
  return 'confirmada';
end $$;

-- ---------------------------------------------------------------------
-- Cancelamento (antes de confirmar) e estorno (depois de confirmar): ajuste rastreável.
-- Nada é apagado: a comissão ganha um lançamento negativo e a matrícula sai da contagem de metas.
-- ---------------------------------------------------------------------
create or replace function klasso.cancelar_matricula(p_id uuid, p_motivo text) returns text
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v klasso.enrollments;
  v_eu klasso.members;
  v_para klasso.status_matricula;
  v_comissao bigint;
begin
  if char_length(coalesce(trim(p_motivo), '')) < 5 then perform klasso.erro('motivo', 'Informe o motivo (mínimo 5 caracteres).'); end if;
  select * into v from klasso.enrollments where id = p_id for update;
  if v.id is null then perform klasso.erro('nao_encontrada', 'Matrícula não encontrada.'); end if;
  v_eu := klasso.meu_membro(v.branch_id);
  if v_eu.id is null or v_eu.papel not in ('admin', 'gestor', 'financeiro') then
    perform klasso.erro('sem_permissao', 'Só a gestão ou o financeiro cancelam matrículas.');
  end if;
  if v.status in ('cancelada', 'estornada') then return v.status::text; end if;

  v_para := case when v.status = 'confirmada' then 'estornada' else 'cancelada' end;
  update klasso.enrollments set status = v_para,
    cancelado_em = case when v_para = 'cancelada' then now() end,
    estornado_em = case when v_para = 'estornada' then now() end
  where id = p_id;

  select valor_cents into v_comissao from klasso.commissions where enrollment_id = p_id and member_id = v.responsavel_id and tipo = 'comissao';
  if v_comissao is not null and v_comissao > 0 then
    insert into klasso.commissions (branch_id, enrollment_id, member_id, tipo, valor_cents)
    values (v.branch_id, p_id, v.responsavel_id, 'estorno', -v_comissao)
    on conflict (enrollment_id, member_id, tipo) do nothing;
  end if;

  insert into klasso.enrollment_events (enrollment_id, de, para, motivo, ator_membro) values (p_id, v.status, v_para, left(trim(p_motivo), 500), v_eu.id);
  perform klasso.auditar(v.branch_id, 'matricula.' || v_para, 'enrollments', p_id::text, jsonb_build_object('de', v.status));
  return v_para::text;
end $$;

-- ---------------------------------------------------------------------
-- Pagamento vindo de integração (webhook): idempotente pelo ID do evento e pelo ID externo.
-- Só o servidor (conexão de serviço) chama; usuários não têm permissão.
-- Pagamento não muda responsável nem expediente; leva a matrícula para "validação".
-- ---------------------------------------------------------------------
create or replace function klasso.registrar_pagamento_integracao(
  p_provedor text, p_id_evento text, p_tipo_evento text, p_id_externo text, p_enrollment uuid, p_valor_cents bigint, p_pago_em timestamptz
) returns text
language plpgsql security definer set search_path = klasso, pg_temp as $$
declare
  v_evento bigint;
  v klasso.enrollments;
  v_pag uuid;
begin
  insert into klasso.webhook_events (provedor, id_evento, tipo) values (p_provedor, p_id_evento, p_tipo_evento)
  on conflict (provedor, id_evento) do nothing
  returning id into v_evento;
  if v_evento is null then return 'duplicado'; end if;

  select * into v from klasso.enrollments where id = p_enrollment for update;
  if v.id is null then
    update klasso.webhook_events set status = 'ignorado', detalhe = 'matrícula não encontrada', processado_em = now() where id = v_evento;
    return 'ignorado';
  end if;

  insert into klasso.payments (branch_id, enrollment_id, provedor, id_externo, tipo, valor_cents, pago_em)
  values (v.branch_id, v.id, p_provedor, p_id_externo, 'pagamento', p_valor_cents, coalesce(p_pago_em, now()))
  on conflict (provedor, id_externo, tipo) do nothing
  returning id into v_pag;

  if v_pag is not null and v.status = 'pagamento_pendente' then
    update klasso.enrollments set status = 'validacao' where id = v.id;
    insert into klasso.enrollment_events (enrollment_id, de, para, motivo, origem) values (v.id, v.status, 'validacao', 'pagamento recebido', 'integracao');
  end if;
  update klasso.webhook_events set status = 'processado', processado_em = now() where id = v_evento;
  perform klasso.auditar(v.branch_id, 'pagamento.recebido', 'payments', coalesce(v_pag::text, 'repetido'), jsonb_build_object('provedor', p_provedor));
  return case when v_pag is null then 'pagamento_repetido' else 'processado' end;
end $$;

-- permissões de execução
grant execute on function klasso.definir_meta(uuid, uuid, date, integer, text, klasso.produto) to authenticated;
grant execute on function klasso.definir_calendario(uuid, jsonb) to authenticated;
grant execute on function klasso.criar_matricula(jsonb) to authenticated;
grant execute on function klasso.avancar_matricula(uuid, klasso.status_matricula, text) to authenticated;
grant execute on function klasso.confirmar_matricula(uuid, text) to authenticated;
grant execute on function klasso.cancelar_matricula(uuid, text) to authenticated;
revoke all on function klasso.registrar_pagamento_integracao(text, text, text, text, uuid, bigint, timestamptz) from public, anon, authenticated;
revoke all on function klasso.auditar(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function klasso.erro(text, text) from public, anon;
grant execute on function klasso.erro(text, text) to authenticated;
