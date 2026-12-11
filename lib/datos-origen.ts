/**
 * Lectura de los datos de origen (camas, stock, personal) del último mes con
 * registros, tal como los ve el usuario (RLS: el operativo, solo su establecimiento).
 */
import type { Medicamento, RegistroCama, RegistroPersonal, RegistroStock } from "./calculos";
import type { Resultado } from "./datos";
import type { Sesion } from "./sesion";
import type { Establecimiento } from "./tipos";

type Cliente = Sesion["supabase"];
type Respuesta<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** PostgREST devuelve como máximo 1000 filas por consulta: se lee por páginas. */
const PAGINA = 1000;
async function leerTodo<T>(pagina: (desde: number, hasta: number) => Respuesta<T>): Promise<Resultado<T[]>> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await pagina(desde, desde + PAGINA - 1);
    if (error) return { ok: false, mensaje: error.message };
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGINA) return { ok: true, datos: filas };
  }
}

const fallo = (que: string, mensaje: string) =>
  ({ ok: false, mensaje: `No se pudieron leer ${que} de la base de datos (${mensaje}).` }) as const;

/** numeric de PostgreSQL llega como texto: se convierte a número. */
const num = <T extends object>(f: T, campos: (keyof T)[]): T => {
  const r = { ...f };
  for (const c of campos) (r[c] as unknown) = Number(r[c]);
  return r;
};

async function ultimoPeriodo(supabase: Cliente, tabla: string, orden: string): Promise<Resultado<string | null>> {
  const { data, error } = await supabase
    .from(tabla)
    .select("periodo")
    .order(orden, { ascending: false })
    .limit(1)
    .returns<{ periodo: string }[]>();
  if (error) return { ok: false, mensaje: error.message };
  return { ok: true, datos: data?.[0]?.periodo ?? null };
}

export interface DatosPeriodo<T> {
  /** Mes (AAAA-MM-01) del último registro visible; null si no hay datos. */
  periodo: string | null;
  registros: T[];
}

export async function obtenerEstablecimientos({ supabase }: Sesion): Promise<Resultado<Establecimiento[]>> {
  const { data, error } = await supabase
    .from("establecimientos")
    .select("id, nombre, abreviatura")
    .eq("activo", true)
    .order("orden")
    .returns<{ id: string; nombre: string; abreviatura: string }[]>();
  if (error) return fallo("los establecimientos", error.message);
  return { ok: true, datos: (data ?? []).map((e) => ({ id: e.id, nombre: e.nombre, corto: e.abreviatura })) };
}

export async function obtenerCamas({ supabase }: Sesion): Promise<Resultado<DatosPeriodo<RegistroCama>>> {
  const p = await ultimoPeriodo(supabase, "camas_registro", "fecha");
  if (!p.ok) return fallo("los registros de camas", p.mensaje);
  if (!p.datos) return { ok: true, datos: { periodo: null, registros: [] } };
  const periodo = p.datos;
  const r = await leerTodo<RegistroCama>((a, b) =>
    supabase
      .from("camas_registro")
      .select("establecimiento_id, servicio, fecha, camas_totales, camas_ocupadas, ingresos, egresos, dias_estancia")
      .eq("periodo", periodo)
      .order("id")
      .range(a, b),
  );
  if (!r.ok) return fallo("los registros de camas", r.mensaje);
  return { ok: true, datos: { periodo, registros: r.datos } };
}

export async function obtenerMedicamentos({ supabase }: Sesion): Promise<Resultado<Medicamento[]>> {
  const { data, error } = await supabase
    .from("medicamentos")
    .select("id, codigo, nombre, presentacion, esencial")
    .order("codigo")
    .returns<Medicamento[]>();
  if (error) return fallo("el catálogo de medicamentos", error.message);
  return { ok: true, datos: (data ?? []).map((m) => num(m, ["id"])) };
}

export async function obtenerStock({ supabase }: Sesion): Promise<Resultado<DatosPeriodo<RegistroStock>>> {
  const p = await ultimoPeriodo(supabase, "stock_medicamentos", "fecha");
  if (!p.ok) return fallo("el stock de medicamentos", p.mensaje);
  if (!p.datos) return { ok: true, datos: { periodo: null, registros: [] } };
  const periodo = p.datos;
  const r = await leerTodo<RegistroStock>((a, b) =>
    supabase
      .from("stock_medicamentos")
      .select("establecimiento_id, medicamento_id, fecha, stock_actual, stock_minimo, consumo_mensual")
      .eq("periodo", periodo)
      .order("id")
      .range(a, b),
  );
  if (!r.ok) return fallo("el stock de medicamentos", r.mensaje);
  return { ok: true, datos: { periodo, registros: r.datos.map((f) => num(f, ["medicamento_id"])) } };
}

export async function obtenerPersonal({ supabase }: Sesion): Promise<Resultado<DatosPeriodo<RegistroPersonal>>> {
  const p = await ultimoPeriodo(supabase, "personal_dotacion", "periodo");
  if (!p.ok) return fallo("la dotación de personal", p.mensaje);
  if (!p.datos) return { ok: true, datos: { periodo: null, registros: [] } };
  const periodo = p.datos;
  const r = await leerTodo<RegistroPersonal>((a, b) =>
    supabase
      .from("personal_dotacion")
      .select("establecimiento_id, servicio, periodo, requerido, actual")
      .eq("periodo", periodo)
      .order("id")
      .range(a, b),
  );
  if (!r.ok) return fallo("la dotación de personal", r.mensaje);
  return { ok: true, datos: { periodo, registros: r.datos } };
}

export interface Carga {
  id: number;
  fuente: string;
  destino: string;
  archivo: string | null;
  fecha: string;
  filas_total: number;
  filas_ok: number;
  filas_rechazadas: number;
  estado: "completada" | "parcial" | "rechazada";
  detalle_errores: { fila: number | null; columna: string | null; valor?: string; motivo: string }[];
  usuario: string | null;
}

/** Últimas cargas visibles (RLS: las propias; el administrador, todas). */
export async function obtenerCargas({ supabase }: Sesion, limite = 60): Promise<Resultado<Carga[]>> {
  const { data, error } = await supabase
    .from("cargas")
    .select(
      "id, fuente, destino, archivo, fecha, filas_total, filas_ok, filas_rechazadas, estado, detalle_errores, perfiles(nombre)",
    )
    .order("fecha", { ascending: false })
    .limit(limite)
    .returns<(Omit<Carga, "usuario"> & { perfiles: { nombre: string } | null })[]>();
  if (error) return fallo("el historial de cargas", error.message);
  return {
    ok: true,
    datos: (data ?? []).map(({ perfiles, ...c }) => ({ ...c, id: Number(c.id), usuario: perfiles?.nombre ?? null })),
  };
}
