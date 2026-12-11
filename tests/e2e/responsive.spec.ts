import { expect, test } from "@playwright/test";

/** El login no debe tener desbordamiento horizontal en 360, 768 y 1440 px. */
for (const ancho of [360, 768, 1440]) {
  test(`login sin desbordamiento horizontal a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(desborde).toBeLessThanOrEqual(0);
  });
}

test("con movimiento reducido no hay animaciones infinitas activas", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  const infinitas = await page.evaluate(() =>
    document.getAnimations().filter((a) => {
      const t = a.effect?.getTiming();
      return t?.iterations === Infinity && a.playState === "running";
    }).length,
  );
  expect(infinitas).toBe(0);
});
