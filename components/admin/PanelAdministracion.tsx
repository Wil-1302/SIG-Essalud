"use client";

import { useState } from "react";
import type { Establecimiento, Indicador, Rol } from "@/lib/tipos";
import Filtros from "../Filtros";
import AuditoriaAdmin from "./AuditoriaAdmin";
import IndicadoresAdmin from "./IndicadoresAdmin";
import UsuariosAdmin from "./UsuariosAdmin";

export interface UsuarioAdmin {
  id: string;
  nombre: string;
  correo: string | null;
  rol: Rol;
  establecimientoId: string | null;
  activo: boolean;
}

export interface IndicadorAdmin extends Indicador {
  id: number;
}

export interface EventoAuditoria {
  id: number;
  fecha: string;
  accion: string;
  tabla: string | null;
  detalle: Record<string, unknown>;
  usuario: { nombre: string; correo: string | null } | null;
}

type Pestana = "usuarios" | "indicadores" | "auditoria";

interface Props {
  /** id del administrador que usa el panel. */
  yo: string;
  usuarios: UsuarioAdmin[];
  establecimientos: Establecimiento[];
  indicadores: IndicadorAdmin[];
  auditoria: EventoAuditoria[];
}

export default function PanelAdministracion(props: Props) {
  const [pestana, setPestana] = useState<Pestana>("usuarios");

  return (
    <div className="space-y-4">
      <Filtros
        segmento={{
          etiqueta: "Sección",
          opciones: [
            { id: "usuarios" as const, nombre: `Usuarios (${props.usuarios.length})` },
            { id: "indicadores" as const, nombre: "Indicadores" },
            { id: "auditoria" as const, nombre: "Auditoría" },
          ],
          valor: pestana,
          onChange: setPestana,
        }}
      />
      {pestana === "usuarios" && (
        <UsuariosAdmin yo={props.yo} usuarios={props.usuarios} establecimientos={props.establecimientos} />
      )}
      {pestana === "indicadores" && <IndicadoresAdmin indicadores={props.indicadores} />}
      {pestana === "auditoria" && (
        <AuditoriaAdmin eventos={props.auditoria} establecimientos={props.establecimientos} />
      )}
    </div>
  );
}

/** Mensaje de resultado de una acción (éxito o error). */
export function MensajeAccion({ r }: { r: { ok: boolean; mensaje: string } | null }) {
  if (!r) return null;
  return (
    <p
      role={r.ok ? "status" : "alert"}
      className={`mt-1 text-xs font-medium ${r.ok ? "text-[#2a7a58]" : "text-[#c1443a]"}`}
    >
      {r.mensaje}
    </p>
  );
}
