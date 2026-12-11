import { describe, expect, it } from "vitest";
import { aIndicador, serieDe, valorActualDe, type DatosIndicadores } from "@/lib/datos";

const datos: DatosIndicadores = {
  indicadores: [],
  establecimientos: [],
  periodos: ["2026-10-01", "2026-11-01"],
  series: { ocupacion: { "h2-pasco": [80, 91], "cap-postas": [70, null] } },
  origenActual: {},
} as unknown as DatosIndicadores;

describe("datos de la base (conversión robusta)", () => {
  it("convierte numeric de Postgres (texto) a número", () => {
    const ind = aIndicador({
      id: 1, codigo: "x", nombre: "X", formula: "f", unidad: "%", decimales: 1,
      meta: "85" as unknown as number, umbral_alerta: "90.5" as unknown as number,
      sentido: "mejor_bajo", frecuencia: "Mensual", nivel: "tactico",
    } as Parameters<typeof aIndicador>[0]);
    expect(ind.meta).toBe(85);
    expect(ind.umbralAlerta).toBe(90.5);
  });

  it("serie y valor actual; sin datos → null (no rompe)", () => {
    expect(serieDe(datos, "ocupacion", "h2-pasco")).toEqual([80, 91]);
    expect(valorActualDe(datos, "ocupacion", "h2-pasco")).toBe(91);
    expect(valorActualDe(datos, "ocupacion", "cap-postas")).toBeNull();
    expect(serieDe(datos, "no-existe", "h2-pasco")).toBeNull();
    expect(valorActualDe(datos, "ocupacion", "otro")).toBeNull();
  });
});
