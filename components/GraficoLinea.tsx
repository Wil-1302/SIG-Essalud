"use client";

import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COLORES, formatear, formatearMeta } from "@/lib/indicadores";
import { useMovimientoReducido } from "@/lib/movimiento";
import type { Indicador } from "@/lib/tipos";
import { ESTILO_TOOLTIP, ETIQUETA_TOOLTIP } from "./graficos-estilo";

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
  const id = useId().replace(/:/g, "");
  const reducido = useMovimientoReducido();
  const datos = serie ? meses.map((mes, i) => ({ mes, valor: serie[i] ?? null })) : [];

  return (
    <section className="vidrio entrada p-5" aria-label={`${titulo}: ${indicador.nombre}`}>
      <h2 className="text-base font-semibold text-white">{titulo}</h2>
      <p className="text-sm text-suave">
        {indicador.nombre} · {establecimiento} ({indicador.unidad})
      </p>

      <div className="mt-4 h-72">
        {serie ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={datos} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
              <defs>
                <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORES.azul} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={COLORES.azulOscuro} stopOpacity={0} />
                </linearGradient>
                <linearGradient id={`trazo-${id}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={COLORES.azulOscuro} />
                  <stop offset="100%" stopColor={COLORES.azul} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={COLORES.rejilla} vertical={false} />
              <XAxis
                dataKey="mes"
                tick={{ fontSize: 12, fill: COLORES.gris }}
                tickLine={false}
                axisLine={{ stroke: COLORES.rejilla }}
              />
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
                contentStyle={ESTILO_TOOLTIP}
                labelStyle={ETIQUETA_TOOLTIP}
                itemStyle={{ color: COLORES.azul }}
                cursor={{ stroke: COLORES.azul, strokeOpacity: 0.35 }}
              />
              <Area
                type="monotone"
                dataKey="valor"
                stroke={`url(#trazo-${id})`}
                strokeWidth={2.5}
                fill={`url(#area-${id})`}
                dot={{ r: 3, fill: COLORES.azul, strokeWidth: 0 }}
                activeDot={{ r: 5, fill: "#fff", stroke: COLORES.azul, strokeWidth: 2 }}
                isAnimationActive={!reducido}
                animationDuration={1100}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/15 px-4 text-center text-sm text-suave">
            {mensajeNoAplica}
          </div>
        )}
      </div>
    </section>
  );
}
