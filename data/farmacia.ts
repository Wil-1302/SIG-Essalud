/**
 * Datos de farmacia – Red Asistencial Pasco (prototipo académico).
 *
 * TODO lo de este archivo es [SIMULADO]. Coherencia con data/kpis.ts:
 *  - La disponibilidad de medicamentos vitales se toma del KPI "medicamentos"
 *    (Red 87 %, H. II Pasco 89 %, H. I Oxapampa 86 %, CAP/postas 81 %).
 *  - Quiebres de stock ≈ petitorio vital × (1 − disponibilidad).
 *  - En la Red, el petitorio y los quiebres se cuentan a nivel Red (un ítem
 *    está en quiebre si falta en toda la Red), por eso no es la suma.
 *
 * Reglas de la tabla de medicamentos:
 *  - Stock mínimo = 2 meses de consumo.
 *  - Estado: Quiebre si stock = 0; Alerta si stock < mínimo; Normal en otro caso.
 */

import type { EstablecimientoId } from "./kpis";

export type SedeFarmacia = Exclude<EstablecimientoId, "red">;

export interface ResumenFarmacia {
  petitorioVitales: number;
  quiebresStock: number;
  bajoMinimo: number;
  comprasEmergencia: number;
}

export const RESUMEN_FARMACIA: Record<EstablecimientoId, ResumenFarmacia> = {
  // [SIMULADO] 16 / 120 → 86.7 % ≈ 87 %
  red: { petitorioVitales: 120, quiebresStock: 16, bajoMinimo: 29, comprasEmergencia: 8 },
  // [SIMULADO] 13 / 120 → 89.2 % ≈ 89 %
  "h2-pasco": { petitorioVitales: 120, quiebresStock: 13, bajoMinimo: 18, comprasEmergencia: 4 },
  // [SIMULADO] 13 / 92 → 85.9 % ≈ 86 %
  "h1-oxapampa": { petitorioVitales: 92, quiebresStock: 13, bajoMinimo: 15, comprasEmergencia: 3 },
  // [SIMULADO] 12 / 64 → 81.3 % ≈ 81 %
  "cap-postas": { petitorioVitales: 64, quiebresStock: 12, bajoMinimo: 14, comprasEmergencia: 1 },
};

/** Meses de stock que se consideran mínimo. */
export const MESES_STOCK_MINIMO = 2;

export interface Medicamento {
  id: string;
  nombre: string;
  presentacion: string;
  /** Consumo mensual promedio (unidades) por sede. */
  consumo: Record<SedeFarmacia, number>;
  /** Stock actual (unidades) por sede. */
  stock: Record<SedeFarmacia, number>;
}

// [SIMULADO] 10 medicamentos esenciales del petitorio
export const MEDICAMENTOS: Medicamento[] = [
  {
    id: "paracetamol",
    nombre: "Paracetamol 500 mg",
    presentacion: "Tableta",
    consumo: { "h2-pasco": 18000, "h1-oxapampa": 7000, "cap-postas": 9000 },
    stock: { "h2-pasco": 41000, "h1-oxapampa": 12000, "cap-postas": 0 },
  },
  {
    id: "amoxicilina",
    nombre: "Amoxicilina 500 mg",
    presentacion: "Cápsula",
    consumo: { "h2-pasco": 9000, "h1-oxapampa": 3500, "cap-postas": 6000 },
    stock: { "h2-pasco": 22000, "h1-oxapampa": 9000, "cap-postas": 13000 },
  },
  {
    id: "metformina",
    nombre: "Metformina 850 mg",
    presentacion: "Tableta",
    consumo: { "h2-pasco": 12000, "h1-oxapampa": 4000, "cap-postas": 5000 },
    stock: { "h2-pasco": 15000, "h1-oxapampa": 9500, "cap-postas": 11000 },
  },
  {
    id: "enalapril",
    nombre: "Enalapril 10 mg",
    presentacion: "Tableta",
    consumo: { "h2-pasco": 8000, "h1-oxapampa": 2500, "cap-postas": 3000 },
    stock: { "h2-pasco": 19000, "h1-oxapampa": 0, "cap-postas": 7000 },
  },
  {
    id: "omeprazol",
    nombre: "Omeprazol 20 mg",
    presentacion: "Cápsula",
    consumo: { "h2-pasco": 10000, "h1-oxapampa": 3000, "cap-postas": 2500 },
    stock: { "h2-pasco": 26000, "h1-oxapampa": 7000, "cap-postas": 3000 },
  },
  {
    id: "ceftriaxona",
    nombre: "Ceftriaxona 1 g",
    presentacion: "Ampolla",
    consumo: { "h2-pasco": 1500, "h1-oxapampa": 500, "cap-postas": 80 },
    stock: { "h2-pasco": 4200, "h1-oxapampa": 800, "cap-postas": 200 },
  },
  {
    id: "insulina-nph",
    nombre: "Insulina NPH 100 UI/mL",
    presentacion: "Frasco 10 mL",
    consumo: { "h2-pasco": 600, "h1-oxapampa": 150, "cap-postas": 120 },
    stock: { "h2-pasco": 1500, "h1-oxapampa": 400, "cap-postas": 0 },
  },
  {
    id: "oxitocina",
    nombre: "Oxitocina 10 UI",
    presentacion: "Ampolla",
    consumo: { "h2-pasco": 400, "h1-oxapampa": 150, "cap-postas": 60 },
    stock: { "h2-pasco": 0, "h1-oxapampa": 380, "cap-postas": 150 },
  },
  {
    id: "cloruro-sodio",
    nombre: "Cloruro de sodio 0.9 %",
    presentacion: "Frasco 1 L",
    consumo: { "h2-pasco": 5000, "h1-oxapampa": 1800, "cap-postas": 400 },
    stock: { "h2-pasco": 9200, "h1-oxapampa": 4000, "cap-postas": 1000 },
  },
  {
    id: "salbutamol",
    nombre: "Salbutamol 100 mcg",
    presentacion: "Inhalador",
    consumo: { "h2-pasco": 300, "h1-oxapampa": 120, "cap-postas": 200 },
    stock: { "h2-pasco": 700, "h1-oxapampa": 260, "cap-postas": 310 },
  },
];
