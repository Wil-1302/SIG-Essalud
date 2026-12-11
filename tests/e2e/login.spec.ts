import AxeBuilder from "@axe-core/playwright";
import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

/** Mensaje de error del formulario (Next añade además un anunciador de rutas con role=alert). */
const alerta = (page: Page) => page.locator("#error-login");

/** Registra errores de consola y de página durante la prueba. */
function vigilarConsola(page: Page) {
  const errores: string[] = [];
  page.on("console", (m: ConsoleMessage) => {
    if (m.type() === "error") errores.push(m.text());
  });
  page.on("pageerror", (e) => errores.push(e.message));
  return errores;
}

test("sin sesión, / redirige a /login", async ({ page }) => {
  const respuesta = await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  expect(respuesta?.ok()).toBeTruthy();
});

test("las páginas protegidas también redirigen a /login", async ({ page }) => {
  for (const ruta of ["/hospitalizacion", "/farmacia", "/reportes", "/administracion"]) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("el login muestra el logo, el título y los campos", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveTitle(/Iniciar sesión/);
  const logo = page.getByRole("img", { name: /EsSalud/ });
  await expect(logo).toBeVisible();
  // La imagen realmente cargó (no está rota).
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  await expect(page.getByLabel("Correo electrónico")).toBeVisible();
  await expect(page.getByLabel("Contraseña")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeEnabled();
  await expect(page.getByRole("note")).toContainText("datos demostrativos");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("con credenciales vacías muestra un error claro", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(alerta(page)).toHaveText("Ingrese su correo electrónico.");
  await expect(page.getByLabel("Correo electrónico")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Correo electrónico").fill("no-es-correo");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(alerta(page)).toHaveText("El correo electrónico no tiene un formato válido.");

  await page.getByLabel("Correo electrónico").fill("usuario@ejemplo.com");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(alerta(page)).toHaveText("Ingrese su contraseña.");
  // El correo escrito se conserva tras el error.
  await expect(page.getByLabel("Correo electrónico")).toHaveValue("usuario@ejemplo.com");
});

test("motivos de redirección muestran su mensaje", async ({ page }) => {
  await page.goto("/login?motivo=desactivada");
  await expect(alerta(page)).toHaveText("Cuenta desactivada. Contacte al administrador.");
});

test("se puede usar solo con teclado", async ({ page }) => {
  await page.goto("/login");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  await page.getByLabel("Correo electrónico").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Contraseña")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(alerta(page)).toBeVisible();
});

test("sin errores en la consola", async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(alerta(page)).toBeVisible();
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(errores).toEqual([]);
});

test("accesibilidad (axe): sin violaciones graves ni críticas en /login", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  // Espera a que terminen las animaciones de entrada (afectan el contraste medido).
  await page.waitForTimeout(1200);
  const analizar = () =>
    new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();

  const graves = (r: Awaited<ReturnType<typeof analizar>>) =>
    r.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);

  expect(graves(await analizar())).toEqual([]);

  // También con el mensaje de error visible.
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(alerta(page)).toBeVisible();
  await page.waitForTimeout(400);
  expect(graves(await analizar())).toEqual([]);
});
