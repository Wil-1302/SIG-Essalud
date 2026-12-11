import { cache } from "react";
import { crearClienteServidor } from "./supabase/server";
import type { Rol } from "./tipos";

export interface PerfilSesion {
  id: string;
  nombre: string;
  correo: string | null;
  rol: Rol;
  establecimientoId: string | null;
  establecimientoNombre: string | null;
  activo: boolean;
}

export interface Sesion {
  supabase: Awaited<ReturnType<typeof crearClienteServidor>>;
  perfil: PerfilSesion;
}

interface FilaPerfil {
  id: string;
  nombre: string;
  correo: string | null;
  rol: Rol;
  establecimiento_id: string | null;
  activo: boolean;
  establecimientos: { nombre: string } | null;
}

/**
 * Sesión y perfil del usuario actual (una sola consulta por petición).
 * Devuelve null si no hay sesión o si el perfil no existe o está inactivo.
 */
export const obtenerSesion = cache(async (): Promise<Sesion | null> => {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;

  const { data: fila } = await supabase
    .from("perfiles")
    .select("id, nombre, correo, rol, establecimiento_id, activo, establecimientos(nombre)")
    .eq("id", uid)
    .maybeSingle<FilaPerfil>();

  if (!fila || !fila.activo) return null;

  return {
    supabase,
    perfil: {
      id: fila.id,
      nombre: fila.nombre,
      correo: fila.correo,
      rol: fila.rol,
      establecimientoId: fila.establecimiento_id,
      establecimientoNombre: fila.establecimientos?.nombre ?? null,
      activo: fila.activo,
    },
  };
});
