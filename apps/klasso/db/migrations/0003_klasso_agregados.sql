-- =====================================================================
-- Klasso · 0003 · agregados sem dados pessoais
-- O matriculador acompanha a meta institucional sem enxergar matrículas, alunos ou comissões dos colegas.
-- =====================================================================

-- confirmadas por dia na unidade (só números), para qualquer membro ativo da unidade
create or replace function klasso.confirmadas_por_dia(p_branch uuid, p_de date, p_ate date)
returns table (dia date, total integer)
language plpgsql stable security definer set search_path = klasso, pg_temp as $$
begin
  if (klasso.meu_membro(p_branch)).id is null then
    perform klasso.erro('sem_acesso', 'Você não faz parte desta unidade.');
  end if;
  return query
    select e.confirmado_dia, count(*)::integer
    from klasso.enrollments e
    where e.branch_id = p_branch and e.status = 'confirmada' and e.confirmado_dia between p_de and p_ate
    group by e.confirmado_dia
    order by e.confirmado_dia;
end $$;

-- dias em que pelo menos um matriculador trabalha (calendário institucional derivado)
create or replace function klasso.dias_uteis_unidade(p_branch uuid, p_de date, p_ate date)
returns table (dia date)
language plpgsql stable security definer set search_path = klasso, pg_temp as $$
begin
  if (klasso.meu_membro(p_branch)).id is null then perform klasso.erro('sem_acesso', 'Você não faz parte desta unidade.'); end if;
  return query
    select distinct c.dia from klasso.calendar_days c
    join klasso.members m on m.id = c.member_id and m.ativo and m.papel = 'matriculador'
    where c.branch_id = p_branch and c.tipo = 'trabalho' and c.dia between p_de and p_ate
    order by c.dia;
end $$;

grant execute on function klasso.confirmadas_por_dia(uuid, date, date), klasso.dias_uteis_unidade(uuid, date, date) to authenticated;
