import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas de integración contra una base Supabase LOCAL (nunca la de
 * producción): roles en /datos y la secuencia de carga con conteos en la
 * base. Se omiten si faltan las variables:
 *   E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY  → API local (Auth + PostgREST)
 *   E2E_DATABASE_URL                          → conexión psql a la misma base
 * Usuarios de prueba (contraseña en E2E_CLAVE): datos@, admin@, tactico@ y
 * operativo@sig.test (ver README, «Pruebas con base local»).
 */
const PUERTO = 3101;

export default defineConfig({
  testDir: "tests/e2e-bd",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PUERTO}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    channel: "chrome",
  },
  webServer: process.env.E2E_SUPABASE_URL
    ? {
        command: `next build && next start -p ${PUERTO} -H 127.0.0.1`,
        url: `http://127.0.0.1:${PUERTO}/login`,
        timeout: 240_000,
        reuseExistingServer: false,
        env: {
          NEXT_DIST_DIR: ".next-e2e-bd",
          NEXT_PUBLIC_SUPABASE_URL: process.env.E2E_SUPABASE_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.E2E_SUPABASE_ANON_KEY ?? "",
          NEXT_TELEMETRY_DISABLED: "1",
        },
      }
    : undefined,
});
