import { KPIS } from "@/data/kpis";
import { HOSPITALIZACION, type HospitalId, type Servicio } from "@/data/hospitalizacion";
import { evaluar, kpiPorId, type Estado } from "./indicadores";

export const KPI_OCUPACION = kpiPorId(KPIS, "ocupacion");

export interface FilaServicio extends Servicio {
  /** % de ocupación; null si el servicio no tiene camas. */
  pct: number | null;
  estado: Estado;
}

function conIndicadores(s: Servicio): FilaServicio {
  const pct = s.camasTotales > 0 ? (s.camasOcupadas / s.camasTotales) * 100 : null;
  return { ...s, pct, estado: evaluar(KPI_OCUPACION, pct) };
}

/** Servicios de un hospital con % de ocupación y semáforo. */
export function serviciosDe(hospital: HospitalId): FilaServicio[] {
  return HOSPITALIZACION[hospital].servicios.map(conIndicadores);
}

/**
 * Servicios consolidados de la Red: suma de camas de ambos hospitales y
 * estancia promedio ponderada por camas ocupadas (cálculo derivado, no dato nuevo).
 */
export function serviciosRed(): FilaServicio[] {
  const hospitales = Object.values(HOSPITALIZACION);
  return hospitales[0].servicios.map((base) => {
    const del = hospitales
      .map((h) => h.servicios.find((s) => s.nombre === base.nombre))
      .filter((s): s is Servicio => !!s && s.camasTotales > 0);
    const camasTotales = del.reduce((a, s) => a + s.camasTotales, 0);
    const camasOcupadas = del.reduce((a, s) => a + s.camasOcupadas, 0);
    const estanciaPromedio =
      camasOcupadas > 0
        ? del.reduce((a, s) => a + (s.estanciaPromedio ?? 0) * s.camasOcupadas, 0) / camasOcupadas
        : null;
    return conIndicadores({ nombre: base.nombre, camasTotales, camasOcupadas, estanciaPromedio });
  });
}
