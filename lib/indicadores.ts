import type { EstablecimientoId, Kpi } from "@/data/kpis";

export type Estado = "verde" | "ambar" | "rojo" | "na";

export const COLORES = {
  azulOscuro: "#045a8f",
  azul: "#0093d0",
  azulClaro: "#e7f5fc",
  gris: "#5f7079",
  verde: "#2a7a58",
  ambar: "#c98a12",
  rojo: "#c1443a",
};

export const COLOR_ESTADO: Record<Estado, string> = {
  verde: COLORES.verde,
  ambar: COLORES.ambar,
  rojo: COLORES.rojo,
  na: "#9aa7ae",
};

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  verde: "Cumple",
  ambar: "Cerca de la meta",
  rojo: "Lejos de la meta",
  na: "No aplica",
};

/** Semáforo: verde = cumple, ámbar = dentro de la tolerancia, rojo = lejos. */
export function evaluar(kpi: Kpi, valor: number | null): Estado {
  if (valor === null) return "na";
  const margen = kpi.meta * kpi.tolerancia;
  switch (kpi.sentido) {
    case "menor":
      if (valor <= kpi.meta) return "verde";
      return valor <= kpi.meta + margen ? "ambar" : "rojo";
    case "mayor":
      if (valor >= kpi.meta) return "verde";
      return valor >= kpi.meta - margen ? "ambar" : "rojo";
    case "rango": {
      const max = kpi.metaMax ?? kpi.meta;
      if (valor >= kpi.meta && valor <= max) return "verde";
      return valor >= kpi.meta - margen && valor <= max + margen ? "ambar" : "rojo";
    }
  }
}

export function valorEn(kpi: Kpi, est: EstablecimientoId): number | null {
  return est === "red" ? kpi.valorActual : kpi.porEstablecimiento[est];
}

/**
 * Serie mensual de un establecimiento. Como prototipo, se deriva de la serie
 * de la Red escalada por la razón (valor del establecimiento / valor de la Red).
 */
export function serieEn(kpi: Kpi, est: EstablecimientoId): number[] | null {
  const v = valorEn(kpi, est);
  if (v === null) return null;
  const factor = v / kpi.valorActual;
  const f = 10 ** kpi.decimales;
  return kpi.serieMensual.map((x) => Math.round(x * factor * f) / f);
}

/** Formato numérico es-PE con decimales fijos; null → "N/A". */
export function formatearNumero(valor: number | null, decimales = 0): string {
  if (valor === null) return "N/A";
  return valor.toLocaleString("es-PE", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

export function formatear(kpi: Kpi, valor: number | null): string {
  return formatearNumero(valor, kpi.decimales);
}

export function kpiPorId(kpis: Kpi[], id: string): Kpi {
  const k = kpis.find((x) => x.id === id);
  if (!k) throw new Error(`KPI no encontrado: ${id}`);
  return k;
}
