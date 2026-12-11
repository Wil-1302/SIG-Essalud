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
  carga_datos: "Carga de datos (CSV)",
  registro_manual: "Registro manual de datos",
  cambio_datos: "Cambio directo de datos",
  recalculo_indicadores: "Recálculo de indicadores",
};

const DESTINO: Record<string, string> = {
  citas: "citas",
  camas: "camas",
  stock: "stock de medicamentos",
  personal: "personal",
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

  if (e.accion === "carga_datos" || e.accion === "registro_manual") {
    const destino = DESTINO[String(d.destino)] ?? d.destino;
    if (e.accion === "registro_manual") return `Registro de ${destino} (${d.estado})`;
    return `${d.archivo ?? "archivo"} → ${destino} (${d.fuente}): ${d.filas_ok}/${d.filas_total} filas guardadas, ${d.filas_rechazadas} rechazadas · ${d.estado}`;
  }

  if (e.accion === "cambio_datos")
    return `Tabla ${e.tabla ?? ""}: ${d.operacion ?? ""} de ${d.filas ?? "?"} filas · periodos ${
      Array.isArray(d.periodos) ? d.periodos.join(", ") : ""
    }`;

  if (e.accion === "recalculo_indicadores") return `Periodo ${d.periodo}: ${d.mediciones} mediciones recalculadas`;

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
      <p className="text-sm text-suave">
        Últimos {eventos.length} eventos (máximo 100), del más reciente al más antiguo. Hora de Lima.
        Los eventos hechos directamente en Supabase aparecen con usuario “Sistema”.
      </p>
      <div className="vidrio tabla-contenedor entrada">
        <table className="tabla min-w-[760px]">
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Usuario</th>
              <th scope="col">Acción</th>
              <th scope="col">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {eventos.map((e) => (
              <tr key={e.id} className="align-top">
                <td className="whitespace-nowrap tabular-nums">
                  {formatoFecha.format(new Date(e.fecha))}
                </td>
                <td >
                  {e.usuario ? (
                    <>
                      <span className="font-medium">{e.usuario.nombre}</span>
                      <span className="block text-xs text-suave">{e.usuario.correo}</span>
                    </>
                  ) : (
                    <span className="text-suave">Sistema</span>
                  )}
                </td>
                <td className="whitespace-nowrap">{ACCIONES[e.accion] ?? e.accion}</td>
                <td className="text-suave">{describir(e, nombreEst)}</td>
              </tr>
            ))}
            {eventos.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-suave">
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
