# Gestão comercial TEC Mais (white label Klasso)

CRM comercial interno da **TEC Mais Valparaíso de Goiás**. Para a equipe o sistema é **100% TEC Mais** (logo, cores azul-marinho `#000066` e laranja `#F06022`, títulos); **Klasso** é só o software que o fornece, citado em “Desenvolvido por Klasso” no rodapé do menu. O código, o schema `klasso` e as variáveis `KLASSO_*` mantêm o nome técnico. Prioridade: **metas mensais individuais e institucionais**, com desdobramento semanal e diário, e consolidação de todas as matrículas (presenciais e remotas).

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
| Visualização de resultados | Gráfico do mês (realizado acumulado × plano, com meta, “hoje”, dica ao passar o mouse/teclado e versão em tabela), **ranking da equipe** por % da meta, **metas por produto** (técnicos × rápidos, opcionais e versionadas) e **painel para TV** em `/tv` (gestão/coordenação; atualiza a cada 60 s; sem nomes de alunos, telefones, valores ou comissões). |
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

## Implantar em `klasso.colegioexito.com.br` (mesmo projeto Supabase do site)

Decisão: subdomínio `klasso.colegioexito.com.br` e **o mesmo projeto Supabase** do site (schema `klasso` separado). Como o projeto também guarda o cofre de senhas e os cadastros do site, o app conecta com o usuário **`klasso_app`** (migration 0004), que só enxerga o Klasso pelas regras de acesso, e **nunca** com `postgres`.

### 1. Banco (Supabase → SQL Editor)
1. Rode, nesta ordem, o conteúdo de `db/migrations/0001_klasso_base.sql`, `0002_klasso_operacoes.sql`, `0003_klasso_agregados.sql`, `0004_klasso_papel_app.sql` e `0005_klasso_produtos.sql`. Em um banco que já tem 0001–0004, rode só a `0005`. Não rode `db/local/` nem `db/seed/` em produção.
2. Defina a senha do usuário do app (gere uma forte e não a guarde no Git):
   ```sql
   alter role klasso_app with password '<senha forte>';
   ```
   Se o passo 1 der erro em `grant authenticated to klasso_app` (permissão negada), **pare** e avise antes de seguir: a alternativa é conectar como `postgres`, que funciona mas dá ao Klasso acesso ao banco inteiro (inclusive cofre e cadastros). Só use com aceite explícito da gestão.
3. **Não** adicione o schema `klasso` em Settings → API → Exposed schemas. O app fala com o banco direto pelo servidor; a API pública não precisa enxergar o Klasso.

### 2. Unidade e equipe
Crie cada pessoa em **Authentication → Users → Add user** (com "Auto Confirm User") e depois rode `db/setup/unidade-tec-mais.sql` trocando os e-mails e papéis.

### 3. Vercel
1. **Add New → Project →** importe `renatobcarv/ColegioExito`.
2. **Root Directory:** `apps/klasso` (Framework: Next.js).
3. **Environment Variables** (Production):
   - `KLASSO_DATABASE_URL` = `postgres://klasso_app.<project-ref>:<senha>@<host-do-pooler>:6543/postgres` (Supabase → Connect → Transaction pooler, trocando o usuário `postgres.<ref>` por `klasso_app.<ref>`);
   - `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (as mesmas do site);
   - `KLASSO_AUTH_MODE` = `supabase`;
   - `KLASSO_ASAAS_WEBHOOK_TOKEN` (quando ativar o sandbox do Asaas).
4. **Deploy**. Depois, em **Settings → Domains**, adicione `klasso.colegioexito.com.br`. Se o DNS do domínio não estiver na Vercel, crie um registro **CNAME** `klasso` → `cname.vercel-dns.com`.
5. **Ignored Build Step** (opcional, recomendado): `git diff HEAD^ HEAD --quiet -- apps/klasso` para não rebuildar o Klasso quando só o site mudar.

### 4. Asaas (sandbox primeiro)
Webhook para `https://klasso.colegioexito.com.br/api/webhooks/asaas` com o mesmo token de `KLASSO_ASAAS_WEBHOOK_TOKEN`; cobranças com `externalReference` = id da matrícula.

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
