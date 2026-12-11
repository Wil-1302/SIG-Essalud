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
import { COLOR_ESTADO, COLORES, formatearNumero, type Estado } from "@/lib/indicadores";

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

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-[#045a8f]">{titulo}</h2>
      <p className="text-sm text-[#5f7079]">{subtitulo}</p>

      <div className="mt-4 h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
            <CartesianGrid stroke="#e5e7eb" vertical={false} />
            <XAxis
              dataKey="nombre"
              tick={{ fontSize: 12, fill: COLORES.gris }}
              tickLine={false}
              interval={0}
            />
            <YAxis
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
              contentStyle={{ fontSize: 12, borderRadius: 6 }}
            />
            {meta !== undefined && (
              <ReferenceLine
                y={meta}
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
            <Bar dataKey="valor" radius={[4, 4, 0, 0]} maxBarSize={64}>
              {datos.map((d) => (
                <Cell
                  key={d.id}
                  fill={d.estado ? COLOR_ESTADO[d.estado] : COLORES.azul}
                  stroke={d.id === seleccionado ? COLORES.azulOscuro : undefined}
                  strokeWidth={d.id === seleccionado ? 3 : 0}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {noAplica.length > 0 && (
        <p className="mt-2 text-xs text-[#5f7079]">No aplica: {noAplica.join(", ")}.</p>
      )}
    </section>
  );
}
