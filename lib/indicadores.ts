import type { EstablecimientoId, Kpi } from "@/data/kpis";
import type { Indicador } from "./tipos";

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

type ReglaSemaforo = Pick<Indicador, "meta" | "umbralAlerta" | "sentido">;

/**
 * Semáforo según la meta y el umbral de alerta del indicador:
 * - mejor_bajo: verde si valor ≤ meta; ámbar si valor ≤ umbral; rojo si lo supera.
 * - mejor_alto: verde si valor ≥ meta; ámbar si valor ≥ umbral; rojo si es menor.
 */
export function evaluar(ind: ReglaSemaforo, valor: number | null): Estado {
  if (valor === null) return "na";
  if (ind.sentido === "mejor_bajo") {
    if (valor <= ind.meta) return "verde";
    return valor <= ind.umbralAlerta ? "ambar" : "rojo";
  }
  if (valor >= ind.meta) return "verde";
  return valor >= ind.umbralAlerta ? "ambar" : "rojo";
}

/** Formato numérico es-PE con decimales fijos; null → "N/A". */
export function formatearNumero(valor: number | null, decimales = 0): string {
  if (valor === null) return "N/A";
  return valor.toLocaleString("es-PE", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

/** Decimales para mostrar metas/umbrales: los del indicador, o más si el valor los necesita. */
function decimalesDe(ind: Pick<Indicador, "decimales">, v: number): number {
  const propios = (String(v).split(".")[1] ?? "").length;
  return Math.max(ind.decimales, Math.min(propios, 2));
}

export function formatear(ind: Pick<Indicador, "decimales">, valor: number | null): string {
  return formatearNumero(valor, ind.decimales);
}

export function formatearMeta(ind: Pick<Indicador, "decimales">, v: number): string {
  return formatearNumero(v, decimalesDe(ind, v));
}

/** Texto de la meta, p. ej. "≤ 9.6 días" o "≥ 90 %". */
export function metaTexto(ind: Indicador): string {
  const signo = ind.sentido === "mejor_bajo" ? "≤" : "≥";
  return `${signo} ${formatearMeta(ind, ind.meta)} ${ind.unidad}`;
}

/** Texto del umbral de alerta, p. ej. "alerta > 10.56 días". */
export function umbralTexto(ind: Indicador): string {
  const signo = ind.sentido === "mejor_bajo" ? ">" : "<";
  return `rojo si ${signo} ${formatearMeta(ind, ind.umbralAlerta)} ${ind.unidad}`;
}

export function kpiPorId<T extends { codigo: string }>(lista: T[], codigo: string): T {
  const k = lista.find((x) => x.codigo === codigo);
  if (!k) throw new Error(`Indicador no encontrado: ${codigo}`);
  return k;
}

// ---- Datos locales (Hospitalización y Farmacia, hasta conectarse a la BD) ----

export function valorEn(kpi: Kpi, est: EstablecimientoId): number | null {
  return est === "red" ? kpi.valorActual : kpi.porEstablecimiento[est];
}

/**
 * Serie mensual de un establecimiento. Se deriva de la serie de la Red
 * escalada por la razón (valor del establecimiento / valor de la Red).
 * También se usa para generar los datos semilla de la base de datos.
 */
export function serieEn(kpi: Kpi, est: EstablecimientoId): number[] | null {
  const v = valorEn(kpi, est);
  if (v === null) return null;
  const factor = v / kpi.valorActual;
  const f = 10 ** kpi.decimales;
  return kpi.serieMensual.map((x) => Math.round(x * factor * f) / f);
}

// ---- Periodos ----

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];
const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre",
];

/** "2026-11-01" → "Nov 26" */
export function etiquetaMes(periodo: string): string {
  const [a, m] = periodo.split("-").map(Number);
  return `${MESES_CORTOS[m - 1]} ${String(a).slice(2)}`;
}

/** "2026-11-01" → "noviembre 2026" */
export function nombreMes(periodo: string): string {
  const [a, m] = periodo.split("-").map(Number);
  return `${MESES_LARGOS[m - 1]} ${a}`;
}
