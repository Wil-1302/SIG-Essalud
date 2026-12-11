import { ESTABLECIMIENTOS, type EstablecimientoId } from "@/data/kpis";
import { MESES_STOCK_MINIMO, type Medicamento, type SedeFarmacia } from "@/data/farmacia";
import type { Estado } from "./indicadores";

export type EstadoStock = "Normal" | "Alerta" | "Quiebre";

export const SEVERIDAD_STOCK: Record<EstadoStock, number> = { Normal: 0, Alerta: 1, Quiebre: 2 };

export const SEMAFORO_STOCK: Record<EstadoStock, Estado> = {
  Normal: "verde",
  Alerta: "ambar",
  Quiebre: "rojo",
};

export interface FilaStock {
  id: string;
  nombre: string;
  presentacion: string;
  stock: number;
  minimo: number;
  consumo: number;
  /** Meses de cobertura = stock / consumo mensual. */
  cobertura: number;
  estado: EstadoStock;
}

export const SEDES_FARMACIA = ESTABLECIMIENTOS.filter((e) => e.id !== "red").map(
  (e) => e.id as SedeFarmacia,
);

/** Fila de stock de un medicamento; en la Red se suman las tres sedes. */
export function filaStock(m: Medicamento, est: EstablecimientoId): FilaStock {
  const suma = (r: Record<SedeFarmacia, number>) =>
    est === "red" ? SEDES_FARMACIA.reduce((a, s) => a + r[s], 0) : r[est];
  const stock = suma(m.stock);
  const consumo = suma(m.consumo);
  const minimo = consumo * MESES_STOCK_MINIMO;
  const estado: EstadoStock = stock === 0 ? "Quiebre" : stock < minimo ? "Alerta" : "Normal";
  return {
    id: m.id,
    nombre: m.nombre,
    presentacion: m.presentacion,
    stock,
    minimo,
    consumo,
    cobertura: consumo > 0 ? stock / consumo : 0,
    estado,
  };
}
