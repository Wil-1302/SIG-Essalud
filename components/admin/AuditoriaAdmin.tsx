"use client";

import { nombreRol, type Establecimiento } from "@/lib/tipos";
import type { EventoAuditoria } from "./PanelAdministracion";

const ACCIONES: Record<string, string> = {
  inicio_sesion: "Inicio de sesión",
  cierre_sesion: "Cierre de sesión",
  acceso_denegado_inactivo: "Acceso denegado (cuenta desactivada)",
  cambio_rol: "Cambio de rol",
  cambio_perfil: "Cambio de perfil",
  cambio_meta: "Cambio de meta",
};

const formatoFecha = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "short",
  timeStyle: "medium",
});

type Objeto = Record<string, unknown>;
const obj = (v: unknown): Objeto => (v && typeof v === "object" ? (v as Objeto) : {});

/** Describe en una línea qué cambió en un evento de auditoría. */
function describir(e: EventoAuditoria, nombreEst: (id: unknown) => string): string {
  const d = e.detalle;
  const antes = obj(d.antes);
  const despues = obj(d.despues);

  if (e.accion === "cambio_rol" || e.accion === "cambio_perfil") {
    const cambios: string[] = [];
    if (antes.rol !== despues.rol)
      cambios.push(`rol ${nombreRol(String(antes.rol))} → ${nombreRol(String(despues.rol))}`);
    if (antes.establecimiento_id !== despues.establecimiento_id)
      cambios.push(
        `establecimiento ${nombreEst(antes.establecimiento_id)} → ${nombreEst(despues.establecimiento_id)}`,
      );
    if (antes.activo !== despues.activo)
      cambios.push(despues.activo ? "cuenta activada" : "cuenta desactivada");
    return `${d.nombre ?? ""} (${d.correo ?? "sin correo"}): ${cambios.join("; ")}`;
  }

  if (e.accion === "cambio_meta") {
    const u = d.unidad ? ` ${d.unidad}` : "";
    const cambios: string[] = [];
    if (antes.meta !== despues.meta) cambios.push(`meta ${antes.meta} → ${despues.meta}${u}`);
    if (antes.umbral_alerta !== despues.umbral_alerta)
      cambios.push(`umbral ${antes.umbral_alerta} → ${despues.umbral_alerta}${u}`);
    return `${d.nombre ?? d.codigo ?? ""}: ${cambios.join("; ")}`;
  }

  const resto = Object.keys(d).length ? JSON.stringify(d) : "";
  return resto || "—";
}

interface Props {
  eventos: EventoAuditoria[];
  establecimientos: Establecimiento[];
}

export default function AuditoriaAdmin({ eventos, establecimientos }: Props) {
  const nombreEst = (id: unknown) =>
    id ? (establecimientos.find((e) => e.id === id)?.corto ?? String(id)) : "sin asignar";

  return (
    <section className="space-y-3">
      <p className="text-sm text-[#5f7079]">
        Últimos {eventos.length} eventos (máximo 100), del más reciente al más antiguo. Hora de Lima.
        Los eventos hechos directamente en Supabase aparecen con usuario “Sistema”.
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#e7f5fc] text-left text-xs uppercase tracking-wide text-[#045a8f]">
            <tr>
              <th className="px-3 py-2 font-semibold">Fecha</th>
              <th className="px-3 py-2 font-semibold">Usuario</th>
              <th className="px-3 py-2 font-semibold">Acción</th>
              <th className="px-3 py-2 font-semibold">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {eventos.map((e) => (
              <tr key={e.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                  {formatoFecha.format(new Date(e.fecha))}
                </td>
                <td className="px-3 py-2">
                  {e.usuario ? (
                    <>
                      <span className="font-medium">{e.usuario.nombre}</span>
                      <span className="block text-xs text-[#5f7079]">{e.usuario.correo}</span>
                    </>
                  ) : (
                    <span className="text-[#5f7079]">Sistema</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2">{ACCIONES[e.accion] ?? e.accion}</td>
                <td className="px-3 py-2 text-[#5f7079]">{describir(e, nombreEst)}</td>
              </tr>
            ))}
            {eventos.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-[#5f7079]">
                  Aún no hay eventos registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
