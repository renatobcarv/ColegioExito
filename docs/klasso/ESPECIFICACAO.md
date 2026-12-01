# Sistema Klasso — Especificação de produto

TEC Mais | Valparaíso de Goiás · Colégio Êxito

## Visão e escopo

**Propósito** — Klasso é o software comercial de Renato, implantado como sistema interno da TEC Mais Valparaíso de Goiás, no ambiente digital do Colégio Êxito. O domínio e a rota definitivos dependem de autorização e da arquitetura existente. Não misturar dados do colégio e da unidade técnica.

**Objetivo** — Centralizar as matrículas de todos os matriculadores, metas, produtividade, receita, comissões e acompanhamento gerencial. A meta mensal é o objetivo principal; metas semanais e diárias são desdobramentos operacionais.

**Perfis** — Henrique: gestão institucional e financeira. Coordenador: distribuição de leads, metas autorizadas e supervisão. Matriculador: carteira, atividades, matrículas e metas próprias. Financeiro: validação e conciliação. Administrador: configuração e segurança.

**Escopo do MVP** — Autenticação individual, metas, calendário, matrículas, cursos, dashboard, filtros por expediente, histórico de atividades e auditoria. Pipeline e integrações evoluem sem impedir o uso inicial.

**Fora do escopo inicial** — ERP acadêmico completo, folha de pagamento, prontuário, vigilância de tela, microserviços e comercialização multitenant ativa. Preparar isolamento organizacional sem complicar a unidade piloto.

## Motor de metas

**Hierarquia** — Meta mensal institucional e metas mensais por matriculador, configuráveis separadamente. A soma das metas individuais deve ser conciliada com a institucional, com alerta se divergir. Permitir metas por produto e distinguir técnico de rápido.

**Calendário e distribuição** — Cada colaborador possui dias e turnos planejados, folgas, feriados e ausências. Distribuir quantidades inteiras por dia útil: diferença entre os pisos de M × i/N e M × (i−1)/N. Somar os dias da semana para sua meta semanal, inclusive semanas parciais.

**Ritmo dinâmico** — Exibir plano original, realizado, diferença acumulada, restante e ritmo necessário: máximo(0, meta − confirmadas) / dias disponíveis. Tratar zero dias sem divisão. Replanejar o restante sem alterar o histórico do plano.

**Exemplo** — Meta 40 em 20 dias = 2/dia. Após 10 dias e 14 matrículas, faltam 26 em 10 dias: 2,6/dia. Distribuir seis dias de 3 e quatro de 2, conforme calendário.

**Validação e histórico** — Alterações exigem gestor autorizado, justificativa, data e versão. Pagamentos pendentes não contam; cancelamentos e estornos geram ajustes rastreáveis. Definir competência e política de reabertura com Henrique.

## Matrículas e atribuição

**Registro** — Aluno/contato, oportunidade, curso, turma, oferta, responsável, participantes, datas de captação, negociação, fechamento e confirmação, expediente, matrícula, parcelas, vencimentos, contrato e status.

**Estados** — Rascunho → contrato pendente → pagamento pendente → validação → confirmada. Cancelada e estornada são estados explícitos. A confirmação exige requisitos contratuais e financeiros definidos pelo gestor.

**Atribuição** — Uma matrícula possui um responsável principal para a meta individual; colaboradores auxiliares são registrados. Comissão compartilhada depende de regra aprovada. A meta institucional conta uma única vez. Pagamento de madrugada não muda turno ou vendedor.

**Duplicidade** — Contato normalizado por telefone com revisão de possíveis homônimos; oportunidades distintas por curso. Chave única de matrícula conforme aluno, turma e regras de rematrícula. Transação atômica e idempotência para confirmação.

**Turmas** — Capacidade, vagas reservadas, confirmadas, horários, unidade, início e status. Impedir excesso de vagas com concorrência; permitir exceção autorizada e auditada.

## CRM colaborativo

**Pipeline** — Novo → atendimento → qualificado → negociação → aguardando pagamento → matriculado. Perdido e recuperação são saídas/reaberturas com motivo. Cada oportunidade tem responsável e próxima ação.

**Carteiras** — Distribuição manual no MVP; round-robin por disponibilidade em evolução. Gestor transfere carteira com motivo e histórico; não sobrescrever responsável de vendas passadas. Colaboradores autorizados podem assumir atendimento sem duplicar leads.

**Atividades** — Registrar ligação, mensagem, follow-up, proposta, visita, tarefa e resultado. Distinguir registro manual de evento integrado. Usar horário de servidor e vínculo com oportunidade.

**Rotina** — Iniciar expediente, consultar meta e tarefas, atender carteira, recuperar pendências, registrar venda, conferir resultados. Evitar duplicação em planilhas. Relatório diário deriva dos eventos do sistema.

**Privacidade** — Acesso à carteira própria e compartilhamentos autorizados; gestor vê equipe. Evitar exposição de telefone, CPF e comissões de terceiros. Não capturar webcam, tela ou teclado.

## Financeiro e produtividade

**Valores de referência** — Técnico: matrícula R$ 299, mensalidade R$ 339. Rápido: R$ 129. Comissões de referência: R$ 100 e R$ 30, sujeitas à confirmação. Quantidade de parcelas e descontos por oferta; preservar condições contratadas.

**Receita** — Separar recebida (pagamentos efetivos), inicial prevista, contratada (total do contrato), a receber, vencida, estornos e mensalidades previstas. Não confundir faturamento contratado com lucro ou caixa.

**Exemplo verificável** — 10 técnicos com 24 parcelas + 20 rápidos: receita inicial R$ 5.570; mensalidades previstas R$ 3.390/mês; receita contratada R$ 86.930. Comissões R$ 1.600. Com remuneração extra de R$ 800, saldo inicial R$ 3.170 antes dos demais custos.

**Expedientes** — Presencial e remoto são filtros, não sistemas separados. Registrar início/fim, correções autorizadas e atividades. Home office proposto 18h–21h; não assumir jornada presencial ou remuneração definitiva.

**Indicadores** — Conversão por coorte de leads, matrículas confirmadas, cancelamentos, tempo de resposta, follow-ups, matrículas/hora, receita por produto e vendedor. Ranking opcional por percentual da meta; comparar qualidade e distribuição dos leads.

## Experiência e design

**Direção visual** — Klasso: azul profundo, cobalto e laranja moderado. Marca do software em primeiro plano; identificação TEC Mais Valparaíso / GO e vínculo Colégio Êxito em texto. Não inventar logotipos institucionais. Assets SVG fornecidos no kit.

**Dashboard individual** — Meta mensal dominante, meta semanal e diária abaixo. Mostrar realizado, restante, dias úteis, ritmo necessário, tarefas urgentes, funil pessoal, matrículas recentes e comissão própria.

**Dashboard do Henrique** — Meta institucional, comparativo individual, receita contratada e recebida, produtos, turnos e períodos. Filtros compartilhados, detalhamento até matrícula, estados vazios, carregamento e erro.

**Navegação** — Visão geral; Metas; Leads; Pipeline; Matrículas; Turmas; Financeiro; Expedientes; Relatórios; Configurações. Adaptar à permissão. Mobile com navegação reduzida e tabelas responsivas.

**Sistema visual** — Inter/Geist ou fonte local equivalente; grid 8 px, bordas 8–12 px, foco visível, contraste WCAG 2.2 AA como objetivo. Ícones 24 px, rótulos claros, sem usar cor como único indicador. Sem gráficos decorativos ou excesso de cards.

## Requisitos funcionais

**P0 — Fundação** — RF01 login individual; RF02 membros e papéis; RF03 autorização servidor/banco; RF04 cursos e ofertas; RF05 metas institucional/individual; RF06 calendário; RF07 desdobramento; RF08 matrículas; RF09 confirmação; RF10 consolidação; RF11 dashboard pessoal; RF12 dashboard gestor.

**P0 — Integridade** — RF13 receitas/comissões; RF14 filtro turno; RF15 auditoria; RF16 contatos e oportunidades; RF17 deduplicação; RF18 pipeline mínimo; RF19 atividades; RF20 cancelamento/estorno; RF21 exportação gerencial autorizada.

**P1 — Operação** — RF22 distribuição manual e alternada; RF23 transferência; RF24 tarefas; RF25 motivos de perda; RF26 capacidade de turmas; RF27 expedientes; RF28 comparativos; RF29 relatórios; RF30 Asaas; RF31 importação; RF32 projeção de metas.

**P2 — Expansão** — RF33 ranking configurável; RF34 WhatsApp autorizado; RF35 campanhas; RF36 CPL/CAC; RF37 relatórios automáticos; RF38 outras unidades quando autorizadas. Evitar escopo prematuro.

## Arquitetura e dados

**Stack proposta** — Next.js + TypeScript; Tailwind e shadcn/ui; PostgreSQL/Supabase Auth e RLS; Zod; React Hook Form; Recharts; Playwright e Vitest. Reutilizar o stack existente se compatível. Monólito modular. Hospedagem conforme domínio autorizado.

**Entidades** — organizations, branches, profiles, memberships, roles, contacts, leads, lead_assignments, lead_activities, pipeline_stages, courses, course_offers, classes, enrollments, enrollment_contributors, contracts, payment_installments, payments, commission_rules, commissions, monthly_goals, goal_allocations, goal_adjustments, work_calendars, work_sessions, tasks, campaigns, webhook_events, audit_logs.

**Integridade** — Todas as tabelas de negócio possuem organização/unidade conforme escopo; chaves estrangeiras coerentes; valores em centavos ou numeric; timestamps UTC exibidos America/Sao_Paulo. Preservar snapshots de oferta e comissão. Não confiar em valores enviados pelo cliente.

**Segurança** — RLS por membro e função; validar autorização no servidor; negar acesso por padrão. Segredos somente no servidor, auditoria sem dados sensíveis, proteção contra abuso e exportações autorizadas. Backups e restauração testada.

**Integrações** — Asaas: validar autenticidade conforme documentação vigente, armazenar ID do evento, processar idempotentemente e reconciliar falhas. WhatsApp apenas por integração oficial/autorizada. Nunca usar credenciais reais em exemplos.

## Qualidade e homologação

**Não funcionais** — Objetivos iniciais: dashboard p95 até 2s sob carga acordada; operação de gravação local p95 até 1s; disponibilidade alvo 99,9%; responsividade a partir de 360px; backup diário; RPO 24h e RTO 4h; observabilidade e testes automatizados. Validar antes de prometer SLAs.

**Testes essenciais** — Meta 40/20 gera 2 por dia; soma diária = mensal; semana parcial correta; zero dias não divide; duas confirmações simultâneas contam uma; webhook repetido não duplica; estorno ajusta saldo; matriculador não acessa dados alheios; gestor visualiza consolidação; alteração de preço não muda contrato passado.

**Implantação** — 1. Inspecionar repositório e ambiente. 2. Fundação e segurança. 3. Metas/calendário. 4. Matrículas e financeiro. 5. Dashboards com dados reais. 6. Leads e atividades. 7. Integrações. 8. Homologação e treinamento. Cada etapa tem testes e demonstração.

**Decisões pendentes** — Domínio/rota e autorização de deploy; quantidade de matriculadores; meta 40 individual ou institucional; peso de técnicos e rápidos; regras de pagamento, cancelamento, divisão de comissão, descontos e jornada. Não inventar decisões; usar configuração e registrar pendências.

**Referências para validação** — IREB CPRE (ireb.org); Nielsen Norman Group (nngroup.com); WCAG 2.2 (w3.org/TR/WCAG22/); OWASP ASVS (owasp.org/www-project-application-security-verification-standard/); documentação Asaas (docs.asaas.com); Supabase RLS (supabase.com/docs). Links de referência, não verificados nesta etapa.