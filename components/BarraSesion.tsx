import { redirect } from "next/navigation";
import { cerrarSesion } from "@/lib/acciones/sesion";
import { obtenerSesion } from "@/lib/sesion";
import { nombreRol } from "@/lib/tipos";
import Navbar from "./Navbar";

/** Título, datos del usuario (nombre, rol, establecimiento), cerrar sesión y menú. */
export default async function BarraSesion() {
  const sesion = await obtenerSesion();
  // El proxy ya lo impide; esto es una segunda barrera en el servidor.
  if (!sesion) redirect("/login");
  const { perfil } = sesion;

  return (
    <>
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-widest text-white/70">
            Sistema de Información Gerencial
          </p>
          <p className="text-xl font-bold sm:text-2xl">SIG EsSalud – Red Asistencial Pasco</p>
        </div>

        <div className="flex items-center gap-3 text-sm">
          <div className="text-left sm:text-right">
            <p className="font-semibold">{perfil.nombre}</p>
            <p className="text-xs text-white/80">
              {nombreRol(perfil.rol)} · {perfil.establecimientoNombre ?? "Sin establecimiento asignado"}
            </p>
          </div>
          <form action={cerrarSesion}>
            <button
              type="submit"
              className="whitespace-nowrap rounded-md border border-white/60 px-3 py-1.5 text-xs font-medium text-white hover:bg-white hover:text-[#045a8f]"
            >
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
      <Navbar esAdmin={perfil.rol === "administrador"} />
    </>
  );
}
