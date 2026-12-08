# Colégio Êxito — site institucional

Landing page de matrículas do Colégio Êxito (Novo Gama e Valparaíso de Goiás).
Site estático feito com [Astro](https://astro.build): carrega rápido, é bem indexado pelo Google e pode ser hospedado de graça.

## Rodar no computador

Precisa do Node.js 22 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:4321
npm run build    # gera a versão final em dist/
```

## Onde editar o conteúdo

### No Supabase (dia a dia da secretaria)

**Unidades, segmentos, depoimentos e perguntas** são editados no painel do Supabase, em **Table Editor**:

| Tabela | O que tem |
| --- | --- |
| `unidades` | endereço, horário, telefones, WhatsApp, link do mapa, foto da fachada |
| `segmentos` | Berçário ao Polo Unopar: nome, faixa etária, texto, foto |
| `depoimentos` | só aparece no site com `autorizado` = true (LGPD) |
| `perguntas` | perguntas frequentes |
| `galeria` | fotos das atividades (carrossel "Vida no Êxito"); aparece quando houver pelo menos uma |

- `publicado` = false esconde a linha sem apagar.
- `ordem` define a sequência no site.
- **Fotos:** suba em **Storage → fotos** (ex.: `segmentos/bercario.jpg`) e escreva esse caminho na coluna `foto`.
- Telefones: só números ou com máscara, tanto faz.

O site lê o Supabase **na publicação**. Com o webhook abaixo configurado, cada edição publica o site sozinha em ~1 minuto.

#### Configurar uma vez

1. **Criar as tabelas:** Supabase → **SQL Editor** → rode `supabase/migrations/0001_conteudo.sql` e depois `0002_galeria.sql` (um de cada vez, botão **Run**). O primeiro já vem com o conteúdo atual do site.
2. **Variáveis na Vercel** (Settings → Environment Variables): `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (a integração Supabase da Vercel já cria essas).
3. **Atualização automática:**
   - Vercel → Settings → Git → **Deploy Hooks** → crie um hook para a branch `main` e copie a URL.
   - Supabase → Database → **Webhooks** → Create: tabelas `unidades`, `segmentos`, `depoimentos`, `perguntas`; eventos Insert/Update/Delete; tipo HTTP Request, método POST, URL = a do Deploy Hook. Um webhook por tabela.

Segurança: a chave pública só consegue **ler** o que está publicado (regras RLS no SQL). Editar, só pelo painel do Supabase.
Se o Supabase estiver fora do ar (ou o projeto estiver pausado), o build tenta 3 vezes e publica com o conteúdo de `src/data/site.ts`; procure "Supabase inacessível" no log do build.

### No código (muda raramente)

`src/data/site.ts`: nome, slogan, WhatsApp principal, horário de visitas, redes sociais, números do hero, links de serviços e os textos do manifesto e do "como funciona". Também é o conteúdo de reserva quando o Supabase não está configurado.

| O que | Onde |
| --- | --- |
| Unidades, segmentos, FAQ, depoimentos, fotos | Supabase (Table Editor / Storage) |
| Textos fixos, WhatsApp principal, redes, reel em destaque | `src/data/site.ts` |
| Páginas Unopar e TEC Mais (cursos, contatos) | `formacoes` em `src/data/site.ts` |
| Proposta pedagógica e quadro comparativo | `metodo` em `src/data/site.ts` |
| Cores e fontes | `src/styles/global.css` (topo do arquivo) |
| Cada seção da página | `src/components/` |

## Conteúdo pendente (antes de divulgar)

- [ ] Rodar `0002_galeria.sql` no Supabase e subir as primeiras fotos de atividades.
- [ ] Configurar o webhook do Supabase → Vercel (passos acima).
- [ ] **TEC Mais**: confirmar WhatsApp, endereço e carga horária dos cursos (`formacoes` em `src/data/site.ts`).

- [ ] **Fotos reais**: hero, os 6 segmentos e as 2 fachadas (hoje aparecem blocos azuis com legenda).
- [ ] **Depoimentos** de pais e ex-alunos, com autorização por escrito (a seção aparece quando houver pelo menos um).
- [ ] **WhatsApp da Unidade II** (tabela `unidades`).
- [ ] **Horário da Unidade II** (tabela `unidades`).
- [ ] **Faixa etária** do Berçário e da Educação Infantil (tabela `segmentos`).
- [ ] **Links**: Conexão Êxito, Unicollege, Matrícula, Webmail e Blog (`school.services`).
- [ ] **Perguntas frequentes** sobre turnos e adaptação de alunos transferidos.
- [ ] **Domínio final**: definir `SITE_URL` na Vercel.
- [ ] Revisar os números do hero (anos, avaliações no Google, seguidores).

## Rastreamento (Google e Meta)

As tags só rodam depois do consentimento do visitante (banner de cookies + Google Consent Mode v2).

1. Na Vercel, em **Settings → Environment Variables**, crie as que for usar:
   - `PUBLIC_GTM_ID` (ex.: `GTM-XXXXXXX`), recomendado: GA4, Google Ads e demais tags ficam dentro do GTM.
   - `PUBLIC_GA4_ID` (ex.: `G-XXXXXXXXXX`), só se não usar GTM.
   - `PUBLIC_META_PIXEL_ID` (ex.: `123456789012345`).
2. Faça um novo deploy.
3. No GTM, ative o **Consent Mode** nas tags (o site já envia `consent default` e `consent update`).

Eventos enviados ao `dataLayer`: `whatsapp_click`, `phone_click`, `generate_lead` (formulários) e `consent_update`. No Pixel: `Lead` e `Contact`.
As UTMs (`utm_source`, `utm_medium`, `utm_campaign`) entram no fim da mensagem do WhatsApp: *(origem: instagram / cpc / matriculas2027)*.

## Portal do Aluno · TEC Mais Academy (área de membros)

Endereço: `/tec-mais/academy`. Tem link "TEC Mais Academy" junto dos outros logins (barra do topo, menu do celular e rodapé), mas fica fora do sitemap e com `noindex`.
Cada aluno entra com **e-mail e senha próprios** e só abre os bônus liberados para ele. O resto aparece com cadeado.

| Curso | Bônus (módulos) |
| --- | --- |
| Administração de Medicamentos Injetáveis | `calculo`, `visual`, `carreira`, `coleta-de-sangue` |
| APH · Atendimento Pré-Hospitalar | `aph-peconhentos`, `aph-rcp`, `aph-domesticas`, `aph-curriculo` |

### Configurar uma vez
1. **Supabase → SQL Editor:** rode `supabase/migrations/0003_academy.sql`. Ele cria as chaves de cada módulo e as regras de acesso.
2. **Vercel → Settings → Environment Variables:** precisa existir `SUPABASE_SECRET_KEY` (chave nova, começa com `sb_secret_`, em Supabase → Project Settings → API Keys) ou `SUPABASE_SERVICE_ROLE_KEY` (chave antiga). Ela fica só no build, nunca vai para o navegador. A antiga `ACADEMY_PASSWORD` pode ser apagada.
3. Faça um **Redeploy**. No log do build deve aparecer `Portal do Aluno: 8 módulos cifrados`.

### Liberar um aluno
1. **Supabase → Authentication → Users → Add user:** e-mail e senha do aluno, com "Auto Confirm User" marcado.
2. **Table Editor → `academy_acessos` → Insert row:** `email` do aluno e `modulo` liberado (uma linha por bônus).
   `libera_em` define quando abre (padrão: agora). Exemplo do APH: bônus 1 e 3 na matrícula, bônus 2 em 7 dias, bônus 4 no fim do curso.
3. Para bloquear de novo, apague a linha. Exemplos prontos em SQL estão no fim do arquivo da migração.

O aluno troca a própria senha no portal ("Trocar senha"). Se esquecer, a secretaria define uma nova no Supabase.

### Coleta de Sangue com login individual

A migração `0006_academy_coleta_de_sangue.sql` cria a chave do bônus para o build. Ela não concede acesso a alunos.
Depois de cadastrar o usuário em **Authentication → Users**, adicione o e-mail dele em `academy_acessos` com `modulo = coleta-de-sangue`.
Compartilhe [o link do bônus](https://colegioexito.com.br/tec-mais/academy/#/modulo/coleta-de-sangue) com cada aluno.
O link leva ao login e abre o bônus após autenticação se houver acesso liberado.

### Login coletivo da turma (ex.: APH)
Um único e-mail e senha para todos os alunos do mesmo curso, com os bônus liberados de uma vez:
1. **Authentication → Users → Add user:** um e-mail só da turma (ex.: `aph@...`) e uma senha forte, com "Auto Confirm User".
2. **SQL Editor:** rode o bloco "Login coletivo" que está no fim de `supabase/migrations/0003_academy.sql`, trocando o e-mail. Ele libera os 4 bônus e marca o login como coletivo.
3. Mande e-mail e senha para a turma. O progresso e o nome ficam salvos no celular de cada aluno, sem misturar.

No login coletivo não aparece "Trocar senha", para ninguém trancar a turma para fora. Se a senha vazar (ex.: postada em grupo aberto), troque em Authentication → Users e avise só quem está matriculado.

### Onde editar
| O que | Onde |
| --- | --- |
| Cursos, bônus e aulas (nomes, ordem, valor de ancoragem) | `academy-src/app/catalogo.js` |
| Conteúdo de cada bônus | `academy-src/conteudo/<módulo>.json` |
| Visual e funcionamento | `academy-src/app/app.css` e `app.js` |
| Guia de cálculo (PDF) | `academy-src/guia-calculos.pdf` |

### Fotos
Itens com `"foto": "<busca>"` no conteúdo ganham imagem no build:
1. **Foto própria** (prioridade): coloque em `academy-src/img/<busca-em-slug>.webp`, por exemplo `tityus-serrulatus.webp`.
2. Se não houver, a foto vem do **Openverse**, o banco aberto de imagens Creative Commons (código no GitHub). Só entram licenças que permitem uso comercial (CC0, domínio público, CC BY, CC BY-SA), com crédito do autor no card. A foto é baixada e publicada no próprio site.
3. Sem resultado, fica a ilustração.

Os protocolos de saúde do APH estão marcados como **Prévia · em validação** até o instrutor assinar.

## Cadastro de estudante TEC Mais (`/tec-mais/cadastro`) e painel da equipe (`/admin/cadastros`)

Substitui o cadastro antigo, que só mandava os dados pelo WhatsApp. O aluno preenche em 3 passos (dados, endereço com CEP automático, contato), aceita o uso dos dados (LGPD) e o cadastro fica salvo no Supabase. A equipe vê, filtra, muda o status (Novo, Em contato, Matriculado, Não fechou), anota observações, chama no WhatsApp e baixa planilha em `/admin/cadastros`.

- Link com o curso já escolhido: `/tec-mais/cadastro?curso=enfermagem` (também `seguranca-do-trabalho`, `administracao`, `aph`, `injetaveis`).
- A página fica fora do Google (`noindex`) e do sitemap: é para mandar o link para quem já demonstrou interesse.
- Se o Supabase estiver fora do ar, o formulário manda a ficha completa pelo WhatsApp, como o antigo. Nenhum aluno se perde.
- O site público só consegue **inserir** cadastros (função `tec_cadastrar`, com validação e freio contra robôs). Ninguém de fora lê, altera ou apaga.

### Configurar uma vez
1. **Supabase → SQL Editor:** rode `supabase/migrations/0005_cadastros.sql`.
2. **Authentication → Users → Add user:** e-mail e senha de cada pessoa da equipe ("Auto Confirm User").
3. **Table Editor → `tec_equipe` → Insert row:** o mesmo e-mail.
4. Entre em `/admin/cadastros`.

Pedido de exclusão de dados (LGPD): abra o cadastro no painel e use **Apagar cadastro**. A planilha baixada tem dados pessoais: não compartilhe fora da equipe.

| O que | Onde |
| --- | --- |
| Formulário | `src/pages/tec-mais/cadastro.astro` e `src/scripts/cadastro.ts` |
| Painel da equipe | `src/pages/admin/cadastros.astro` e `src/scripts/cadastros-admin.ts` |
| Tabelas e regras de acesso | `supabase/migrations/0005_cadastros.sql` |

## Cofre de senhas da equipe (`/admin/cofre`)

Guarda as senhas das contas da escola (Instagram, Gmail, Meta, domínio, sistemas, bancos). Sem link no site, fora do sitemap, com `noindex`, sem nenhuma tag de rastreamento e com regras de segurança próprias no `vercel.json`.

**Duas travas:** login do Supabase (só e-mails da tabela `cofre_admins`) + **senha mestra**. Tudo é cifrado no navegador (AES-256-GCM, chave derivada da senha mestra com PBKDF2-SHA256, 600 mil rodadas). O Supabase só guarda texto embaralhado: nem o nome das contas fica legível lá. O cofre tranca sozinho após 5 min sem uso, e a senha copiada some da área de transferência em 30 s.

> **A senha mestra não tem recuperação.** Se for perdida, ninguém abre o cofre: nem a TI, nem o Supabase. Anote no papel e guarde num lugar físico seguro (cofre da direção), e baixe backups com frequência.

### Configurar uma vez
1. **Supabase → SQL Editor:** rode `supabase/migrations/0004_cofre.sql`.
2. **Authentication → Users → Add user:** e-mail e senha forte de cada pessoa autorizada ("Auto Confirm User" marcado). Recomendado: ative a verificação em 2 etapas da conta Supabase do painel.
3. **Table Editor → `cofre_admins` → Insert row:** o mesmo e-mail (uma linha por pessoa).
4. Abra `/admin/cofre`, entre e **crie a senha mestra** (só na primeira vez). Depois cadastre as contas.

### Rotina
- **Alguém saiu da equipe:** apague o e-mail de `cofre_admins` e do Authentication, depois use **Ferramentas → Trocar a senha mestra** e troque as senhas das contas que a pessoa conhecia.
- **Backup:** **Ferramentas → Baixar backup** gera um arquivo cifrado. Ele abre sem internet em `/admin/cofre` → "Abrir um backup sem internet", com a senha mestra da época do backup.
- **Histórico:** quem criou, alterou, apagou, destrancou ou baixou backup (tabela `cofre_log`, que não pode ser alterada pelo site).

| O que | Onde |
| --- | --- |
| Tela e funcionamento | `src/pages/admin/cofre.astro` e `src/scripts/cofre.ts` |
| Criptografia | `src/scripts/cofre-crypto.ts` |
| Tabelas e regras de acesso | `supabase/migrations/0004_cofre.sql` |

## Klasso (CRM comercial da TEC Mais)

App separado em [`apps/klasso/`](apps/klasso/README.md) (Next.js + PostgreSQL/Supabase), com metas, matrículas e dashboards. Não interfere no build do site. Especificação e assets em [`docs/klasso/`](docs/klasso/).

## Publicar (Vercel)

A Vercel publica sozinha a cada push na `main` (e gera uma prévia para cada branch/PR).

- Framework: **Astro** (detectado automaticamente) · Build: `npm run build` · Saída: `dist`
- Em **Settings → Environment Variables**, defina `SITE_URL` com o domínio final (ex.: `https://colegioexito.com.br`).
- Domínio próprio: **Settings → Domains**.

## O que já vem pronto

- Layout responsivo (celular, tablet, desktop) com menu mobile.
- SEO: título, descrição, Open Graph (prévia bonita no WhatsApp e no Instagram), sitemap, robots.txt e dados estruturados do Google (escola com duas unidades + FAQ).
- Acessibilidade: navegação por teclado, link "pular para o conteúdo", contraste de cores conferido, respeito à opção "reduzir movimento".
- Botões de WhatsApp com mensagem já preenchida.
- Página 404.
