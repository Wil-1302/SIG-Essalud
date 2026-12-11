"use server";

import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Cierra la sesión del usuario y lo registra en la auditoría (RNF-08). */
export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  // Se registra antes de cerrar, mientras la sesión sigue siendo válida.
  await supabase.rpc("registrar_evento", { p_accion: "cierre_sesion" });
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
