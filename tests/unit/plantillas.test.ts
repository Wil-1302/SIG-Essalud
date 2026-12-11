import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARGAS, DESTINOS, destinosPermitidos, plantillaCsv, puedeCargar, rutaPlantilla } from "@/lib/carga/plantillas";

describe("plantillas CSV", () => {
  it.each(DESTINOS)("public%s está al día (npm run plantillas)", (d) => {
    const archivo = readFileSync(new URL(`../../public${rutaPlantilla(d)}`, import.meta.url), "utf8");
    expect(archivo).toBe(plantillaCsv(d));
  });
  it.each(DESTINOS)("%s: la clave natural son columnas de la plantilla", (d) => {
    const ids = CARGAS[d].columnas.map((c) => c.id);
    for (const c of CARGAS[d].clave) expect(ids).toContain(c);
    for (const fila of CARGAS[d].ejemplo) expect(fila).toHaveLength(ids.length);
  });
});

describe("permisos de carga", () => {
  it("responsable y administrador: todo; operativo: camas y stock; el resto: nada", () => {
    expect(destinosPermitidos("responsable_datos")).toEqual(DESTINOS);
    expect(destinosPermitidos("administrador")).toEqual(DESTINOS);
    expect(destinosPermitidos("operativo")).toEqual(["camas", "stock"]);
    expect(destinosPermitidos("estrategico")).toEqual([]);
    expect(puedeCargar("tactico", "camas")).toBe(false);
  });
});
