import { describe, expect, it } from "vitest";
import { KPIS } from "../../scripts/semilla/kpis";
import {
  etiquetaMes,
  formatear,
  formatearMeta,
  formatearNumero,
  kpiPorId,
  metaTexto,
  nombreMes,
} from "@/lib/indicadores";

describe("formatos es-PE", () => {
  it("separador de miles con coma y decimal con punto", () => {
    expect(formatearNumero(53000)).toBe("53,000");
    expect(formatearNumero(1234567.891, 2)).toBe("1,234,567.89");
    expect(formatearNumero(85.94, 1)).toBe("85.9");
    expect(formatearNumero(5, 2)).toBe("5.00");
    expect(formatearNumero(0)).toBe("0");
  });

  it("null se muestra como N/A", () => {
    expect(formatearNumero(null)).toBe("N/A");
    expect(formatear({ decimales: 1 }, null)).toBe("N/A");
  });

  it("formatear usa los decimales del indicador", () => {
    expect(formatear({ decimales: 1 }, 9.64)).toBe("9.6");
    expect(formatear({ decimales: 0 }, 87.4)).toBe("87");
  });

  it("metas con más decimales que el indicador no se redondean de más", () => {
    expect(formatearMeta({ decimales: 0 }, 12.5)).toBe("12.5");
    expect(formatearMeta({ decimales: 1 }, 10.56)).toBe("10.56");
    expect(formatearMeta({ decimales: 1 }, 5)).toBe("5.0");
  });

  it("texto de la meta con el sentido del indicador", () => {
    expect(metaTexto(kpiPorId(KPIS, "dif-consulta"))).toMatch(/^≤ 9\.60? días$/);
    expect(metaTexto(kpiPorId(KPIS, "medicamentos"))).toMatch(/^≥ 90/);
  });

  it("etiquetas de meses en español", () => {
    expect(etiquetaMes("2026-11-01")).toBe("Nov 26");
    expect(etiquetaMes("2025-12-01")).toBe("Dic 25");
    expect(nombreMes("2026-11-01")).toBe("noviembre 2026");
  });
});
