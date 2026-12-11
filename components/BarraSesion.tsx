import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/sesion";
import { nombreRol } from "@/lib/tipos";
import Sidebar from "./Sidebar";

/** Barra lateral con el usuario (nombre, rol, establecimiento) y el menú según su rol. */
export default async function BarraSesion() {
  const sesion = await obtenerSesion();
  // El proxy ya lo impide; esto es una segunda barrera en el servidor
  // (p. ej. sesión vencida entre la petición y el render).
  if (!sesion) redirect("/login");
  const { perfil } = sesion;

  return (
    <Sidebar
      esAdmin={perfil.rol === "administrador"}
      nombre={perfil.nombre}
      detalle={`${nombreRol(perfil.rol)} · ${perfil.establecimientoNombre ?? "Sin establecimiento"}`}
    />
  );
}
