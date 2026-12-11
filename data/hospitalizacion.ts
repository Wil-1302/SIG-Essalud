/**
 * Datos de hospitalización – Red Asistencial Pasco (prototipo académico).
 *
 * TODO lo de este archivo es [SIMULADO]. Está calibrado para ser coherente
 * con data/kpis.ts:
 *  - Ocupación (camas ocupadas promedio / camas totales) ≈ KPI "ocupacion"
 *    del establecimiento (H. II Pasco 86 %, H. I Oxapampa 69 %).
 *  - Estancia promedio ponderada por camas ocupadas ≈ KPI "estancia"
 *    (H. II Pasco 5.8 días, H. I Oxapampa 4.6 días).
 *  - Egresos del mes ≈ pacientes-día del mes / estancia promedio.
 * Las CAP/postas no tienen camas de hospitalización.
 */

import type { EstablecimientoId } from "./kpis";

export type HospitalId = Extract<EstablecimientoId, "h2-pasco" | "h1-oxapampa">;

export interface Servicio {
  nombre: string;
  /** 0 = el establecimiento no cuenta con el servicio. */
  camasTotales: number;
  /** Promedio diario de camas ocupadas en el mes. */
  camasOcupadas: number;
  /** Días; null si no hay servicio. */
  estanciaPromedio: number | null;
}

export interface DatosHospital {
  camasDisponiblesHoy: number;
  ingresosMes: number;
  egresosMes: number;
  servicios: Servicio[];
}

export const HOSPITALIZACION: Record<HospitalId, DatosHospital> = {
  "h2-pasco": {
    camasDisponiblesHoy: 11, // [SIMULADO]
    ingresosMes: 412, // [SIMULADO]
    egresosMes: 405, // [SIMULADO] ≈ 79 camas × 30 días / 5.8 días
    servicios: [
      // [SIMULADO] total 92 camas, 79 ocupadas → 86 %; estancia ponderada 5.8
      { nombre: "Medicina", camasTotales: 30, camasOcupadas: 27, estanciaPromedio: 7.0 },
      { nombre: "Cirugía", camasTotales: 24, camasOcupadas: 21, estanciaPromedio: 5.9 },
      { nombre: "Pediatría", camasTotales: 14, camasOcupadas: 10, estanciaPromedio: 4.2 },
      { nombre: "Gineco-obstetricia", camasTotales: 18, camasOcupadas: 15, estanciaPromedio: 3.1 },
      { nombre: "UCI", camasTotales: 6, camasOcupadas: 6, estanciaPromedio: 9.5 },
    ],
  },
  "h1-oxapampa": {
    camasDisponiblesHoy: 14, // [SIMULADO]
    ingresosMes: 186, // [SIMULADO]
    egresosMes: 189, // [SIMULADO] ≈ 29 camas × 30 días / 4.6 días
    servicios: [
      // [SIMULADO] total 42 camas, 29 ocupadas → 69 %; estancia ponderada 4.6
      { nombre: "Medicina", camasTotales: 14, camasOcupadas: 11, estanciaPromedio: 5.9 },
      { nombre: "Cirugía", camasTotales: 10, camasOcupadas: 7, estanciaPromedio: 4.8 },
      { nombre: "Pediatría", camasTotales: 8, camasOcupadas: 4, estanciaPromedio: 3.6 },
      { nombre: "Gineco-obstetricia", camasTotales: 10, camasOcupadas: 7, estanciaPromedio: 2.9 },
      // [SIMULADO] un hospital de nivel I no cuenta con UCI
      { nombre: "UCI", camasTotales: 0, camasOcupadas: 0, estanciaPromedio: null },
    ],
  },
};

export function esHospital(id: EstablecimientoId): id is HospitalId {
  return id in HOSPITALIZACION;
}
