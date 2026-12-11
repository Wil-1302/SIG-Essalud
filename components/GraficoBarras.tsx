"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useId } from "react";
import { COLOR_ESTADO, COLORES, formatearNumero, type Estado } from "@/lib/indicadores";
import { useMovimientoReducido } from "@/lib/movimiento";
import { ESTILO_TOOLTIP, ETIQUETA_TOOLTIP } from "./graficos-estilo";

export interface DatoBarra {
  id: string;
  nombre: string;
  /** null = no aplica (no se dibuja la barra). */
  valor: number | null;
  /** Si se indica, la barra toma el color del semáforo. */
  estado?: Estado;
}

interface Props {
  titulo: string;
  subtitulo: string;
  datos: DatoBarra[];
  unidad: string;
  /** Nombre de la serie en el tooltip. */
  serie: string;
  decimales?: number;
  meta?: number;
  /** Umbral de alerta (línea roja punteada). */
  umbral?: number;
  /** id de la barra a resaltar con borde. */
  seleccionado?: string;
}

export default function GraficoBarras({
  titulo,
  subtitulo,
  datos,
  unidad,
  serie,
  decimales = 0,
  meta,
  umbral,
  seleccionado,
}: Props) {
  const noAplica = datos.filter((d) => d.valor === null).map((d) => d.nombre);
  // Metas y umbrales pueden tener más decimales que los valores (p. ej. 12.5 %).
  const referencia = (v: number) =>
    formatearNumero(v, Math.max(decimales, Math.min((String(v).split(".")[1] ?? "").length, 2)));

  const id = useId().replace(/:/g, "");
  const reducido = useMovimientoReducido();
  const grad = (e?: Estado) => `url(#barra-${id}-${e ?? "marca"})`;

  return (
    <section className="vidrio entrada p-5" aria-label={titulo}>
      <h2 className="text-base font-semibold text-white">{titulo}</h2>
      <p className="text-sm text-suave">{subtitulo}</p>

      <div className="mt-4 h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
            <defs>
              {(["verde", "ambar", "rojo", "na"] as const).map((e) => (
                <linearGradient key={e} id={`barra-${id}-${e}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR_ESTADO[e]} stopOpacity={0.95} />
                  <stop offset="100%" stopColor={COLOR_ESTADO[e]} stopOpacity={0.25} />
                </linearGradient>
              ))}
              <linearGradient id={`barra-${id}-marca`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORES.azul} stopOpacity={0.95} />
                <stop offset="100%" stopColor={COLORES.azulOscuro} stopOpacity={0.3} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={COLORES.rejilla} vertical={false} />
            <XAxis
              dataKey="nombre"
              tick={{ fontSize: 12, fill: COLORES.gris }}
              tickLine={false}
              axisLine={{ stroke: COLORES.rejilla }}
              interval={0}
            />
            <YAxis
              allowDecimals={decimales > 0}
              tick={{ fontSize: 12, fill: COLORES.gris }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => formatearNumero(Number(v), 0)}
            />
            <Tooltip
              cursor={{ fill: COLORES.azulClaro }}
              formatter={(v) => [
                `${formatearNumero(v == null ? null : Number(v), decimales)} ${unidad}`,
                serie,
              ]}
              contentStyle={ESTILO_TOOLTIP}
              labelStyle={ETIQUETA_TOOLTIP}
              itemStyle={{ color: COLORES.azul }}
            />
            {meta !== undefined && (
              <ReferenceLine
                y={meta}
                ifOverflow="extendDomain"
                stroke={COLORES.verde}
                strokeDasharray="6 4"
                label={{
                  value: `Meta ${referencia(meta)}`,
                  position: "insideTopRight",
                  fill: COLORES.verde,
                  fontSize: 12,
                }}
              />
            )}
            {umbral !== undefined && (
              <ReferenceLine
                y={umbral}
                ifOverflow="extendDomain"
                stroke={COLORES.rojo}
                strokeDasharray="2 4"
                label={{
                  value: `Alerta ${referencia(umbral)}`,
                  position: "insideBottomRight",
                  fill: COLORES.rojo,
                  fontSize: 12,
                }}
              />
            )}
            <Bar
              dataKey="valor"
              radius={[8, 8, 0, 0]}
              maxBarSize={64}
              isAnimationActive={!reducido}
              animationDuration={900}
            >
              {datos.map((d) => (
                <Cell
                  key={d.id}
                  fill={grad(d.estado)}
                  stroke={d.id === seleccionado ? "#ffffff" : undefined}
                  strokeOpacity={0.85}
                  strokeWidth={d.id === seleccionado ? 2 : 0}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {noAplica.length > 0 && (
        <p className="mt-2 text-xs text-suave">No aplica: {noAplica.join(", ")}.</p>
      )}
    </section>
  );
}
