-- TEC Mais Academy · bônus de Coleta de Sangue (curso de Injetáveis)
-- Rode no Supabase → SQL Editor. Depois, faça um novo deploy na Vercel (Redeploy) para o módulo ir ao ar cifrado.
insert into public.academy_chaves (modulo, descricao) values
  ('coleta', 'Injetáveis · Bônus 4 · Coleta de Sangue')
on conflict (modulo) do nothing;

-- Liberar para quem já tem os bônus de Injetáveis (todos que têm o módulo "calculo"):
insert into public.academy_acessos (email, modulo)
select distinct a.email, 'coleta' from public.academy_acessos a where a.modulo = 'calculo'
on conflict (email, modulo) do nothing;
