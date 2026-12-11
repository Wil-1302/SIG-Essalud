/** Tipos compartidos entre la base de datos (Supabase) y la interfaz. */

export type Nivel = "estrategico" | "tactico" | "operativo";

export const NIVELES: { id: Nivel; nombre: string }[] = [
  { id: "estrategico", nombre: "Estratégico" },
  { id: "tactico", nombre: "Táctico" },
  { id: "operativo", nombre: "Operativo" },
];

/**
 * Sentido del indicador:
 * - mejor_bajo: cumple si valor ≤ meta; ámbar si ≤ umbral_alerta; rojo si lo supera.
 * - mejor_alto: cumple si valor ≥ meta; ámbar si ≥ umbral_alerta; rojo si es menor.
 */
export type Sentido = "mejor_bajo" | "mejor_alto";

export type EstablecimientoId = "red" | "h2-pasco" | "h1-oxapampa" | "cap-postas";

export type Rol = "estrategico" | "tactico" | "operativo" | "responsable_datos" | "administrador";

export const ROLES: { id: Rol; nombre: string }[] = [
  { id: "estrategico", nombre: "Estratégico" },
  { id: "tactico", nombre: "Táctico" },
  { id: "operativo", nombre: "Operativo" },
  { id: "responsable_datos", nombre: "Responsable de datos" },
  { id: "administrador", nombre: "Administrador" },
];

export const nombreRol = (r: Rol | string) => ROLES.find((x) => x.id === r)?.nombre ?? r;

export interface Establecimiento {
  id: string;
  nombre: string;
  /** Nombre corto para gráficos y tablas. */
  corto: string;
}

/** Definición de un indicador (fila de la tabla `indicadores`). */
export interface Indicador {
  /** Código único, p. ej. "dif-consulta". */
  codigo: string;
  nombre: string;
  formula: string;
  unidad: string;
  decimales: number;
  meta: number;
  umbralAlerta: number;
  sentido: Sentido;
  frecuencia: string;
  nivel: Nivel;
  /** Cómo calcula el sistema el indicador a partir de los datos cargados. */
  calculo?: string | null;
}
