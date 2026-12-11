/**
 * MODO DEMOSTRACIÓN (sin Supabase): base de datos en memoria construida con
 * la misma semilla que supabase/schema.sql (scripts/semilla/). Todo es
 * demostrativo; los cambios viven solo mientras el servidor está encendido.
 */
import { ESTABLECIMIENTOS, KPIS, MESES, serieEn } from "@/scripts/semilla/kpis";
import {
  FECHA_STOCK,
  MEDICAMENTOS,
  MESES_STOCK_MINIMO,
  PERIODO_PERSONAL,
  PERSONAL,
  censoCamas,
} from "@/scripts/semilla/operativos";
import type { Rol } from "@/lib/tipos";

export type Fila = Record<string, unknown>;
export type Tablas = Record<string, Fila[]>;

/** Contraseña común de las cuentas de demostración. */
export const CLAVE_DEMO = "demo2026";

export const USUARIOS_DEMO: { id: string; nombre: string; correo: string; rol: Rol; establecimiento_id: string }[] = [
  { id: "demo-admin", nombre: "Administrador del sistema", correo: "admin@sig.demo", rol: "administrador", establecimiento_id: "red" },
  { id: "demo-estrategico", nombre: "Gerencia de la Red", correo: "gerencia@sig.demo", rol: "estrategico", establecimiento_id: "red" },
  { id: "demo-tactico", nombre: "Jefatura de servicios", correo: "jefatura@sig.demo", rol: "tactico", establecimiento_id: "h2-pasco" },
  { id: "demo-datos", nombre: "Responsable de datos", correo: "datos@sig.demo", rol: "responsable_datos", establecimiento_id: "red" },
  { id: "demo-operativo", nombre: "Personal operativo H. II Pasco", correo: "operativo@sig.demo", rol: "operativo", establecimiento_id: "h2-pasco" },
];

const CALCULO: Record<string, string> = {
  "dif-consulta": "Calculado de citas_agregadas (ESSI/SES): Σ suma_dias_espera / Σ citas_otorgadas del mes.",
  inasistencia: "Calculado de citas_agregadas (ESSI/SES): Σ inasistencias / Σ citas_programadas × 100 del mes.",
  ocupacion: "Calculado de camas_registro (Gestor de Camas): Σ camas_ocupadas / Σ camas_totales × 100 de los registros del mes.",
  estancia: "Calculado de camas_registro (Gestor de Camas): Σ dias_estancia / Σ egresos del mes.",
  medicamentos: "Calculado de stock_medicamentos (SAP): % de ítems esenciales con stock_actual > 0, con el último registro del mes de cada ítem.",
  "brecha-personal": "Calculado de personal_dotacion: (Σ requerido − Σ actual) / Σ requerido × 100 del mes.",
  "dif-procedimientos": "Sin fuente de datos en el sistema: el valor se registra directamente en mediciones.",
  desembalse: "Sin fuente de datos en el sistema: el valor se registra directamente en mediciones.",
};

const TIPO: Record<string, string> = { red: "red", "h2-pasco": "hospital", "h1-oxapampa": "hospital", "cap-postas": "primer_nivel" };

export const mesDe = (fecha: string) => `${fecha.slice(0, 7)}-01`;

export function crearTablas(): Tablas {
  const periodos = MESES.map((_, i) => new Date(Date.UTC(2025, 11 + i, 1)).toISOString().slice(0, 10));
  const ahora = Date.now();
  const hace = (min: number) => new Date(ahora - min * 60_000).toISOString();

  const establecimientos = ESTABLECIMIENTOS.map((e, i) => ({
    id: e.id, nombre: e.nombre, abreviatura: e.corto, tipo: TIPO[e.id], orden: i + 1, activo: true,
  }));

  const indicadores = KPIS.map((k, i) => ({
    id: i + 1, codigo: k.codigo, nombre: k.nombre, formula: k.formula, unidad: k.unidad, decimales: k.decimales,
    meta: k.meta, umbral_alerta: k.umbralAlerta, sentido: k.sentido, frecuencia: k.frecuencia, nivel: k.nivel,
    calculo: CALCULO[k.codigo] ?? null,
  }));

  const mediciones: Fila[] = [];
  KPIS.forEach((k, ki) => {
    for (const e of ESTABLECIMIENTOS) {
      const serie = serieEn(k, e.id);
      if (!serie) continue;
      serie.forEach((valor, i) => {
        const origen = k.origen === "trabajo" && e.id === "red" && i === serie.length - 1 ? "trabajo" : "simulado";
        mediciones.push({ id: mediciones.length + 1, indicador_id: ki + 1, establecimiento_id: e.id, periodo: periodos[i], valor, origen });
      });
    }
  });

  const medicamentos = MEDICAMENTOS.map((m, i) => ({
    id: i + 1, codigo: m.codigo, nombre: m.nombre, presentacion: m.presentacion, esencial: m.esencial,
  }));

  const camas_registro = censoCamas().map((c, i) => ({
    id: i + 1, establecimiento_id: c.establecimiento, servicio: c.servicio, fecha: c.fecha, periodo: mesDe(c.fecha),
    camas_totales: c.camas_totales, camas_ocupadas: c.camas_ocupadas, ingresos: c.ingresos, egresos: c.egresos,
    dias_estancia: c.dias_estancia, origen: "simulado",
  }));

  const stock_medicamentos: Fila[] = [];
  MEDICAMENTOS.forEach((m, mi) => {
    for (const est of Object.keys(m.stock) as (keyof typeof m.stock)[]) {
      stock_medicamentos.push({
        id: stock_medicamentos.length + 1, establecimiento_id: est, medicamento_id: mi + 1, fecha: FECHA_STOCK,
        periodo: mesDe(FECHA_STOCK), stock_actual: m.stock[est], stock_minimo: m.consumo[est] * MESES_STOCK_MINIMO,
        consumo_mensual: m.consumo[est], origen: "simulado",
      });
    }
  });

  const personal_dotacion: Fila[] = [];
  for (const [est, filas] of Object.entries(PERSONAL)) {
    for (const f of filas) {
      personal_dotacion.push({
        id: personal_dotacion.length + 1, establecimiento_id: est, servicio: f.servicio, periodo: PERIODO_PERSONAL,
        requerido: f.requerido, actual: f.actual, origen: "simulado",
      });
    }
  }

  const perfiles = USUARIOS_DEMO.map((u) => ({ ...u, activo: true }));

  // Historial y auditoría de ejemplo, para que la demostración no empiece vacía.
  const cargas: Fila[] = [
    { id: 1, fuente: "GESTOR_CAMAS", destino: "camas", archivo: "censo-camas-noviembre.csv", usuario_id: "demo-datos", fecha: hace(60 * 26), filas_total: camas_registro.length, filas_ok: camas_registro.length, filas_rechazadas: 0, estado: "completada", detalle_errores: [] },
    { id: 2, fuente: "SAP", destino: "stock", archivo: "stock-sap-30-11.csv", usuario_id: "demo-datos", fecha: hace(60 * 25), filas_total: stock_medicamentos.length + 2, filas_ok: stock_medicamentos.length, filas_rechazadas: 2, estado: "parcial", detalle_errores: [
      { fila: 7, columna: "codigo_medicamento", valor: "MED-999", motivo: "El medicamento no existe en el catálogo." },
      { fila: 19, columna: "stock_actual", valor: "-4", motivo: "Debe ser un número entero mayor o igual a 0." },
    ] },
    { id: 3, fuente: "PERSONAL", destino: "personal", archivo: "dotacion-noviembre.csv", usuario_id: "demo-datos", fecha: hace(60 * 24), filas_total: personal_dotacion.length, filas_ok: personal_dotacion.length, filas_rechazadas: 0, estado: "completada", detalle_errores: [] },
  ];
  const auditoria: Fila[] = [
    { id: 1, usuario_id: "demo-datos", accion: "inicio_sesion", tabla: "auth", detalle: {}, fecha: hace(60 * 26 + 5) },
    ...cargas.map((c, i) => ({
      id: i + 2, usuario_id: c.usuario_id, accion: "carga_datos", tabla: "cargas", fecha: c.fecha,
      detalle: { carga_id: c.id, fuente: c.fuente, destino: c.destino, archivo: c.archivo, filas_ok: c.filas_ok, filas_rechazadas: c.filas_rechazadas, estado: c.estado },
    })),
    { id: 5, usuario_id: "demo-datos", accion: "cierre_sesion", tabla: "auth", detalle: {}, fecha: hace(60 * 23) },
  ];

  const tablas: Tablas = {
    establecimientos, indicadores, mediciones, medicamentos, camas_registro, stock_medicamentos,
    personal_dotacion, citas_agregadas: [], perfiles, cargas, auditoria,
  };
  // Como en la base real: los indicadores de noviembre se recalculan con los datos de origen.
  calcularIndicadores(tablas, "2026-11-01", ["ocupacion", "estancia", "medicamentos", "brecha-personal"], null);
  return tablas;
}

/** Equivalente de public.calcular_indicadores (supabase/schema.sql). */
export function calcularIndicadores(t: Tablas, periodo: string, codigos: string[], usuario: string | null): number {
  const n = (v: unknown) => Number(v ?? 0);
  const grupos = <T extends Fila>(filas: T[]) => {
    const g = new Map<string, T[]>([["red", filas]]);
    for (const f of filas) {
      const e = String(f.establecimiento_id);
      g.set(e, [...(g.get(e) ?? []), f]);
    }
    return g;
  };
  const suma = (fs: Fila[], c: string) => fs.reduce((s, f) => s + n(f[c]), 0);
  const valores: [string, string, number | null][] = [];

  const citas = t.citas_agregadas.filter((f) => f.periodo === periodo);
  if (citas.length)
    for (const [est, fs] of grupos(citas)) {
      const otorgadas = suma(fs, "citas_otorgadas");
      const programadas = suma(fs, "citas_programadas");
      valores.push(["dif-consulta", est, otorgadas ? suma(fs, "suma_dias_espera") / otorgadas : null]);
      valores.push(["inasistencia", est, programadas ? (100 * suma(fs, "inasistencias")) / programadas : null]);
    }

  const camas = t.camas_registro.filter((f) => f.periodo === periodo);
  if (camas.length)
    for (const [est, fs] of grupos(camas)) {
      const totales = suma(fs, "camas_totales");
      const egresos = suma(fs, "egresos");
      valores.push(["ocupacion", est, totales ? (100 * suma(fs, "camas_ocupadas")) / totales : null]);
      valores.push(["estancia", est, egresos ? suma(fs, "dias_estancia") / egresos : null]);
    }

  const esenciales = new Set(t.medicamentos.filter((m) => m.esencial).map((m) => m.id));
  const ultimo = new Map<string, Fila>();
  for (const s of t.stock_medicamentos) {
    if (s.periodo !== periodo || !esenciales.has(s.medicamento_id)) continue;
    const k = `${s.establecimiento_id}|${s.medicamento_id}`;
    const prev = ultimo.get(k);
    if (!prev || String(prev.fecha) < String(s.fecha)) ultimo.set(k, s);
  }
  if (ultimo.size)
    for (const [est, fs] of grupos([...ultimo.values()]))
      valores.push(["medicamentos", est, (100 * fs.filter((f) => n(f.stock_actual) > 0).length) / fs.length]);

  const personal = t.personal_dotacion.filter((f) => f.periodo === periodo);
  if (personal.length)
    for (const [est, fs] of grupos(personal)) {
      const req = suma(fs, "requerido");
      valores.push(["brecha-personal", est, req ? (100 * (req - suma(fs, "actual"))) / req : null]);
    }

  let total = 0;
  for (const [codigo, est, valor] of valores) {
    if (valor === null || !codigos.includes(codigo)) continue;
    const ind = t.indicadores.find((i) => i.codigo === codigo);
    if (!ind) continue;
    const f = 10 ** n(ind.decimales);
    const v = Math.round(valor * f) / f;
    const m = t.mediciones.find((x) => x.indicador_id === ind.id && x.establecimiento_id === est && x.periodo === periodo);
    if (m) Object.assign(m, { valor: v, origen: "calculado", created_by: usuario });
    else
      t.mediciones.push({ id: t.mediciones.length + 1, indicador_id: ind.id, establecimiento_id: est, periodo, valor: v, origen: "calculado", created_by: usuario });
    total++;
  }
  return total;
}
