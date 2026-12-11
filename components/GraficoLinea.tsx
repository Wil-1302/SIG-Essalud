"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COLORES, formatear, formatearMeta } from "@/lib/indicadores";
import type { Indicador } from "@/lib/tipos";

interface Props {
  indicador: Indicador;
  /** Etiquetas del eje X (p. ej. "Nov 26"), alineadas con la serie. */
  meses: string[];
  serie: (number | null)[] | null;
  establecimiento: string;
  titulo?: string;
  /** Mensaje cuando la serie es null. */
  mensajeNoAplica?: string;
}

export default function GraficoLinea({
  indicador,
  meses,
  serie,
  establecimiento,
  titulo = "Evolución mensual",
  mensajeNoAplica = "Este indicador no aplica al establecimiento seleccionado.",
}: Props) {
  const datos = serie ? meses.map((mes, i) => ({ mes, valor: serie[i] ?? null })) : [];

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-[#045a8f]">{titulo}</h2>
      <p className="text-sm text-[#5f7079]">
        {indicador.nombre} · {establecimiento} ({indicador.unidad})
      </p>

      <div className="mt-4 h-72">
        {serie ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={datos} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="#e5e7eb" vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 12, fill: COLORES.gris }} tickLine={false} />
              <YAxis
                tick={{ fontSize: 12, fill: COLORES.gris }}
                tickLine={false}
                axisLine={false}
                domain={["auto", "auto"]}
              />
              <ReferenceLine
                y={indicador.meta}
                ifOverflow="extendDomain"
                stroke={COLORES.verde}
                strokeDasharray="6 4"
                label={{
                  value: `Meta ${formatearMeta(indicador, indicador.meta)}`,
                  position: "insideTopRight",
                  fill: COLORES.verde,
                  fontSize: 12,
                }}
              />
              <ReferenceLine
                y={indicador.umbralAlerta}
                ifOverflow="extendDomain"
                stroke={COLORES.rojo}
                strokeDasharray="2 4"
                label={{
                  value: `Alerta ${formatearMeta(indicador, indicador.umbralAlerta)}`,
                  position: "insideBottomRight",
                  fill: COLORES.rojo,
                  fontSize: 12,
                }}
              />
              <Tooltip
                formatter={(v) => [
                  `${formatear(indicador, v == null ? null : Number(v))} ${indicador.unidad}`,
                  indicador.nombre,
                ]}
                contentStyle={{ fontSize: 12, borderRadius: 6 }}
              />
              <Line
                type="monotone"
                dataKey="valor"
                stroke={COLORES.azul}
                strokeWidth={2.5}
                dot={{ r: 3, fill: COLORES.azulOscuro }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-md bg-[#e7f5fc] px-4 text-center text-sm text-[#5f7079]">
            {mensajeNoAplica}
          </div>
        )}
      </div>
    </section>
  );
}
