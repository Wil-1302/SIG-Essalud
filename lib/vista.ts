import type { Sesion } from "./sesion";
import type { Establecimiento } from "./tipos";

/**
 * Establecimientos que el usuario puede elegir en las páginas operativas:
 * el operativo solo el suyo; el resto, la Red (consolidado) y todos los demás.
 * (RLS ya filtra los datos; esto solo arma el selector.)
 */
export function establecimientosVisibles(todos: Establecimiento[], perfil: Sesion["perfil"]): Establecimiento[] {
  if (perfil.rol === "operativo") return todos.filter((e) => e.id === perfil.establecimientoId);
  const red = todos.find((e) => e.id === "red");
  return [...(red ? [red] : []), ...todos.filter((e) => e.id !== "red")];
}
