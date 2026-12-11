"use client";

import { useState, useTransition } from "react";
import { actualizarIndicador, type ResultadoAccion } from "@/app/(app)/administracion/actions";
import { formatearMeta } from "@/lib/indicadores";
import { MensajeAccion, type IndicadorAdmin } from "./PanelAdministracion";

const campo =
  "campo h-9 w-24 py-1.5 text-right tabular-nums";

export default function IndicadoresAdmin({ indicadores }: { indicadores: IndicadorAdmin[] }) {
  return (
    <section className="space-y-3">
      <p className="vidrio border-marca-celeste/25 p-4 text-sm text-suave">
        La <strong>meta</strong> marca el verde del semáforo y el <strong>umbral de alerta</strong>{" "}
        separa el ámbar del rojo. Si el indicador es mejor cuanto más bajo, el umbral debe ser mayor
        o igual que la meta; si es mejor cuanto más alto, menor o igual. Los cambios se aplican de
        inmediato en el Tablero y los Reportes, y quedan en la auditoría.
      </p>

      <div className="vidrio tabla-contenedor entrada">
        <table className="tabla min-w-[820px]">
          <thead>
            <tr>
              <th scope="col">Indicador</th>
              <th scope="col">Sentido</th>
              <th scope="col" style={{ textAlign: "right" }}>Meta</th>
              <th scope="col" style={{ textAlign: "right" }}>Umbral de alerta</th>
              <th scope="col">Semáforo resultante</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {indicadores.map((i) => (
              <FilaIndicador key={i.id} indicador={i} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Convierte el texto del campo a número; acepta coma o punto decimal. */
function aNumero(t: string): number | null {
  const limpio = t.trim().replace(",", ".");
  if (limpio === "" || !/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

function validar(ind: IndicadorAdmin, meta: number | null, umbral: number | null): string | null {
  if (meta === null) return "La meta debe ser un número positivo (p. ej. 9.6).";
  if (umbral === null) return "El umbral debe ser un número positivo (p. ej. 10.5).";
  if (ind.sentido === "mejor_bajo" && umbral < meta)
    return "Mejor si es bajo: el umbral debe ser ≥ la meta.";
  if (ind.sentido === "mejor_alto" && umbral > meta)
    return "Mejor si es alto: el umbral debe ser ≤ la meta.";
  return null;
}

function FilaIndicador({ indicador: ind }: { indicador: IndicadorAdmin }) {
  const [meta, setMeta] = useState(String(ind.meta));
  const [umbral, setUmbral] = useState(String(ind.umbralAlerta));
  const [resultado, setResultado] = useState<ResultadoAccion | null>(null);
  const [guardando, iniciar] = useTransition();

  const m = aNumero(meta);
  const u = aNumero(umbral);
  const error = validar(ind, m, u);
  const cambiado = m !== ind.meta || u !== ind.umbralAlerta;
  const bajo = ind.sentido === "mejor_bajo";

  const guardar = () =>
    iniciar(async () => {
      setResultado(null);
      if (error || m === null || u === null) return;
      try {
        setResultado(await actualizarIndicador({ id: ind.id, meta: m, umbralAlerta: u }));
      } catch {
        setResultado({ ok: false, mensaje: "No se pudo conectar con el servidor. Inténtelo de nuevo." });
      }
    });

  const f = (v: number) => `${formatearMeta(ind, v)} ${ind.unidad}`;

  return (
    <tr className="align-top">
      <td >
        <p className="font-medium text-white">{ind.nombre}</p>
        <p className="text-xs text-suave">
          {ind.codigo} · {ind.frecuencia}
        </p>
      </td>
      <td className="text-suave">{bajo ? "Mejor bajo (≤)" : "Mejor alto (≥)"}</td>
      <td className="text-right">
        <input
          aria-label={`Meta de ${ind.nombre}`}
          inputMode="decimal"
          value={meta}
          onChange={(e) => setMeta(e.target.value)}
          disabled={guardando}
          aria-invalid={m === null}
          className={campo}
        />{" "}
        <span className="text-xs text-suave">{ind.unidad}</span>
      </td>
      <td className="text-right">
        <input
          aria-label={`Umbral de alerta de ${ind.nombre}`}
          inputMode="decimal"
          value={umbral}
          onChange={(e) => setUmbral(e.target.value)}
          disabled={guardando}
          aria-invalid={u === null}
          className={campo}
        />{" "}
        <span className="text-xs text-suave">{ind.unidad}</span>
      </td>
      <td className="text-xs">
        {error ? (
          <span className="font-medium text-peligro">{error}</span>
        ) : (
          <span className="space-x-2 whitespace-nowrap">
            <span className="text-ok">● {bajo ? "≤" : "≥"} {f(m!)}</span>
            <span className="text-alerta">● hasta {f(u!)}</span>
            <span className="text-peligro">● {bajo ? ">" : "<"} {f(u!)}</span>
          </span>
        )}
      </td>
      <td >
        <button
          type="button"
          onClick={guardar}
          disabled={!cambiado || !!error || guardando}
          className="boton boton-primario px-3 py-1.5 text-xs"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <MensajeAccion r={resultado} />
      </td>
    </tr>
  );
}
