import { defineConfig, devices } from "@playwright/test";

/**
 * E2E sin Supabase real: la app se compila con una URL y una clave ficticias
 * (nada responde en ese puerto). Sin cookie de sesión el proxy no hace
 * llamadas de red, y el login vacío se valida en el servidor antes de
 * contactar a Supabase.
 */
const PUERTO = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PUERTO}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chrome",
      // Usa el Google Chrome del sistema (no descarga navegadores).
      // En una máquina sin Chrome: `npx playwright install chromium` y quitar `channel`.
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
    {
      name: "movil",
      use: { ...devices["Pixel 7"], channel: "chrome" },
      testMatch: /responsive\.spec\.ts/,
    },
  ],
  webServer: {
    command: `next build && next start -p ${PUERTO} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PUERTO}/login`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "clave-ficticia-para-pruebas-e2e",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
