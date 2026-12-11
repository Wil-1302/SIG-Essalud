/**
 * Datos del SIG EsSalud – Red Asistencial Pasco (prototipo académico).
 *
 * ORIGEN DE LOS DATOS
 * - [TRABAJO]   Valor tomado del trabajo universitario (UNDAC – curso SIG).
 * - [SIMULADO]  Valor demostrativo generado para el prototipo.
 *
 * Las series mensuales y los valores por establecimiento son SIEMPRE
 * demostrativos (simulados), incluso para los indicadores 1, 2 y 3.
 * No se usan datos reales de pacientes.
 */

export type Nivel = "estrategico" | "tactico" | "operativo";

/** Cómo se evalúa el cumplimiento de la meta. */
export type Sentido =
  | "menor" // cumple si valor <= meta
  | "mayor" // cumple si valor >= meta
  | "rango"; // cumple si meta <= valor <= metaMax

export type EstablecimientoId = "red" | "h2-pasco" | "h1-oxapampa" | "cap-postas";

export interface Establecimiento {
  id: EstablecimientoId;
  nombre: string;
  corto: string;
}

export interface Kpi {
  id: string;
  nombre: string;
  formula: string;
  unidad: string;
  decimales: number;
  valorActual: number;
  meta: number;
  metaMax?: number;
  /** Texto de la meta tal como se muestra al usuario. */
  metaTexto: string;
  sentido: Sentido;
  /** Margen (fracción de la meta) dentro del cual el semáforo es ámbar. */
  tolerancia: number;
  frecuencia: string;
  nivel: Nivel;
  origen: "trabajo" | "simulado";
  /** 12 meses, del más antiguo al más reciente (el último = valorActual). */
  serieMensual: number[];
  /** Valor por establecimiento; null = no aplica a ese establecimiento. */
  porEstablecimiento: Record<Exclude<EstablecimientoId, "red">, number | null>;
}

export const MESES = [
  "Dic 25",
  "Ene 26",
  "Feb 26",
  "Mar 26",
  "Abr 26",
  "May 26",
  "Jun 26",
  "Jul 26",
  "Ago 26",
  "Set 26",
  "Oct 26",
  "Nov 26",
];

export const ESTABLECIMIENTOS: Establecimiento[] = [
  { id: "red", nombre: "Red Asistencial Pasco (consolidado)", corto: "Red Pasco" },
  { id: "h2-pasco", nombre: "Hospital II Pasco", corto: "H. II Pasco" },
  { id: "h1-oxapampa", nombre: "Hospital I Oxapampa", corto: "H. I Oxapampa" },
  { id: "cap-postas", nombre: "CAP / Postas médicas", corto: "CAP / Postas" },
];

export const NIVELES: { id: Nivel; nombre: string }[] = [
  { id: "estrategico", nombre: "Estratégico" },
  { id: "tactico", nombre: "Táctico" },
  { id: "operativo", nombre: "Operativo" },
];

export const KPIS: Kpi[] = [
  {
    id: "dif-consulta",
    nombre: "Diferimiento de consulta externa",
    formula:
      "Σ (fecha de cita otorgada − fecha de solicitud) / N.º de citas otorgadas",
    unidad: "días",
    decimales: 2,
    valorActual: 11.97, // [TRABAJO]
    meta: 9.6, // [TRABAJO]
    metaTexto: "≤ 9.6 días",
    sentido: "menor",
    tolerancia: 0.1,
    frecuencia: "Mensual",
    nivel: "estrategico",
    origen: "trabajo",
    // [SIMULADO] tendencia descendente lenta hacia el valor actual
    serieMensual: [14.8, 14.5, 14.9, 14.1, 13.6, 13.8, 13.2, 12.9, 12.6, 12.4, 12.1, 11.97],
    // [SIMULADO]
    porEstablecimiento: { "h2-pasco": 13.4, "h1-oxapampa": 11.2, "cap-postas": 7.8 },
  },
  {
    id: "dif-procedimientos",
    nombre: "Diferimiento de procedimientos",
    formula:
      "Σ (fecha de programación − fecha de solicitud del procedimiento) / N.º de procedimientos",
    unidad: "días",
    decimales: 2,
    valorActual: 5.02, // [TRABAJO]
    meta: 5.02, // [TRABAJO] meta: mantener el nivel actual
    metaTexto: "Mantener (≤ 5.02 días)",
    sentido: "menor",
    tolerancia: 0.1,
    frecuencia: "Mensual",
    nivel: "tactico",
    origen: "trabajo",
    // [SIMULADO] estable alrededor de 5 días
    serieMensual: [5.4, 5.3, 5.5, 5.2, 5.1, 5.2, 5.0, 4.9, 5.1, 5.0, 5.05, 5.02],
    // [SIMULADO]
    porEstablecimiento: { "h2-pasco": 5.6, "h1-oxapampa": 4.7, "cap-postas": 3.9 },
  },
  {
    id: "desembalse",
    nombre: "Avance del desembalse quirúrgico",
    formula: "(Cirugías embalsadas resueltas / Total de cirugías embalsadas) × 100",
    unidad: "%",
    decimales: 1,
    valorActual: 68.1, // [TRABAJO]
    meta: 100, // [TRABAJO]
    metaTexto: "100 %",
    sentido: "mayor",
    tolerancia: 0.1,
    frecuencia: "Mensual",
    nivel: "estrategico",
    origen: "trabajo",
    // [SIMULADO] avance acumulado creciente
    serieMensual: [12.4, 18.9, 24.6, 31.2, 36.8, 42.5, 47.3, 52.0, 56.9, 61.4, 64.8, 68.1],
    // [SIMULADO] CAP/postas no realizan cirugía
    porEstablecimiento: { "h2-pasco": 64.2, "h1-oxapampa": 79.5, "cap-postas": null },
  },
  {
    id: "medicamentos",
    nombre: "Disponibilidad de medicamentos vitales",
    formula:
      "(N.º de medicamentos vitales con stock disponible / N.º de medicamentos vitales del petitorio) × 100",
    unidad: "%",
    decimales: 0,
    valorActual: 87, // [SIMULADO]
    meta: 90, // [SIMULADO]
    metaTexto: "≥ 90 %",
    sentido: "mayor",
    tolerancia: 0.05,
    frecuencia: "Mensual",
    nivel: "tactico",
    origen: "simulado",
    // [SIMULADO]
    serieMensual: [83, 84, 82, 85, 86, 84, 85, 87, 88, 86, 86, 87],
    // [SIMULADO]
    porEstablecimiento: { "h2-pasco": 89, "h1-oxapampa": 86, "cap-postas": 81 },
  },
  {
    id: "ocupacion",
    nombre: "Ocupación de camas",
    formula: "(Pacientes-día / Camas-día disponibles) × 100",
    unidad: "%",
    decimales: 0,
    valorActual: 78, // [SIMULADO]
    meta: 75, // [SIMULADO]
    metaMax: 85, // [SIMULADO]
    metaTexto: "75 – 85 %",
    sentido: "rango",
    tolerancia: 0.06,
    frecuencia: "Mensual",
    nivel: "operativo",
    origen: "simulado",
    // [SIMULADO]
    serieMensual: [74, 76, 79, 81, 83, 82, 80, 77, 76, 78, 79, 78],
    // [SIMULADO] CAP/postas no tienen camas de hospitalización
    porEstablecimiento: { "h2-pasco": 86, "h1-oxapampa": 69, "cap-postas": null },
  },
  {
    id: "estancia",
    nombre: "Estancia promedio",
    formula: "Total de días de estancia de egresos / N.º de egresos hospitalarios",
    unidad: "días",
    decimales: 1,
    valorActual: 5.4, // [SIMULADO]
    meta: 5, // [SIMULADO] meta referencial (el trabajo no fija meta)
    metaTexto: "≤ 5.0 días (referencial)",
    sentido: "menor",
    tolerancia: 0.1,
    frecuencia: "Mensual",
    nivel: "operativo",
    origen: "simulado",
    // [SIMULADO]
    serieMensual: [6.1, 5.9, 6.0, 5.8, 5.7, 5.9, 5.6, 5.5, 5.6, 5.4, 5.5, 5.4],
    // [SIMULADO] CAP/postas no tienen hospitalización
    porEstablecimiento: { "h2-pasco": 5.8, "h1-oxapampa": 4.6, "cap-postas": null },
  },
  {
    id: "inasistencia",
    nombre: "Inasistencia a citas",
    formula: "(Citas no atendidas por inasistencia / Citas otorgadas) × 100",
    unidad: "%",
    decimales: 0,
    valorActual: 14, // [SIMULADO]
    meta: 10, // [SIMULADO]
    metaTexto: "≤ 10 %",
    sentido: "menor",
    tolerancia: 0.2,
    frecuencia: "Mensual",
    nivel: "operativo",
    origen: "simulado",
    // [SIMULADO]
    serieMensual: [17, 16, 18, 16, 15, 16, 15, 14, 15, 14, 13, 14],
    // [SIMULADO]
    porEstablecimiento: { "h2-pasco": 13, "h1-oxapampa": 15, "cap-postas": 17 },
  },
  {
    id: "brecha-personal",
    nombre: "Brecha de personal asistencial",
    formula:
      "((Personal asistencial requerido − Personal disponible) / Personal requerido) × 100",
    unidad: "%",
    decimales: 0,
    valorActual: 12, // [SIMULADO]
    meta: 10, // [SIMULADO] meta referencial: reducción de la brecha
    metaTexto: "Reducción (ref. ≤ 10 %)",
    sentido: "menor",
    tolerancia: 0.25,
    frecuencia: "Trimestral",
    nivel: "estrategico",
    origen: "simulado",
    // [SIMULADO] dato trimestral repetido en los meses del trimestre
    serieMensual: [15, 15, 15, 14, 14, 14, 13, 13, 13, 12, 12, 12],
    // [SIMULADO]
    porEstablecimiento: { "h2-pasco": 10, "h1-oxapampa": 14, "cap-postas": 18 },
  },
];
