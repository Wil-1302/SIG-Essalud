import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const BD = process.env.E2E_DATABASE_URL;
const CLAVE = process.env.E2E_CLAVE ?? "Prueba2026!";
test.skip(!process.env.E2E_SUPABASE_URL || !BD, "Requiere una base Supabase local (ver playwright.bd.config.ts).");
test.describe.configure({ mode: "serial" });

/** Consulta de un valor en la base local (como superusuario de la base de pruebas). */
const sql = (q: string) => execFileSync("psql", [BD!, "-tAqc", q], { encoding: "utf8" }).trim();
const n = (q: string) => Number(sql(q));

const PERIODO = "2026-11-01";
const CODIGOS = "'dif-consulta','inasistencia','ocupacion','estancia'";
let respaldo = "";

async function entrar(page: Page, correo: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(correo);
  await page.getByLabel("Contraseña").fill(CLAVE);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
}

const csv = (filas: string[]) =>
  Buffer.from(
    ["establecimiento,especialidad,periodo,citas_otorgadas,suma_dias_espera,citas_programadas,inasistencias", ...filas].join("\n"),
  );
const CITAS_OK = csv(["h2-pasco,E2E Medicina,2026-11,400,4000,420,42", "h1-oxapampa,E2E Pediatría,2026-11,100,500,110,11"]);
const CITAS_ERR = csv([
  "h2-pasco,E2E Cirugía,2026-11,200,1800,210,21",
  "h2-pasco,E2E Futuro,2099-01,10,10,10,1",
  "h1-oxapampa,E2E Incoherente,2026-11,10,10,10,11",
]);

async function subir(page: Page, nombre: string, contenido: Buffer) {
  await page.locator('input[type="file"]').setInputFiles({ name: nombre, mimeType: "text/csv", buffer: contenido });
  await expect(page.getByText(/^Vista previa:|^Archivo rechazado/)).toBeVisible();
}

const citas = () => n("select count(*) from citas_agregadas where especialidad like 'E2E %'");

test.beforeAll(() => {
  // Respaldo de las mediciones que la prueba recalcula, para restaurarlas al final.
  respaldo = sql(`select coalesce(json_agg(m), '[]') from mediciones m join indicadores i on i.id = m.indicador_id
                  where i.codigo in (${CODIGOS}) and m.periodo = '${PERIODO}'`);
});

test.afterAll(() => {
  if (!respaldo) return;
  sql(`set session_replication_role = replica;
       delete from citas_agregadas where especialidad like 'E2E %';
       delete from camas_registro where servicio like 'E2E%';
       delete from cargas where archivo in ('citas.csv', 'citas-errores.csv', 'camas-h2.csv')
          or (fuente = 'MANUAL' and fecha > now() - interval '1 hour' and destino = 'camas');
       update mediciones m set valor = r.valor, origen = r.origen
         from json_populate_recordset(null::mediciones, '${respaldo.replace(/'/g, "''")}') r where m.id = r.id;`);
});

test("estratégico: /datos no aparece en el menú y la ruta muestra acceso denegado", async ({ page }) => {
  await entrar(page, "tactico@sig.test");
  await expect(page.getByRole("link", { name: "Tablero" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Datos", exact: true })).toHaveCount(0);
  await page.goto("/datos");
  await expect(page.getByText("Acceso denegado")).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test("responsable: carga válida, repetida (sin duplicados) y con errores; el Tablero cambia", async ({ page }) => {
  const antes = citas();
  expect(antes).toBe(0);
  await entrar(page, "datos@sig.test");
  await page.goto("/");
  await expect(page.getByText("Valor del trabajo académico")).toBeVisible();

  await page.goto("/datos");
  await expect(page.getByRole("button", { name: "Citas (SES/ESSI)" })).toBeVisible();

  // 1) CSV válido: vista previa sin guardar nada, luego confirmar.
  await subir(page, "citas.csv", CITAS_OK);
  await expect(page.getByText("2 válidas", { exact: true })).toBeVisible();
  expect(citas()).toBe(0); // nada se guarda antes de confirmar
  await page.getByRole("button", { name: "Confirmar carga" }).click();
  await expect(page.getByText(/Se guardaron 2 filas/)).toBeVisible();
  expect(citas()).toBe(2);

  // 2) El mismo CSV otra vez: se actualiza, no se duplica (CP-07).
  await subir(page, "citas.csv", CITAS_OK);
  await page.getByRole("button", { name: "Confirmar carga" }).click();
  await expect(page.getByText(/Se guardaron 2 filas/)).toBeVisible();
  expect(citas()).toBe(2);

  // 3) CSV con errores: se rechazan y reportan las filas inválidas (CP-08).
  await subir(page, "citas-errores.csv", CITAS_ERR);
  await expect(page.getByText("1 válida", { exact: true })).toBeVisible();
  await expect(page.getByText("2 con errores", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "El periodo es futuro." })).toBeVisible();
  await expect(page.getByRole("cell", { name: /inasistencias no pueden superar/ })).toBeVisible();
  const descarga = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar errores (CSV)" }).click();
  const contenido = readFileSync(await (await descarga).path(), "utf8");
  expect(contenido).toMatch(/fila,columna,valor,motivo/);
  expect(contenido).toMatch(/^3,periodo,2099-01,/m);
  await page.getByRole("button", { name: "Confirmar carga" }).click();
  await expect(page.getByText(/Se guardó 1 fila y se rechazaron 2/)).toBeVisible();
  expect(citas()).toBe(3);

  // Historial y auditoría.
  await expect(page.getByRole("cell", { name: "citas-errores.csv", exact: true }).first()).toBeVisible();
  expect(sql("select estado from cargas where archivo = 'citas-errores.csv' order by id desc limit 1")).toBe("parcial");
  expect(n("select count(*) from auditoria where accion = 'carga_datos' and detalle->>'archivo' like 'citas%'")).toBeGreaterThanOrEqual(3);

  // 5) El Tablero muestra el valor calculado: (4000 + 500 + 1800) / (400 + 100 + 200) = 9.00 días.
  expect(
    sql(`select valor || '|' || origen from mediciones m join indicadores i on i.id = m.indicador_id
         where i.codigo = 'dif-consulta' and m.establecimiento_id = 'red' and m.periodo = '${PERIODO}'`),
  ).toBe("9.00|calculado");
  await page.goto("/");
  await expect(page.getByText("Calculado de los datos cargados")).toBeVisible();
});

test("operativo: solo camas y farmacia de su establecimiento; otro establecimiento se rechaza", async ({ page }) => {
  await entrar(page, "operativo@sig.test");
  await expect(page.getByRole("link", { name: "Datos", exact: true }).first()).toBeVisible();
  await page.goto("/datos");
  await expect(page.getByRole("button", { name: "Camas (Gestor de Camas)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Farmacia (SAP)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Citas (SES/ESSI)" })).toHaveCount(0);
  // El formulario manual solo ofrece su establecimiento.
  await expect(page.getByLabel("Establecimiento", { exact: true }).locator("option")).toHaveText(["Hospital I Oxapampa"]);

  // 4) CSV de otro establecimiento: denegado, nada se guarda.
  const camasH2 = () => n("select count(*) from camas_registro where establecimiento_id = 'h2-pasco'");
  const previas = camasH2();
  await subir(
    page,
    "camas-h2.csv",
    Buffer.from(
      "establecimiento,servicio,fecha,camas_totales,camas_ocupadas,ingresos,egresos,dias_estancia\n" +
        "h2-pasco,E2E Medicina,2026-11-30,30,27,4,4,31\n",
    ),
  );
  await expect(page.getByRole("cell", { name: /propio establecimiento/ })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar carga" }).click();
  await expect(page.getByText(/No se guardó ninguna fila/)).toBeVisible();
  expect(camasH2()).toBe(previas);
  expect(sql("select estado from cargas where archivo = 'camas-h2.csv' order by id desc limit 1")).toBe("rechazada");

  // Su propio establecimiento sí, por formulario manual.
  await page.getByLabel("Servicio").fill("E2E Observación");
  await page.getByLabel("Fecha").fill("2026-11-30");
  await page.getByLabel("Camas totales").fill("4");
  await page.getByLabel("Camas ocupadas").fill("5");
  await page.getByLabel("Camas ocupadas").blur();
  await expect(page.getByText("Las camas ocupadas no pueden superar las camas totales.")).toBeVisible();
  await page.getByLabel("Camas ocupadas").fill("3");
  for (const c of ["Ingresos", "Egresos", "Días de estancia"]) await page.getByLabel(c).fill("1");
  await page.getByRole("button", { name: "Guardar registro" }).click();
  await expect(page.getByText(/Registro guardado/)).toBeVisible();
  expect(n("select count(*) from camas_registro where servicio = 'E2E Observación' and establecimiento_id = 'h1-oxapampa'")).toBe(1);
  expect(n("select count(*) from auditoria where accion = 'registro_manual'")).toBeGreaterThanOrEqual(1);
});
