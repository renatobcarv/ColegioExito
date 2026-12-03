# Klasso · Relatório de verificação (incremento 1)

Data: 01/12/2026 (atualizado com a decisão de domínio e Supabase compartilhado). Ambiente: Node 22.23, PostgreSQL 16.15 local com imitação mínima do Supabase (`db/local/supabase-stub.sql`), Chromium/Playwright 1.63. **Sem deploy e sem acesso a Supabase ou Asaas reais.**

## Comandos executados e resultado

| Comando | Resultado |
| --- | --- |
| `npm run db:local` | Banco recriado: 5 migrations + seed fictício, sem erros. Migrations rodadas 2× seguidas sem erro (idempotentes). |
| `npm run test` | **51/51** passando (24 metas, 9 finanças, 18 regras de banco, incluindo meta por produto e agregado sem dados pessoais), com o app conectado como `klasso_app`; repetível sem recriar o banco |
| `npm run typecheck` | Sem erros |
| `npm run build` | Build de produção ok (inclui `/tv`) |
| `npm run test:e2e` | **10/10** passando (fluxo crítico + meta por produto, gráfico, ranking, TV e bloqueio da TV para matriculador) |
| `npm run build` na raiz (site Astro) | 0 erros: o site não foi afetado |
| Larguras 390 / 768 / 1366 px | Sem rolagem horizontal em Visão geral, Gestão, Matrículas, Metas e TV; TV conferida em 1920×1080; sem erros de JavaScript no console |

## Critérios de aceitação do prompt mestre

| Critério | Como foi verificado | Situação |
| --- | --- | --- |
| Meta 40 em 20 dias → 2/dia | `goals.test.ts` | ✅ |
| 14 realizadas após 10 dias → 26 restantes, ritmo 2,6 (seis dias de 3 e quatro de 2) | `goals.test.ts` | ✅ |
| Soma das cotas diárias = mensal; soma semanal respeita o calendário, com semanas parciais | `goals.test.ts` (8 combinações + dezembro/2026) | ✅ |
| Zero dias, meta zero, meta atingida e superada, folga hoje | `goals.test.ts` | ✅ |
| Pendente não conta | `goals.test.ts`, `regras.test.ts`, E2E 3 | ✅ |
| Duas confirmações simultâneas contam uma e geram uma comissão | `regras.test.ts` (Promise.all com gestor + financeiro) | ✅ |
| Webhook repetido não duplica | `regras.test.ts` e E2E 8 (rota HTTP real) | ✅ |
| Cancelamento/estorno cria ajuste rastreável | `regras.test.ts` (comissão +100/−100, eventos) e E2E 7 | ✅ |
| Vendedor A não acessa carteira de B; gestão vê o consolidado | `regras.test.ts` (matrículas, contatos, comissões, calendário, metas) e E2E 4/5 | ✅ |
| Outra organização não vê nada; visitante sem login não lê nada | `regras.test.ts` | ✅ |
| Usuário de conexão `klasso_app` sozinho não lê Klasso nem tabelas do site e não vira `postgres` | `regras.test.ts` | ✅ |
| Script da unidade real (`db/setup/unidade-tec-mais.sql`): vincula por e-mail, avisa quem falta, repetível | Rodado 2× no banco local | ✅ |
| Pagamento posterior não muda vendedor nem turno | `regras.test.ts` (webhook mantém responsável e expediente) | ✅ |
| Alterar preço não muda contrato anterior | `regras.test.ts` | ✅ |
| Filtros geral, presencial e remoto reconciliam | `regras.test.ts` (total = presencial + remoto) e E2E 6 | ✅ |
| Cenário 10 técnicos/24× + 20 rápidos: R$ 5.570; R$ 3.390/mês; R$ 86.930; R$ 1.600 | `finance.test.ts` | ✅ |
| Alteração de meta exige justificativa e guarda histórico | `regras.test.ts` e E2E 2 | ✅ |

## Limitações desta verificação

- O RLS foi testado num PostgreSQL 16 com `auth.uid()` simulado, e não num projeto Supabase real. As migrations usam apenas recursos do Supabase (papéis `authenticated`/`anon`, `auth.users`, `auth.uid()`), mas é preciso **rodar de novo os testes de banco contra um projeto Supabase de homologação**.
- O login por Supabase Auth (`KLASSO_AUTH_MODE=supabase`) foi compilado, mas **não foi testado** de ponta a ponta. Os testes usaram o modo de desenvolvimento.
- O webhook do Asaas segue o formato conhecido. **Falta validar** cabeçalho, eventos e campos no sandbox com a documentação vigente (P9).
- Acessibilidade: foco visível, rótulos, `role=progressbar` e textos ao lado das cores. Não foi feita auditoria WCAG 2.2 AA automatizada (axe) nem teste com leitor de tela.
- Desempenho (p95) não foi medido.
