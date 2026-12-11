"use client";

import { formatearNumero } from "@/lib/indicadores";
import { CARGAS, NOMBRE_FUENTE, type Destino, type Fuente } from "@/lib/carga/plantillas";
import type { Carga } from "@/lib/datos-origen";
import { IconoDescarga } from "../ui/Iconos";
import { descargarErrores } from "./errores-csv";

const formatoFecha = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "short",
  timeStyle: "short",
});

const ESTADO: Record<Carga["estado"], { texto: string; clase: string }> = {
  completada: { texto: "Completada", clase: "pastilla pastilla-verde" },
  parcial: { texto: "Parcial", clase: "pastilla pastilla-ambar" },
  rechazada: { texto: "Rechazada", clase: "pastilla pastilla-rojo" },
};

interface Props {
  destino: Destino;
  cargas: Carga[];
  verUsuarios: boolean;
}

export default function HistorialCargas({ destino, cargas, verUsuarios }: Props) {
  const titulo = `Historial de cargas · ${CARGAS[destino].titulo}`;
  return (
    <section className="space-y-3" aria-label={titulo}>
      <div>
        <h2 className="text-base font-semibold text-white">{titulo}</h2>
        <p className="text-sm text-suave">
          {verUsuarios ? "Todas las cargas (vista de administrador)." : "Sus cargas."} Se muestran las
          más recientes.
        </p>
      </div>
      <div className="vidrio tabla-contenedor max-h-96">
        <table className="tabla min-w-[760px]">
          <caption className="sr-only">{titulo}</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Fuente</th>
              <th scope="col">Archivo</th>
              {verUsuarios && <th scope="col">Usuario</th>}
              <th scope="col" style={{ textAlign: "right" }}>Filas</th>
              <th scope="col" style={{ textAlign: "right" }}>Guardadas</th>
              <th scope="col" style={{ textAlign: "right" }}>Rechazadas</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Errores</span></th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {cargas.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap">{formatoFecha.format(new Date(c.fecha))}</td>
                <td>{NOMBRE_FUENTE[c.fuente as Fuente] ?? c.fuente}</td>
                <td className="max-w-48 truncate" title={c.archivo ?? undefined}>{c.archivo ?? "—"}</td>
                {verUsuarios && <td>{c.usuario ?? "—"}</td>}
                <td className="text-right">{formatearNumero(c.filas_total)}</td>
                <td className="text-right">{formatearNumero(c.filas_ok)}</td>
                <td className="text-right">{formatearNumero(c.filas_rechazadas)}</td>
                <td>
                  <span className={ESTADO[c.estado]?.clase ?? "pastilla pastilla-na"}>
                    {ESTADO[c.estado]?.texto ?? c.estado}
                  </span>
                </td>
                <td>
                  {c.detalle_errores?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => descargarErrores(c.detalle_errores, destino)}
                      className="boton boton-secundario whitespace-nowrap px-2.5 py-1 text-xs"
                      aria-label={`Descargar errores de la carga ${c.archivo ?? c.id}`}
                    >
                      <IconoDescarga className="h-4 w-4" />
                      Errores
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {cargas.length === 0 && (
              <tr>
                <td colSpan={verUsuarios ? 9 : 8} className="py-10 text-center text-suave">
                  Todavía no hay cargas de este tipo.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
