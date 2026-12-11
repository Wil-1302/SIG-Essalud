/**
 * Fórmulas de los indicadores calculados y agregaciones de los datos de
 * origen. Son las MISMAS fórmulas de la función SQL calcular_indicadores()
 * (supabase/schema.sql): aquí se usan para las tablas por servicio, los
 * consolidados de la Red y las pruebas con casos conocidos.
 */

const div = (a: number, b: number) => (b > 0 ? a / b : null);

/** Diferimiento de consulta externa (días) = Σ días de espera / Σ citas otorgadas. */
export const diferimiento = (sumaDiasEspera: number, citasOtorgadas: number) =>
  div(sumaDiasEspera, citasOtorgadas);

/** Inasistencia a citas (%) = Σ inasistencias / Σ citas programadas × 100. */
export const inasistencia = (inasistencias: number, citasProgramadas: number) =>
  pct(div(inasistencias, citasProgramadas));

/** Ocupación de camas (%) = Σ camas ocupadas / Σ camas totales × 100. */
export const ocupacion = (camasOcupadas: number, camasTotales: number) =>
  pct(div(camasOcupadas, camasTotales));

/** Estancia promedio (días) = Σ días de estancia / Σ egresos. */
export const estancia = (diasEstancia: number, egresos: number) => div(diasEstancia, egresos);

/** Disponibilidad de medicamentos vitales (%) = ítems esenciales con stock > 0 / ítems esenciales × 100. */
export const disponibilidad = (conStock: number, items: number) => pct(div(conStock, items));

/** Brecha de personal (%) = (Σ requerido − Σ actual) / Σ requerido × 100. */
export const brecha = (requerido: number, actual: number) => pct(div(requerido - actual, requerido));

function pct(v: number | null) {
  return v === null ? null : v * 100;
}

/** Redondeo igual al de la base de datos (round(valor, decimales)). */
export function redondear(v: number | null, decimales: number): number | null {
  if (v === null) return null;
  const f = 10 ** decimales;
  return Math.round((v + Number.EPSILON) * f) / f;
}

// ---------------------------------------------------------------------------
// Camas
// ---------------------------------------------------------------------------

export interface RegistroCama {
  establecimiento_id: string;
  servicio: string;
  fecha: string;
  camas_totales: number;
  camas_ocupadas: number;
  ingresos: number;
  egresos: number;
  dias_estancia: number;
}

export interface ResumenServicio {
  establecimientoId: string;
  servicio: string;
  /** Camas del último registro del mes (capacidad actual). */
  camas: number;
  /** Camas libres en el último registro. */
  disponibles: number;
  /** Promedio diario de camas ocupadas. */
  ocupadasProm: number;
  ingresos: number;
  egresos: number;
  diasEstancia: number;
  /** Σ ocupadas y Σ totales del mes (pacientes-día y camas-día). */
  sumaOcupadas: number;
  sumaTotales: number;
  ultimaFecha: string;
  /** % de ocupación del mes; null si no hay camas. */
  pct: number | null;
  /** Estancia promedio; null si no hubo egresos. */
  estancia: number | null;
}

function cerrarResumen(r: Omit<ResumenServicio, "pct" | "estancia">): ResumenServicio {
  return { ...r, pct: ocupacion(r.sumaOcupadas, r.sumaTotales), estancia: estancia(r.diasEstancia, r.egresos) };
}

/** Resumen del mes por establecimiento y servicio, ordenado por establecimiento y servicio. */
export function resumirCamas(registros: RegistroCama[]): ResumenServicio[] {
  const grupos = new Map<string, RegistroCama[]>();
  for (const r of registros) {
    const k = `${r.establecimiento_id}\u0000${r.servicio}`;
    grupos.set(k, [...(grupos.get(k) ?? []), r]);
  }
  return [...grupos.values()]
    .map((rs) => {
      const ultimo = rs.reduce((a, b) => (b.fecha > a.fecha ? b : a));
      const suma = (f: (r: RegistroCama) => number) => rs.reduce((a, r) => a + f(r), 0);
      return cerrarResumen({
        establecimientoId: ultimo.establecimiento_id,
        servicio: ultimo.servicio,
        camas: ultimo.camas_totales,
        disponibles: ultimo.camas_totales - ultimo.camas_ocupadas,
        ocupadasProm: suma((r) => r.camas_ocupadas) / rs.length,
        ingresos: suma((r) => r.ingresos),
        egresos: suma((r) => r.egresos),
        diasEstancia: suma((r) => r.dias_estancia),
        sumaOcupadas: suma((r) => r.camas_ocupadas),
        sumaTotales: suma((r) => r.camas_totales),
        ultimaFecha: ultimo.fecha,
      });
    })
    .sort((a, b) =>
      a.establecimientoId === b.establecimientoId
        ? a.servicio.localeCompare(b.servicio, "es")
        : a.establecimientoId.localeCompare(b.establecimientoId),
    );
}

/** Suma varios resúmenes (p. ej. todos los servicios, o un servicio en toda la Red). */
export function sumarResumenes(rs: ResumenServicio[], establecimientoId: string, servicio: string): ResumenServicio {
  const suma = (f: (r: ResumenServicio) => number) => rs.reduce((a, r) => a + f(r), 0);
  return cerrarResumen({
    establecimientoId,
    servicio,
    camas: suma((r) => r.camas),
    disponibles: suma((r) => r.disponibles),
    ocupadasProm: suma((r) => r.ocupadasProm),
    ingresos: suma((r) => r.ingresos),
    egresos: suma((r) => r.egresos),
    diasEstancia: suma((r) => r.diasEstancia),
    sumaOcupadas: suma((r) => r.sumaOcupadas),
    sumaTotales: suma((r) => r.sumaTotales),
    ultimaFecha: rs.reduce((a, r) => (r.ultimaFecha > a ? r.ultimaFecha : a), ""),
  });
}

/** Consolidado de la Red: un resumen por servicio sumando todos los establecimientos. */
export function consolidarServicios(rs: ResumenServicio[]): ResumenServicio[] {
  const servicios = [...new Set(rs.map((r) => r.servicio))].sort((a, b) => a.localeCompare(b, "es"));
  return servicios.map((s) => sumarResumenes(rs.filter((r) => r.servicio === s), "red", s));
}

// ---------------------------------------------------------------------------
// Farmacia
// ---------------------------------------------------------------------------

export type EstadoStock = "Normal" | "Alerta" | "Quiebre";

export const SEVERIDAD_STOCK: Record<EstadoStock, number> = { Normal: 0, Alerta: 1, Quiebre: 2 };

/** Quiebre si no hay stock; Alerta si está por debajo del mínimo; Normal en otro caso. */
export function estadoStock(stock: number, minimo: number): EstadoStock {
  return stock === 0 ? "Quiebre" : stock < minimo ? "Alerta" : "Normal";
}

export interface Medicamento {
  id: number;
  codigo: string;
  nombre: string;
  presentacion: string;
  esencial: boolean;
}

export interface RegistroStock {
  establecimiento_id: string;
  medicamento_id: number;
  fecha: string;
  stock_actual: number;
  stock_minimo: number;
  consumo_mensual: number;
}

export interface FilaStock {
  establecimientoId: string;
  medicamento: Medicamento;
  stock: number;
  minimo: number;
  consumo: number;
  /** Meses de cobertura = stock / consumo mensual (null sin consumo). */
  cobertura: number | null;
  estado: EstadoStock;
  fecha: string;
}

/** Último registro de cada medicamento en cada establecimiento. */
export function filasStock(registros: RegistroStock[], medicamentos: Medicamento[]): FilaStock[] {
  const porId = new Map(medicamentos.map((m) => [m.id, m]));
  const ultimos = new Map<string, RegistroStock>();
  for (const r of registros) {
    const k = `${r.establecimiento_id}\u0000${r.medicamento_id}`;
    const previo = ultimos.get(k);
    if (!previo || r.fecha > previo.fecha) ultimos.set(k, r);
  }
  return [...ultimos.values()]
    .filter((r) => porId.has(r.medicamento_id))
    .map((r) => ({
      establecimientoId: r.establecimiento_id,
      medicamento: porId.get(r.medicamento_id)!,
      stock: r.stock_actual,
      minimo: r.stock_minimo,
      consumo: r.consumo_mensual,
      cobertura: div(r.stock_actual, r.consumo_mensual),
      estado: estadoStock(r.stock_actual, r.stock_minimo),
      fecha: r.fecha,
    }));
}

/** Consolidado de la Red: un registro por medicamento sumando los establecimientos. */
export function consolidarStock(filas: FilaStock[]): FilaStock[] {
  const porMed = new Map<number, FilaStock[]>();
  for (const f of filas) porMed.set(f.medicamento.id, [...(porMed.get(f.medicamento.id) ?? []), f]);
  return [...porMed.values()].map((fs) => {
    const stock = fs.reduce((a, f) => a + f.stock, 0);
    const minimo = fs.reduce((a, f) => a + f.minimo, 0);
    const consumo = fs.reduce((a, f) => a + f.consumo, 0);
    return {
      establecimientoId: "red",
      medicamento: fs[0].medicamento,
      stock,
      minimo,
      consumo,
      cobertura: div(stock, consumo),
      estado: estadoStock(stock, minimo),
      fecha: fs.reduce((a, f) => (f.fecha > a ? f.fecha : a), ""),
    };
  });
}

/**
 * Disponibilidad de medicamentos vitales de un conjunto de filas por
 * establecimiento (para la Red: todos los pares establecimiento × ítem).
 */
export function disponibilidadDe(filas: FilaStock[]): number | null {
  const esenciales = filas.filter((f) => f.medicamento.esencial);
  return disponibilidad(esenciales.filter((f) => f.stock > 0).length, esenciales.length);
}

// ---------------------------------------------------------------------------
// Personal
// ---------------------------------------------------------------------------

export interface RegistroPersonal {
  establecimiento_id: string;
  servicio: string;
  periodo: string;
  requerido: number;
  actual: number;
}

export interface FilaPersonal {
  establecimientoId: string;
  servicio: string;
  requerido: number;
  actual: number;
  /** Personas que faltan (negativo = excedente). */
  faltante: number;
  /** Brecha en %; null si requerido = 0. */
  brecha: number | null;
}

export function filaPersonal(establecimientoId: string, servicio: string, requerido: number, actual: number): FilaPersonal {
  return { establecimientoId, servicio, requerido, actual, faltante: requerido - actual, brecha: brecha(requerido, actual) };
}

export function filasPersonal(registros: RegistroPersonal[]): FilaPersonal[] {
  return registros.map((r) => filaPersonal(r.establecimiento_id, r.servicio, r.requerido, r.actual));
}

/** Consolidado de la Red por servicio. */
export function consolidarPersonal(filas: FilaPersonal[]): FilaPersonal[] {
  const servicios = [...new Set(filas.map((f) => f.servicio))].sort((a, b) => a.localeCompare(b, "es"));
  return servicios.map((s) => {
    const fs = filas.filter((f) => f.servicio === s);
    return filaPersonal(
      "red",
      s,
      fs.reduce((a, f) => a + f.requerido, 0),
      fs.reduce((a, f) => a + f.actual, 0),
    );
  });
}
