"use server";

import { revalidatePath } from "next/cache";
import { obtenerSesion, type Sesion } from "@/lib/sesion";
import { CARGAS, DESTINOS, ROLES_DATOS, type Destino, type Fuente } from "@/lib/carga/plantillas";
import {
  LIMITE_BYTES,
  hoyLima,
  validarArchivo,
  validarRegistro,
  type ContextoValidacion,
  type ErrorFila,
  type FilaNormalizada,
  type ResultadoValidacion,
} from "@/lib/carga/validar";

export interface VistaPrevia {
  ok: boolean;
  /** Error que impide usar el archivo (no hay nada que confirmar). */
  mensaje?: string;
  archivo: string;
  total: number;
  validas: number;
  invalidas: number;
  errores: ErrorFila[];
  muestra: ResultadoValidacion["muestra"];
  encabezados: string[];
  separador?: string;
}

export interface ResultadoGuardado {
  ok: boolean;
  mensaje: string;
  estado?: "completada" | "parcial" | "rechazada";
  filasOk?: number;
  filasRechazadas?: number;
  errores?: ErrorFila[];
}

// ---------------------------------------------------------------------------

async function contexto(): Promise<{ sesion: Sesion; ctx: ContextoValidacion } | { error: string }> {
  const sesion = await obtenerSesion();
  if (!sesion) return { error: "Su sesión expiró. Vuelva a iniciar sesión." };
  const { perfil, supabase } = sesion;
  if (!ROLES_DATOS.includes(perfil.rol)) return { error: "Su rol no puede registrar datos." };

  const [est, med] = await Promise.all([
    supabase
      .from("establecimientos")
      .select("id, nombre")
      .eq("activo", true)
      .neq("id", "red")
      .order("orden")
      .returns<{ id: string; nombre: string }[]>(),
    supabase.from("medicamentos").select("codigo").returns<{ codigo: string }[]>(),
  ]);
  if (est.error || med.error)
    return { error: `No se pudo preparar la validación (${(est.error ?? med.error)!.message}).` };

  return {
    sesion,
    ctx: {
      hoy: hoyLima(),
      rol: perfil.rol,
      establecimientoUsuario: perfil.establecimientoId,
      establecimientos: est.data ?? [],
      medicamentos: (med.data ?? []).map((m) => m.codigo),
    },
  };
}

function leerFormulario(fd: FormData): { destino: Destino; fuente: Fuente; archivo: File } | { error: string } {
  const destino = fd.get("destino");
  const fuente = fd.get("fuente");
  const archivo = fd.get("archivo");
  if (typeof destino !== "string" || !DESTINOS.includes(destino as Destino))
    return { error: "Tipo de datos no válido." };
  const def = CARGAS[destino as Destino];
  if (typeof fuente !== "string" || !def.fuentes.includes(fuente as Fuente))
    return { error: "Fuente de datos no válida." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Seleccione un archivo CSV." };
  if (!/\.csv$/i.test(archivo.name)) return { error: "Solo se aceptan archivos .csv." };
  if (archivo.size > LIMITE_BYTES) return { error: "El archivo supera el límite de 2 MB." };
  return { destino: destino as Destino, fuente: fuente as Fuente, archivo };
}

const nombreArchivo = (f: File) => f.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 200);

async function validar(fd: FormData) {
  const entrada = leerFormulario(fd);
  if ("error" in entrada) return { error: entrada.error, archivo: "" };
  const c = await contexto();
  if ("error" in c) return { error: c.error, archivo: nombreArchivo(entrada.archivo) };
  const bytes = new Uint8Array(await entrada.archivo.arrayBuffer());
  return { ...entrada, ...c, resultado: validarArchivo(entrada.destino, bytes, c.ctx) };
}

/** Mensajes claros para errores de la base de datos. */
function errorBD(e: { code?: string; message: string }): string {
  switch (e.code) {
    case "42501":
      return "La base de datos rechazó la carga: su rol no tiene permiso para registrar esos datos.";
    case "P0001":
      return e.message;
    case "23514":
      return "La base de datos rechazó un valor incoherente (revise los números de la fila).";
    case "23503":
      return "Un establecimiento o medicamento no existe en la base de datos.";
    default:
      return `Error de base de datos: ${e.message}`;
  }
}

async function guardar(
  sesion: Sesion,
  destino: Destino,
  fuente: Fuente,
  archivo: string,
  filas: FilaNormalizada[],
  total: number,
  errores: ErrorFila[],
): Promise<ResultadoGuardado> {
  const { data, error } = await sesion.supabase.rpc("procesar_carga", {
    p_destino: destino,
    p_fuente: fuente,
    p_archivo: archivo,
    p_filas: filas,
    p_filas_total: total,
    p_errores: errores,
  });
  if (error) return { ok: false, mensaje: errorBD(error) };

  // Los indicadores ya se recalcularon en la base: refrescar todas las páginas.
  revalidatePath("/", "layout");
  const r = data as { estado: ResultadoGuardado["estado"]; filas_ok: number };
  const rechazadas = total - r.filas_ok;
  return {
    ok: true,
    estado: r.estado,
    filasOk: r.filas_ok,
    filasRechazadas: rechazadas,
    errores,
    mensaje:
      r.filas_ok === 0
        ? "No se guardó ninguna fila: todas tienen errores. La carga quedó registrada como rechazada."
        : (r.filas_ok === 1 ? "Se guardó 1 fila" : `Se guardaron ${r.filas_ok.toLocaleString("es-PE")} filas`) +
          (rechazadas ? (rechazadas === 1 ? " y se rechazó 1." : ` y se rechazaron ${rechazadas.toLocaleString("es-PE")}.`) : ".") +
          " Los indicadores se recalcularon.",
  };
}

// ---------------------------------------------------------------------------

/** Paso 1: valida el archivo en el servidor y devuelve la vista previa. No guarda nada. */
export async function previsualizarCarga(fd: FormData): Promise<VistaPrevia> {
  const v = await validar(fd);
  const vacia = { archivo: typeof v.archivo === "string" ? v.archivo : nombreArchivo(v.archivo), total: 0, validas: 0, invalidas: 0, errores: [], muestra: [], encabezados: [] };
  if ("error" in v) return { ok: false, mensaje: v.error as string, ...vacia };
  const r = v.resultado;
  return {
    ok: r.ok,
    mensaje: r.errorGeneral,
    archivo: nombreArchivo(v.archivo),
    total: r.total,
    validas: r.validas.length,
    invalidas: r.invalidas,
    errores: r.errores,
    muestra: r.muestra,
    encabezados: r.encabezados,
    separador: r.separador,
  };
}

/** Paso 2: vuelve a validar el MISMO archivo y guarda las filas válidas. */
export async function confirmarCarga(fd: FormData): Promise<ResultadoGuardado> {
  const v = await validar(fd);
  if ("error" in v) return { ok: false, mensaje: v.error ?? "No se pudo leer el archivo." };
  const r = v.resultado;
  if (!r.ok) return { ok: false, mensaje: r.errorGeneral ?? "El archivo no es válido." };
  return guardar(v.sesion, v.destino, v.fuente, nombreArchivo(v.archivo), r.validas, r.total, r.errores);
}

/** Registro manual de una fila (camas o stock) con la misma validación. */
export async function registrarManual(
  destino: Destino,
  valores: Record<string, string>,
): Promise<ResultadoGuardado> {
  if (!DESTINOS.includes(destino) || !CARGAS[destino].manual)
    return { ok: false, mensaje: "Este tipo de datos no admite registro manual." };
  const c = await contexto();
  if ("error" in c) return { ok: false, mensaje: c.error };
  if (c.ctx.rol === "operativo" && !c.ctx.establecimientoUsuario)
    return { ok: false, mensaje: "Su usuario no tiene un establecimiento asignado." };

  const limpio: Record<string, string> = {};
  for (const col of CARGAS[destino].columnas) {
    const v = valores?.[col.id];
    limpio[col.id] = typeof v === "string" ? v.slice(0, 100) : "";
  }
  const r = validarRegistro(destino, limpio, c.ctx);
  if (!r.fila)
    return {
      ok: false,
      mensaje: "Revise los campos marcados.",
      errores: r.errores.map((e) => ({ fila: null, ...e })),
    };
  const g = await guardar(c.sesion, destino, "MANUAL", "Registro manual", [r.fila], 1, []);
  return g.ok ? { ...g, mensaje: "Registro guardado. Los indicadores se recalcularon." } : g;
}
