import { describe, expect, it } from "vitest";
import { KPIS } from "../../scripts/semilla/kpis";
import { evaluar, kpiPorId } from "@/lib/indicadores";

const bajo = { meta: 9.6, umbralAlerta: 10.56, sentido: "mejor_bajo" as const };
const alto = { meta: 90, umbralAlerta: 85, sentido: "mejor_alto" as const };

describe("semáforo (evaluar)", () => {
  it("mejor_bajo: verde ≤ meta, ámbar ≤ umbral, rojo por encima", () => {
    expect(evaluar(bajo, 8)).toBe("verde");
    expect(evaluar(bajo, 9.6)).toBe("verde"); // límite exacto de la meta
    expect(evaluar(bajo, 10)).toBe("ambar");
    expect(evaluar(bajo, 10.56)).toBe("ambar"); // límite exacto del umbral
    expect(evaluar(bajo, 10.57)).toBe("rojo");
  });

  it("mejor_alto: verde ≥ meta, ámbar ≥ umbral, rojo por debajo", () => {
    expect(evaluar(alto, 95)).toBe("verde");
    expect(evaluar(alto, 90)).toBe("verde");
    expect(evaluar(alto, 87)).toBe("ambar");
    expect(evaluar(alto, 85)).toBe("ambar");
    expect(evaluar(alto, 84.9)).toBe("rojo");
  });

  it("sin dato → no aplica", () => {
    expect(evaluar(bajo, null)).toBe("na");
    expect(evaluar(alto, null)).toBe("na");
  });

  it("valores de los indicadores del prototipo", () => {
    const ocupacion = kpiPorId(KPIS, "ocupacion"); // meta 85, umbral 90, mejor_bajo
    expect(evaluar(ocupacion, 85)).toBe("verde");
    expect(evaluar(ocupacion, 88)).toBe("ambar");
    expect(evaluar(ocupacion, 92)).toBe("rojo");
    const desembalse = kpiPorId(KPIS, "desembalse"); // meta 100, umbral 90, mejor_alto
    expect(evaluar(desembalse, 100)).toBe("verde");
    expect(evaluar(desembalse, 92)).toBe("ambar");
    expect(evaluar(desembalse, 80)).toBe("rojo");
  });

  it("kpiPorId falla con un código inexistente", () => {
    expect(() => kpiPorId(KPIS, "no-existe")).toThrow();
  });
});
