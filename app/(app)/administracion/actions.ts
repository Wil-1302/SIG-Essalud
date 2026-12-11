"use server";

import { revalidatePath } from "next/cache";
import { obtenerSesion } from "@/lib/sesion";
import { ROLES } from "@/lib/tipos";

export type ResultadoAccion = { ok: boolean; mensaje: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALOR_MAXIMO = 1_000_000;

/** Segunda barrera (además de RLS): solo un administrador activo. */
async function sesionAdministrador() {
  const s = await obtenerSesion();
  return s && s.perfil.rol === "administrador" ? s : null;
}

const NO_AUTORIZADO: ResultadoAccion = {
  ok: false,
  mensaje: "No autorizado: solo el administrador puede hacer este cambio.",
};

/** Mensajes claros para errores de PostgreSQL / PostgREST. */
function errorBD(e: { code?: string; message: string }): string {
  switch (e.code) {
    case "P0001": // RAISE EXCEPTION de los triggers (ya en español)
      return e.message;
    case "23503":
      return "El establecimiento seleccionado no existe.";
    case "23514":
      return e.message.includes("umbral")
        ? "El umbral de alerta no es coherente con la meta y el sentido del indicador."
        : "Uno de los valores no está permitido.";
    case "42501":
      return "La base de datos rechazó el cambio por falta de permisos.";
    default:
      return `Error de base de datos: ${e.message}`;
  }
}

export async function actualizarUsuario(entrada: {
  id: string;
  rol: string;
  establecimientoId: string | null;
  activo: boolean;
}): Promise<ResultadoAccion> {
  const s = await sesionAdministrador();
  if (!s) return NO_AUTORIZADO;

  const { id, rol, establecimientoId, activo } = entrada;
  if (typeof id !== "string" || !UUID.test(id))
    return { ok: false, mensaje: "Identificador de usuario no válido." };
  if (!ROLES.some((r) => r.id === rol)) return { ok: false, mensaje: "Rol no válido." };
  if (typeof activo !== "boolean") return { ok: false, mensaje: "Estado no válido." };
  if (establecimientoId !== null && (typeof establecimientoId !== "string" || establecimientoId.length > 50))
    return { ok: false, mensaje: "Establecimiento no válido." };
  if (rol === "operativo" && !establecimientoId)
    return {
      ok: false,
      mensaje: "Un usuario operativo necesita un establecimiento: solo verá los datos de ese establecimiento.",
    };
  if (id === s.perfil.id && (rol !== "administrador" || !activo))
    return {
      ok: false,
      mensaje: "No puede quitarse a sí mismo el rol de administrador ni desactivar su propia cuenta.",
    };

  const { data, error } = await s.supabase
    .from("perfiles")
    .update({ rol, establecimiento_id: establecimientoId, activo })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, mensaje: errorBD(error) };
  if (!data?.length)
    return { ok: false, mensaje: "No se actualizó el usuario: no existe o no tiene permisos." };

  revalidatePath("/administracion");
  return { ok: true, mensaje: "Usuario actualizado." };
}

export async function actualizarIndicador(entrada: {
  id: number;
  meta: number;
  umbralAlerta: number;
}): Promise<ResultadoAccion> {
  const s = await sesionAdministrador();
  if (!s) return NO_AUTORIZADO;

  const { id, meta, umbralAlerta } = entrada;
  if (!Number.isInteger(id) || id <= 0) return { ok: false, mensaje: "Indicador no válido." };
  for (const [nombre, v] of [
    ["La meta", meta],
    ["El umbral de alerta", umbralAlerta],
  ] as const) {
    if (typeof v !== "number" || !Number.isFinite(v))
      return { ok: false, mensaje: `${nombre} debe ser un número.` };
    if (v < 0 || v > VALOR_MAXIMO)
      return { ok: false, mensaje: `${nombre} debe estar entre 0 y ${VALOR_MAXIMO.toLocaleString("es-PE")}.` };
  }

  const { data: ind, error: e1 } = await s.supabase
    .from("indicadores")
    .select("sentido, nombre")
    .eq("id", id)
    .maybeSingle<{ sentido: string; nombre: string }>();
  if (e1) return { ok: false, mensaje: errorBD(e1) };
  if (!ind) return { ok: false, mensaje: "El indicador no existe." };

  if (ind.sentido === "mejor_bajo" && umbralAlerta < meta)
    return {
      ok: false,
      mensaje: `En "${ind.nombre}" (mejor si es bajo) el umbral de alerta debe ser mayor o igual que la meta.`,
    };
  if (ind.sentido === "mejor_alto" && umbralAlerta > meta)
    return {
      ok: false,
      mensaje: `En "${ind.nombre}" (mejor si es alto) el umbral de alerta debe ser menor o igual que la meta.`,
    };

  const { data, error } = await s.supabase
    .from("indicadores")
    .update({ meta, umbral_alerta: umbralAlerta })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, mensaje: errorBD(error) };
  if (!data?.length)
    return { ok: false, mensaje: "No se actualizó el indicador: no existe o no tiene permisos." };

  // El semáforo del tablero y de los reportes usa la nueva meta.
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Meta y umbral actualizados. El semáforo ya usa los nuevos valores." };
}
