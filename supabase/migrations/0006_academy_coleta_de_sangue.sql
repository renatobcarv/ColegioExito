-- A chave é gerada pelo default de academy_chaves. A disponibilidade é por aluno.
insert into public.academy_chaves (modulo, descricao)
values ('coleta-de-sangue', 'Injetáveis · Coleta de Sangue')
on conflict (modulo) do nothing;
