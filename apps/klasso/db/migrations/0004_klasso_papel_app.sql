-- =====================================================================
-- Klasso · 0004 · usuário de conexão do app com privilégio mínimo
--
-- O Klasso divide o projeto Supabase com o site (cofre de senhas, cadastro, Academy).
-- Por isso o app NÃO conecta como "postgres": usa "klasso_app", que:
--   * sozinho não lê nem grava tabela nenhuma (NOINHERIT);
--   * só consegue assumir o papel "authenticated" (e aí valem as regras RLS do Klasso);
--   * só executa as duas funções de integração (webhook de pagamento).
-- Nada do schema public (site, cofre, cadastros) fica acessível a ele.
--
-- A SENHA NÃO FICA NO GIT. Depois de rodar este arquivo, no SQL Editor:
--   alter role klasso_app with password '<senha forte gerada>';
-- =====================================================================

do $$ begin
  create role klasso_app login noinherit;
exception when duplicate_object then null; end $$;

grant authenticated to klasso_app;
grant usage on schema klasso to klasso_app;

-- evento de webhook que não muda nada no Klasso (registrado só para idempotência e conferência)
create or replace function klasso.registrar_evento_ignorado(p_provedor text, p_id_evento text, p_tipo text, p_detalhe text)
returns void language sql security definer set search_path = klasso, pg_temp as $$
  insert into klasso.webhook_events (provedor, id_evento, tipo, status, detalhe, processado_em)
  values (left(p_provedor, 40), left(p_id_evento, 120), left(p_tipo, 80), 'ignorado', left(p_detalhe, 500), now())
  on conflict (provedor, id_evento) do nothing;
$$;

revoke all on function klasso.registrar_evento_ignorado(text, text, text, text) from public, anon, authenticated;
grant execute on function klasso.registrar_evento_ignorado(text, text, text, text) to klasso_app;
grant execute on function klasso.registrar_pagamento_integracao(text, text, text, text, uuid, bigint, timestamptz) to klasso_app;
grant execute on function klasso.erro(text, text) to klasso_app;
