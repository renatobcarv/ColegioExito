# Klasso · Decisões e pendências

Registro das decisões técnicas tomadas na implementação e do que **depende de aprovação** (gestão / Renato / Henrique). Nada aqui inventa regra comercial: onde a regra não estava definida, o sistema usa configuração ou deixa o ponto explícito.

## 1. Inventário do ambiente (antes de implementar)

| Item | Situação encontrada |
| --- | --- |
| Repositório | `renatobcarv/ColegioExito`: site institucional em **Astro** (estático), com páginas TEC Mais, cadastro, cofre de senhas e TEC Mais Academy |
| Hospedagem | Vercel (projeto do site, domínio `colegioexito.com.br`) |
| Banco/Auth | Supabase (plano gratuito), tabelas no schema `public` (`0001`–`0005` em `supabase/migrations/`) |
| Testes | Nenhum framework de testes no site |
| Ambiente desta implementação | Node 22, PostgreSQL 16 local, Playwright 1.63; sem Docker ativo (não foi possível subir o Supabase local completo) |

## 2. Decisões tomadas

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Klasso é um **app separado** em `apps/klasso/` (Next.js 15 + TypeScript), no mesmo repositório | O site é Astro estático; misturar um CRM autenticado nele aumentaria o risco para o site. O app tem seu próprio `package.json`, build e projeto Vercel. O `tsconfig` do site exclui `apps/`. |
| D2 | Dados em um **schema próprio `klasso`** | Não mistura com as tabelas do site (`public`). Funciona no mesmo projeto Supabase ou em um projeto separado (ver P1). |
| D3 | **Leitura protegida por RLS; escrita só por funções** (`security definer`) que conferem o papel | Nenhum `insert/update/delete` direto para usuários. Regras de negócio (idempotência, snapshot, versão de meta, estorno) ficam no banco, num lugar só. |
| D4 | O servidor acessa o Postgres **como o usuário logado**: `set local role authenticated` + `request.jwt.claims` na transação | O RLS vale em todas as consultas do app (inclusive as do servidor). Permite testar as regras de acesso de verdade num Postgres local. |
| D5 | Login de produção: **Supabase Auth** (e-mail e senha). Login de desenvolvimento com usuários fictícios só com `KLASSO_AUTH_MODE=dev` + segredo, **bloqueado** se `VERCEL_ENV=production` | Homologar e testar sem credenciais reais. |
| D6 | Valores em **centavos (bigint)**; contrato guarda **snapshot** da oferta (matrícula, mensalidade, parcelas, comissão) | Mudar preço não altera contrato anterior (testado). |
| D7 | **Só matrícula `confirmada` conta** para metas. O dia da meta é o **dia da confirmação** em America/Sao_Paulo | Pendente não conta (requisito). Ver P4 sobre competência. |
| D8 | Confirmação: só **gestão, financeiro ou admin**; a partir de `pagamento_pendente` ou `validacao` | Requisitos exatos de confirmação estão pendentes (P5); esta é a regra mínima segura. |
| D9 | Responsável e expediente são definidos **na criação** e não mudam por pagamento | “Pagamento de madrugada não muda turno ou vendedor” (testado). |
| D10 | Distribuição diária: cota do dia *i* = ⌊M·i/N⌋ − ⌊M·(i−1)/N⌋ sobre os **dias de trabalho do calendário** do colaborador | Fórmula da especificação; a soma é exata e as semanas parciais saem do próprio calendário. |
| D11 | Ritmo necessário = máx(0, meta − confirmadas) / dias disponíveis **de hoje em diante (hoje incluso)**; sem dias → `null`, nunca divide por zero | “Após 10 dias e 14 matrículas → 2,6/dia” (testado). |
| D12 | Metas são **versionadas** (nunca sobrescritas); a 2ª versão em diante exige justificativa. Institucional: gestão/admin. Individual: gestão/admin/coordenação | Histórico de alterações com ator e data. |
| D13 | Meta institucional é **independente** das individuais; o sistema mostra alerta se a soma divergir | Especificação: “alerta se divergir”. |
| D14 | Coordenação vê a equipe, mas **não vê comissões nem receita por pessoa**; isso é só gestão, financeiro e admin | “Não exponha comissões alheias”. Ajustável se a gestão decidir diferente. |
| D15 | Webhook Asaas: token no cabeçalho `asaas-access-token`, comparação em tempo constante; ID do evento e ID do pagamento únicos; pagamento leva a matrícula para **validação** (não confirma sozinho) | Idempotência e conciliação; a confirmação final continua humana até a regra P5. |
| D16 | Estilo em **CSS próprio com os tokens do kit**, sem Tailwind/shadcn | Menos dependências e controle fino do visual do kit; a especificação permite “reutilizar o stack compatível”. Pode migrar depois sem mudar regras. |
| D18 | Com o Supabase compartilhado, o app conecta como **`klasso_app`** (NOINHERIT): sem papel assumido não lê nada; só assume `authenticated` (RLS) e executa as funções de webhook. O schema `klasso` **não** é exposto na API pública | O mesmo projeto guarda o cofre de senhas e os cadastros do site: um vazamento da conexão do Klasso não pode abrir o resto. Testado em `regras.test.ts`. |
| D19 | Ranking mostra só contagens e % da meta (sem valores nem comissões); matriculador não vê o ranking nem a TV | Motiva sem expor remuneração alheia. |
| D20 | Painel de TV (`/tv`) exige login de gestão/coordenação e mostra só primeiro nome do matriculador, curso e horário | A TV fica em área comum: nada de dados de alunos ou dinheiro na tela. |
| D21 | Meta por produto é opcional e independente da meta geral (mesma regra de versão com justificativa) | A unidade pode cobrar técnicos e rápidos separadamente sem mexer na meta principal. |
| D22 | Marca **white label**: a interface é TEC Mais (logo e cores da TEC Mais); Klasso aparece só como “Desenvolvido por Klasso” | Pedido da gestão: o sistema é da TEC Mais; Klasso é o fornecedor. Paleta dos gráficos revalidada com o azul TEC Mais (claro `#2E44D8`, escuro `#8190FF`). |
| D17 | Navegação mostra **só os módulos que existem**. Leads/pipeline, turmas, financeiro detalhado, expedientes e relatórios ainda não aparecem | Não fingir funcionalidade pronta. |

## 3. Pendências que precisam de decisão (não inventadas)

| # | Pendência | O que o sistema faz hoje |
| --- | --- | --- |
| P1 | ~~Domínio e projeto Supabase~~ **Decidido (01/12/2026):** `klasso.colegioexito.com.br`, projeto Vercel próprio (Root Directory `apps/klasso`) e **o mesmo projeto Supabase** do site | Ver D18. Os logins do Supabase Auth são compartilhados com o site; só quem está em `klasso.members` entra no Klasso. |
| P2 | Quantidade de matriculadores e quem é admin | Seed fictício com 3 matriculadores, gestão, coordenação e financeiro. |
| P3 | Meta 40 é **individual ou institucional**? Peso de técnico × rápido? Metas por produto? | Ambas configuráveis; o banco já aceita meta por produto (`produto`), a interface ainda usa “todos os produtos”. |
| P4 | **Competência** da matrícula (dia da confirmação × dia do fechamento) e **política de reabertura** de mês | Conta no dia da confirmação; mês não é travado. |
| P5 | Requisitos para **confirmar** (contrato assinado? primeiro pagamento? validação do financeiro?) | Confirmação manual por gestão/financeiro a partir de pagamento pendente ou validação. |
| P6 | **Comissão compartilhada** entre colaboradores e descontos | Registra colaboradores auxiliares, mas a comissão vai 100% para o responsável principal (valor de referência da oferta). |
| P7 | Valores de referência (técnico R$ 299 + R$ 339/mês; rápido R$ 129; comissões R$ 100 e R$ 30) | Usados só no seed e editáveis por oferta. O APH hoje é vendido a R$ 149 no site: ajustar a oferta quando confirmado. |
| P8 | Jornada e remuneração do **home office** (proposta 18h–21h) | Expediente é só filtro (presencial/remoto) por matrícula e por dia do calendário. |
| P9 | Documentação **vigente** do Asaas (cabeçalho do token, nomes dos eventos, campos) | Implementado conforme o padrão conhecido; **validar no sandbox** antes de produção. |
| P10 | Política de retenção, backup/restauração testada e RPO/RTO | Dependem do plano do Supabase escolhido. |

## 4. Fora deste incremento (próximas etapas)

CRM completo (contatos com deduplicação assistida, oportunidades, pipeline com etapas e motivos de perda, atividades, tarefas, transferência de carteira, distribuição manual e round-robin), turmas com capacidade e concorrência de vagas, financeiro detalhado (parcelas, vencidos, a receber, conciliação), registro de expediente (início/fim, correções autorizadas), relatórios e exportação gerencial autorizada, importação. O schema já tem `organization_id`/`branch_id` em tudo para crescer sem retrabalho.
