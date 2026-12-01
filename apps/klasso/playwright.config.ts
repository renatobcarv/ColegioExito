import { defineConfig, devices } from '@playwright/test';

// Fluxo crítico de ponta a ponta contra o app em modo produção (next start) e o banco local recriado.
// Pré-requisito: npm run build. O globalSetup recria o banco (npm run db:local).
const PORT = 3101;
export const WEBHOOK_TOKEN = 'e2e-token-asaas-sandbox-0001';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      KLASSO_DATABASE_URL: process.env.KLASSO_DATABASE_URL ?? 'postgres://klasso_app@localhost:55432/klasso',
      KLASSO_AUTH_MODE: 'dev',
      KLASSO_ALLOW_DEV_AUTH: 'true',
      KLASSO_DEV_SECRET: 'e2e-segredo-apenas-para-teste-local-0123456789',
      KLASSO_ASAAS_WEBHOOK_TOKEN: WEBHOOK_TOKEN,
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
