-- =====================================================================
-- Klasso · 0005 · confirmadas por dia e por produto (só números, sem dados pessoais)
-- Usado nas metas por produto (técnico × rápido) da unidade.
-- =====================================================================
create or replace function klasso.confirmadas_por_dia_produto(p_branch uuid, p_de date, p_ate date)
returns table (dia date, produto klasso.produto, total integer)
language plpgsql stable security definer set search_path = klasso, pg_temp as $$
begin
  if (klasso.meu_membro(p_branch)).id is null then perform klasso.erro('sem_acesso', 'Você não faz parte desta unidade.'); end if;
  return query
    select e.confirmado_dia, e.produto, count(*)::integer
    from klasso.enrollments e
    where e.branch_id = p_branch and e.status = 'confirmada' and e.confirmado_dia between p_de and p_ate
    group by e.confirmado_dia, e.produto
    order by e.confirmado_dia;
end $$;

revoke all on function klasso.confirmadas_por_dia_produto(uuid, date, date) from public, anon;
grant execute on function klasso.confirmadas_por_dia_produto(uuid, date, date) to authenticated;
