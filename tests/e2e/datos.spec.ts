import { expect, test } from "@playwright/test";
import { DESTINOS, plantillaCsv, rutaPlantilla } from "../../lib/carga/plantillas";

test("sin sesión, /datos redirige a /login", async ({ page }) => {
  await page.goto("/datos");
  await expect(page).toHaveURL(/\/login$/);
});

test("las plantillas CSV se descargan sin sesión y coinciden con la definición", async ({ request }) => {
  for (const d of DESTINOS) {
    const r = await request.get(rutaPlantilla(d), { maxRedirects: 0 });
    expect(r.status(), d).toBe(200);
    expect(r.headers()["content-type"], d).toMatch(/text\/csv/);
    // El cuerpo incluye el BOM UTF-8 para que Excel muestre bien las tildes.
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(await r.body())).toBe(plantillaCsv(d));
  }
});

test("las subrutas de /datos también exigen sesión", async ({ page }) => {
  await page.goto("/datos/otra-ruta");
  await expect(page).toHaveURL(/\/login$/);
});
