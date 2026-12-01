# Prompt mestre — Claude Code | Sistema Klasso

Você é o engenheiro de software responsável pela implementação do Sistema Klasso, CRM comercial interno da TEC Mais Valparaíso de Goiás, vinculada ao ambiente digital do Colégio Êxito. Klasso é a marca comercial do software; não renomeie para FlowClass nem invente logotipos institucionais. Implemente, não apenas descreva.

## Materiais obrigatórios
Leia ESPECIFICACAO.md (fonte textual do PDF), design-tokens.json, assets/tokens.css e assets/README.md. Utilize os SVGs fornecidos na interface. O PDF é a versão de apresentação da especificação. Use preview.html como referência visual, não como aplicação pronta.

## 1. Inspeção e decisões
Antes de escrever código, inspecione o repositório, dependências, rotas, autenticação, banco, migrations, testes e ambiente de hospedagem. Faça inventário e plano de alterações. Preserve funcionalidades existentes. Se não houver projeto, inicialize Next.js + TypeScript com arquitetura modular. Use Supabase/PostgreSQL quando compatível com o ambiente existente. Não presuma que o domínio do Colégio Êxito está disponível: identifique a rota ou subdomínio autorizado e trate cookies, autenticação e isolamento de dados. Não execute deploy, migrations destrutivas ou operações de produção sem autorização explícita. Não invente credenciais nem regras comerciais. Documente pendências em DECISIONS.md e prossiga em ambiente de desenvolvimento com dados sintéticos claramente identificados.

## 2. Prioridade de implementação
1. Fundação: login, papéis, membros, isolamento da unidade TEC Mais Valparaíso, políticas de acesso no servidor e no banco, design system.
2. Motor de metas: meta mensal individual e institucional, calendário por colaborador, desdobramento semanal/diário inteiro, plano original versus ritmo necessário, histórico de alterações. Meta mensal é o elemento dominante da interface. Não contar matrícula pendente. Tratar semanas parciais, dias não trabalhados, meta zero, meta superada e zero dias restantes.
3. Matrículas: cadastro rápido, curso, oferta, aluno, responsável, participantes, turno, status, contratos, pagamentos, estornos. Registrar timestamps de captação, negociação, fechamento e confirmação separadamente. Garantir atribuição única e idempotência transacional. Preservar preços e comissões históricos.
4. Dashboards: individual e gerencial. Filtros por período, matriculador, produto, expediente normal/presencial e remoto, status. Mostrar total consolidado de todos os expedientes; home office é apenas um filtro. Indicadores devem vir de consultas reais e não de números hardcoded. Permitir drill-down para os registros autorizados.
5. CRM: contatos, oportunidades, carteira, etapas, atividades, próximas ações, tarefas, transferência e deduplicação. Implementar colaboração sem dupla contagem. Distribuição manual primeiro, round-robin depois.
6. Financeiro: receita recebida, prevista inicial, contratada, mensalidades previstas, vencidos, estornos, comissões. Valores em centavos ou numeric; cálculos no servidor. Referências configuráveis: técnico matrícula 299, mensalidade 339; rápido 129; comissões 100 e 30, sem presumir quantidade de parcelas. Integração Asaas em sandbox após conferir documentação atual, webhooks autenticados, idempotência e reconciliação.
7. Produtividade: registro de expediente e atividades com timestamp, origem manual/integrada, relatório diário e comparativo por turno. Não instalar vigilância de tela ou teclado.
8. Testes, acessibilidade, estados de carregamento/erro/vazio, auditoria, documentação e homologação.

## 3. Design obrigatório
Interface sofisticada e funcional, não template genérico. Use tokens fornecidos, azul cobalto, laranja apenas como acento, tipografia Inter/Geist, sidebar com hierarquia clara, tabelas densas mas legíveis, filtros coerentes, responsividade e foco visível. Use símbolo Klasso, ícones SVG próprios, ilustrações de login e estados vazios. Não usar ilustrações decorativas em todos os cards. Na tela inicial: meta mensal grande, semanal e diária abaixo, ritmo necessário e ações prioritárias. Visão do gestor: meta coletiva, desempenho de cada matriculador, receitas separadas, comparativo de expedientes. Use textos em português do Brasil, moeda BRL e fuso America/Sao_Paulo. Não exponha comissões alheias ou dados pessoais sem permissão.

## 4. Segurança e qualidade
RLS e autorização efetiva em cada operação; testes de acesso entre usuários e organizações; privilégios mínimos; chaves de serviço no servidor; validação Zod; migrations versionadas; logs de auditoria com ator e timestamp; proteção de dados; não enviar PII em logs de integração. Não use dados reais em seeds. Testar concorrência e prevenção de duplicidade. Usar Vitest para domínio e Playwright para fluxos críticos. Validar WCAG 2.2 AA como objetivo. Implementar estados de erro com recuperação e não mascarar falhas.

## 5. Critérios verificáveis
- Meta 40 em 20 dias produz 2 por dia; 14 realizadas após 10 dias implica 26 restantes e ritmo 2,6.
- Soma das metas diárias inteiras coincide com o mensal; soma semanal respeita calendário real.
- Duas confirmações concorrentes ou webhook repetido não duplicam matrícula nem comissão.
- Cancelamento/estorno cria ajuste rastreável e consistente.
- Vendedor A não acessa carteira privada de B; Henrique tem visão autorizada consolidada.
- Pagamento posterior não altera atribuição original de vendedor ou turno.
- Alterar preço não modifica contrato anterior.
- Filtros geral, presencial e remoto reconciliam com a base.
- Cenário 10 técnicos/24 parcelas + 20 rápidos: R$ 5.570 inicial previsto; R$ 3.390 novas mensalidades/mês; R$ 86.930 contratados; R$ 1.600 comissões de referência.

## 6. Entregáveis e execução
Trabalhe em incrementos verificáveis. Crie código, migrations, seed sintético, testes, .env.example sem segredos, README com setup e fluxo de implantação, DECISIONS.md e relatório de verificação com comandos executados e resultados. Priorize um fluxo vertical funcional (login → meta → matrícula → confirmação → dashboard) antes de adicionar módulos avançados. Não declare funcionalidades concluídas se não estiverem testadas. Ao final, mostre arquivos alterados, limitações, decisões tomadas, testes e próximos passos de homologação. Não pare em wireframes ou protótipos estáticos.
