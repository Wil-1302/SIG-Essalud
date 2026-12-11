"use client";

import { useState, useTransition } from "react";
import { actualizarIndicador, type ResultadoAccion } from "@/app/(app)/administracion/actions";
import { formatearMeta } from "@/lib/indicadores";
import { MensajeAccion, type IndicadorAdmin } from "./PanelAdministracion";

const campo =
  "w-24 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30";

export default function IndicadoresAdmin({ indicadores }: { indicadores: IndicadorAdmin[] }) {
  return (
    <section className="space-y-3">
      <p className="rounded-lg border border-[#0093d0]/30 bg-[#e7f5fc] p-4 text-sm text-slate-700">
        La <strong>meta</strong> marca el verde del semáforo y el <strong>umbral de alerta</strong>{" "}
        separa el ámbar del rojo. Si el indicador es mejor cuanto más bajo, el umbral debe ser mayor
        o igual que la meta; si es mejor cuanto más alto, menor o igual. Los cambios se aplican de
        inmediato en el Tablero y los Reportes, y quedan en la auditoría.
      </p>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-[#e7f5fc] text-left text-xs uppercase tracking-wide text-[#045a8f]">
            <tr>
              <th className="px-3 py-2 font-semibold">Indicador</th>
              <th className="px-3 py-2 font-semibold">Sentido</th>
              <th className="px-3 py-2 text-right font-semibold">Meta</th>
              <th className="px-3 py-2 text-right font-semibold">Umbral de alerta</th>
              <th className="px-3 py-2 font-semibold">Semáforo resultante</th>
              <th className="px-3 py-2 font-semibold" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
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
      <td className="px-3 py-2">
        <p className="font-medium text-slate-800">{ind.nombre}</p>
        <p className="text-xs text-[#5f7079]">
          {ind.codigo} · {ind.frecuencia}
        </p>
      </td>
      <td className="px-3 py-2 text-[#5f7079]">{bajo ? "Mejor bajo (≤)" : "Mejor alto (≥)"}</td>
      <td className="px-3 py-2 text-right">
        <input
          aria-label={`Meta de ${ind.nombre}`}
          inputMode="decimal"
          value={meta}
          onChange={(e) => setMeta(e.target.value)}
          disabled={guardando}
          aria-invalid={m === null}
          className={campo}
        />{" "}
        <span className="text-xs text-[#5f7079]">{ind.unidad}</span>
      </td>
      <td className="px-3 py-2 text-right">
        <input
          aria-label={`Umbral de alerta de ${ind.nombre}`}
          inputMode="decimal"
          value={umbral}
          onChange={(e) => setUmbral(e.target.value)}
          disabled={guardando}
          aria-invalid={u === null}
          className={campo}
        />{" "}
        <span className="text-xs text-[#5f7079]">{ind.unidad}</span>
      </td>
      <td className="px-3 py-2 text-xs">
        {error ? (
          <span className="font-medium text-[#c1443a]">{error}</span>
        ) : (
          <span className="space-x-2 whitespace-nowrap">
            <span className="text-[#2a7a58]">● {bajo ? "≤" : "≥"} {f(m!)}</span>
            <span className="text-[#c98a12]">● hasta {f(u!)}</span>
            <span className="text-[#c1443a]">● {bajo ? ">" : "<"} {f(u!)}</span>
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        <button
          type="button"
          onClick={guardar}
          disabled={!cambiado || !!error || guardando}
          className="rounded-md bg-[#045a8f] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0093d0] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <MensajeAccion r={resultado} />
      </td>
    </tr>
  );
}
