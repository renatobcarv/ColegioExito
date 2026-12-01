# Klasso

CRM comercial interno da **TEC Mais Valparaíso de Goiás**, no ambiente digital do Colégio Êxito. Prioridade: **metas mensais individuais e institucionais**, com desdobramento semanal e diário, e consolidação de todas as matrículas (presenciais e remotas).

Especificação, prompt mestre, tokens e assets: [`docs/klasso/`](../../docs/klasso/). Decisões e pendências: [`DECISIONS.md`](DECISIONS.md). Testes executados: [`VERIFICACAO.md`](VERIFICACAO.md).

## O que já funciona (incremento 1 · fluxo vertical)

| Módulo | O que faz |
| --- | --- |
| Login e papéis | Supabase Auth (produção) ou usuários fictícios (desenvolvimento). Papéis: admin, gestor, coordenador, matriculador, financeiro. |
| Metas | Meta mensal institucional e individual, **versionada** com justificativa e histórico; alerta quando a soma individual diverge da institucional. |
| Calendário | Dias de trabalho, folga, feriado e ausência por colaborador, com expediente presencial/remoto. Gera seg–sex do mês sem apagar folgas. |
| Motor de metas | Cotas diárias inteiras pelo calendário, semanas parciais, plano original × realizado, restante e **ritmo necessário**, replanejamento sem mexer no histórico. |
| Matrículas | Cadastro rápido, snapshot do preço, idempotência (duplo clique não duplica), um aluno não tem duas matrículas ativas no mesmo curso, etapas, confirmação atômica, cancelamento e estorno com ajuste de comissão. |
| Dashboards | Individual (meta mensal dominante, semana, dia, ritmo, ações prioritárias, comissão própria) e gerencial (meta coletiva, desempenho por matriculador, receitas separadas, comparativo de expedientes, filtros e detalhamento até a matrícula). |
| Integração | Webhook do Asaas (sandbox) idempotente. |
| Segurança | RLS em todas as tabelas, escrita só por funções que conferem o papel, auditoria com ator e horário. |

Ainda não: pipeline/CRM completo, turmas, financeiro detalhado, expedientes com ponto, relatórios. Veja a seção 4 de `DECISIONS.md`.

## Rodar localmente

Requisitos: Node 22+, PostgreSQL 15+ (os binários do 16 em `/usr/lib/postgresql/16/bin` ou `PG_BIN=...`).

```bash
cd apps/klasso
npm install
cp .env.example .env.local      # preencha KLASSO_DEV_SECRET com 32+ caracteres aleatórios
npm run db:local                # cria o banco local com as migrations e os dados FICTÍCIOS
npm run dev                     # http://localhost:3100
```

No modo `dev`, a tela de login mostra os usuários fictícios (Henrique gestor demo, matriculadores A/B/C, coordenação, financeiro). Esse modo **nunca** funciona com `VERCEL_ENV=production`.

## Testes

```bash
npm run db:local          # recria o banco (os testes de banco gravam dados de teste nele)
npm run test              # domínio (metas, finanças) + regras de banco (acesso, concorrência, idempotência)
npm run build
npm run test:e2e          # Playwright: recria o banco, sobe "next start" e percorre o fluxo crítico
```

## Implantar (quando autorizado — ver P1 em DECISIONS.md)

1. **Supabase** (recomendado: projeto próprio do Klasso). No SQL Editor, rode em ordem `db/migrations/0001…`, `0002…`, `0003…`. **Não rode** `db/local/` nem o seed em produção.
2. Crie os usuários em **Authentication → Users** e vincule cada um em `klasso.members` (unidade, nome, papel). Exemplo no fim desta página.
3. **Vercel**: novo projeto apontando para este repositório com **Root Directory = `apps/klasso`**. Variáveis:
   - `KLASSO_DATABASE_URL` = string do **pooler em modo transação** (porta 6543) do Supabase (só servidor);
   - `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
   - `KLASSO_AUTH_MODE=supabase`;
   - `KLASSO_ASAAS_WEBHOOK_TOKEN` (sandbox primeiro).
4. Domínio próprio (ex.: `klasso.colegioexito.com.br`) em Settings → Domains.
5. Asaas **sandbox**: webhook para `https://<domínio>/api/webhooks/asaas` com o mesmo token; cobranças com `externalReference` = id da matrícula.

```sql
-- vincular uma pessoa (o user_id é o UUID do usuário criado em Authentication)
insert into klasso.organizations (nome, slug) values ('TEC Mais', 'tec-mais') returning id;
insert into klasso.branches (organization_id, nome, cidade, uf) values ('<org>', 'TEC Mais Valparaíso de Goiás', 'Valparaíso de Goiás', 'GO') returning id;
insert into klasso.members (organization_id, branch_id, user_id, nome, email, papel)
values ('<org>', '<unidade>', '<user_id>', 'Nome da pessoa', 'email@dominio', 'matriculador');
```

## Estrutura

```
apps/klasso
├─ db/migrations      SQL versionado (schema klasso, RLS, funções)
├─ db/seed            dados FICTÍCIOS para desenvolvimento/homologação
├─ db/local           imitação mínima do Supabase para o Postgres local (não usar em produção)
├─ src/domain         regras puras: metas (distribuição, ritmo) e finanças (centavos)
├─ src/lib            conexão com o banco (como o usuário) e autenticação
├─ src/server         sessão, consultas e ações (Zod + funções do banco)
├─ src/app            telas (Next.js App Router) e webhook
├─ tests/db           regras de acesso e integridade no banco
└─ e2e                fluxo crítico no navegador (Playwright)
```
