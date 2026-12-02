import { test, expect, type Page, type Browser } from '@playwright/test';
import { WEBHOOK_TOKEN } from '../playwright.config';

const aluno = `Aluno E2E ${Date.now().toString().slice(-6)}`;
const telefone = `6199${Date.now().toString().slice(-7)}`;

async function entrar(browser: Browser, quem: RegExp): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/login');
  await page.getByRole('button', { name: quem }).click();
  await page.waitForURL('**/inicio');
  return page;
}

const metaHero = (page: Page) => page.locator('.hero .hero__num strong').first();

test.describe.serial('login → meta → matrícula → confirmação → dashboard', () => {
  test('sem login vai para a tela de entrada', async ({ page }) => {
    await page.goto('/inicio');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Gestão comercial' })).toBeVisible();
  });

  test('gestão altera meta individual só com justificativa e o histórico registra', async ({ browser }) => {
    const p = await entrar(browser, /Henrique/);
    await p.goto('/metas');
    await p.getByLabel('Meta de Matriculador B (demo)').fill('32');
    await p.getByLabel('Meta de Matriculador B (demo)').locator('xpath=ancestor::form').getByRole('button', { name: 'Salvar' }).click();
    await expect(p.locator('.alert--erro')).toContainText('justificativa');
    const linha = p.getByLabel('Meta de Matriculador B (demo)').locator('xpath=ancestor::form');
    await p.getByLabel('Meta de Matriculador B (demo)').fill('32');
    await linha.getByPlaceholder('Justificativa').fill('Campanha de fim de ano');
    await linha.getByRole('button', { name: 'Salvar' }).click();
    await expect(p.locator('.alert--ok')).toContainText('Meta salva');
    await expect(p.locator('section', { hasText: 'Histórico de alterações' })).toContainText('Campanha de fim de ano');
  });

  test('matriculador registra matrícula; pendente não conta na meta', async ({ browser }) => {
    const p = await entrar(browser, /Matriculador A/);
    await expect(metaHero(p)).toHaveText('0');
    await p.goto('/matriculas?novo=1');
    await p.getByLabel('Nome do aluno').fill(aluno);
    await p.getByLabel('Celular com DDD').fill(telefone);
    const curso = p.getByLabel('Curso e oferta');
    await curso.selectOption((await curso.locator('option', { hasText: 'Técnico em Enfermagem' }).getAttribute('value'))!);
    await p.getByRole('button', { name: 'Registrar matrícula' }).click();
    await expect(p.locator('.alert--ok')).toContainText('Matrícula registrada');
    await expect(p.locator('tr', { hasText: aluno })).toContainText('Pagamento pendente');
    await p.goto('/inicio');
    await expect(metaHero(p)).toHaveText('0');
  });

  test('matriculador não confirma e não acessa a gestão', async ({ browser }) => {
    const p = await entrar(browser, /Matriculador A/);
    await p.goto('/matriculas');
    await expect(p.locator('tr', { hasText: aluno }).getByRole('button', { name: 'Confirmar' })).toHaveCount(0);
    await p.goto('/gestao');
    await expect(p).toHaveURL(/\/inicio/);
  });

  test('matriculador B não vê a matrícula de A', async ({ browser }) => {
    const p = await entrar(browser, /Matriculador B/);
    await p.goto('/matriculas');
    await expect(p.getByText(aluno)).toHaveCount(0);
  });

  test('financeiro confirma e os dashboards individual e gerencial refletem', async ({ browser }) => {
    const f = await entrar(browser, /Financeiro/);
    await f.goto('/matriculas');
    const linha = f.locator('tr', { hasText: aluno });
    // reenvio do mesmo formulário (duplo clique / volta do navegador) usando o mesmo id
    const form = linha.getByRole('button', { name: 'Confirmar' });
    await form.click();
    await expect(f.locator('.alert--ok')).toContainText('Matrícula confirmada');
    await expect(f.locator('tr', { hasText: aluno })).toContainText('Confirmada');


    const a = await entrar(browser, /Matriculador A/);
    await expect(metaHero(a)).toHaveText('1');
    await expect(a.locator('section', { hasText: 'Minha comissão no mês' })).toContainText('R$ 100,00');

    const g = await entrar(browser, /Henrique/);
    await g.goto('/gestao');
    await expect(metaHero(g)).toHaveText('1');
    await expect(g.locator('tr', { hasText: 'Matriculador A (demo)' })).toContainText('1 / 40');
    await expect(g.locator('section', { hasText: 'Receita das confirmadas' })).toContainText('R$ 299,00');
    await expect(g.locator('section', { hasText: 'Receita das confirmadas' })).toContainText('R$ 8.435,00');
    // filtro remoto recorta; o consolidado continua 1
    await g.goto('/gestao?expediente=remoto');
    await expect(metaHero(g)).toHaveText('0');
    await g.goto('/gestao?expediente=presencial');
    await expect(metaHero(g)).toHaveText('1');
  });

  test('estorno tira da meta e lança ajuste negativo de comissão', async ({ browser }) => {
    const g = await entrar(browser, /Henrique/);
    await g.goto('/matriculas');
    const linha = g.locator('tr', { hasText: aluno });
    await linha.getByText('Estornar').click();
    await linha.getByPlaceholder('Motivo').fill('Desistência registrada em teste');
    await linha.getByRole('button', { name: 'OK' }).click();
    await expect(g.locator('.alert--ok')).toContainText('estornada');
    await expect(g.locator('tr', { hasText: aluno })).toContainText('Estornada');
    const a = await entrar(browser, /Matriculador A/);
    await expect(metaHero(a)).toHaveText('0');
    await expect(a.locator('section', { hasText: 'Minha comissão no mês' })).toContainText('R$ 0,00');
  });

  test('webhook do Asaas: token errado recusa; evento repetido não duplica', async ({ request, browser }) => {
    expect((await request.post('/api/webhooks/asaas', { data: {}, headers: { 'asaas-access-token': 'errado' } })).status()).toBe(401);
    // nova matrícula pendente de C para receber o pagamento
    const c = await entrar(browser, /Matriculador C/);
    await c.goto('/matriculas?novo=1');
    const nome = `${aluno} Webhook`;
    await c.getByLabel('Nome do aluno').fill(nome);
    await c.getByLabel('Celular com DDD').fill(`6198${Date.now().toString().slice(-7)}`);
    await c.locator('form[aria-label="Cadastro rápido de matrícula"]').getByLabel('Expediente').selectOption('remoto');
    await c.getByRole('button', { name: 'Registrar matrícula' }).click();
    const id = (await c.locator('tr', { hasText: nome }).getAttribute('id'))!.replace('m-', '');
    const evento = { id: `evt_e2e_${Date.now()}`, event: 'PAYMENT_RECEIVED', payment: { id: `pay_e2e_${Date.now()}`, value: 299, externalReference: id, paymentDate: '2026-12-01' } };
    const h = { 'asaas-access-token': WEBHOOK_TOKEN };
    const r1 = await (await request.post('/api/webhooks/asaas', { data: evento, headers: h })).json();
    const r2 = await (await request.post('/api/webhooks/asaas', { data: evento, headers: h })).json();
    expect(r1.resultado).toBe('processado');
    expect(r2.resultado).toBe('duplicado');
    await c.reload();
    await expect(c.locator('tr', { hasText: nome })).toContainText('Em validação');
    await expect(c.locator('tr', { hasText: nome })).toContainText('Remoto');
  });

  test('gestão define meta por produto e vê gráfico, ranking e painel de TV', async ({ browser }) => {
    const g = await entrar(browser, /Henrique/);
    await g.goto('/metas');
    await g.getByLabel('Meta de técnicos · Unidade (institucional)').fill('60');
    await g.getByLabel('Meta de técnicos · Unidade (institucional)').locator('xpath=ancestor::form').getByRole('button').click();
    await expect(g.locator('.alert--ok')).toContainText('Meta salva');
    await g.goto('/gestao');
    await expect(g.getByRole('region', { name: 'Meta de Cursos técnicos' })).toContainText('/ 60');
    await expect(g.locator('.chart svg')).toHaveCount(1);
    await expect(g.getByRole('list', { name: 'Ranking por percentual da meta' }).locator('li')).toHaveCount(3);
    await g.goto('/tv');
    await expect(g.getByText('Ranking por % da meta')).toBeVisible();
    await expect(g.getByLabel('Meta mensal')).toContainText('/ 100');
    await expect(g.locator('.tv__mini')).toContainText('Técnicos');
    // a TV não mostra nome de aluno nem valores
    await expect(g.locator('.tv')).not.toContainText(aluno);
    await expect(g.locator('.tv')).not.toContainText('R$');
  });

  test('matriculador não abre o painel de TV', async ({ browser }) => {
    const a = await entrar(browser, /Matriculador A/);
    await a.goto('/tv');
    await expect(a).toHaveURL(/\/inicio/);
  });
});

