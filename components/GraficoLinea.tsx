"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MESES, type Kpi } from "@/data/kpis";
import { COLORES, formatear } from "@/lib/indicadores";

interface Props {
  kpi: Kpi;
  serie: number[] | null;
  establecimiento: string;
  titulo?: string;
  /** Mensaje cuando la serie es null. */
  mensajeNoAplica?: string;
}

export default function GraficoLinea({
  kpi,
  serie,
  establecimiento,
  titulo = "Evolución mensual",
  mensajeNoAplica = "Este indicador no aplica al establecimiento seleccionado.",
}: Props) {
  const datos = serie ? MESES.map((mes, i) => ({ mes, valor: serie[i] })) : [];

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-[#045a8f]">{titulo}</h2>
      <p className="text-sm text-[#5f7079]">
        {kpi.nombre} · {establecimiento} ({kpi.unidad})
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
              {kpi.sentido === "rango" && kpi.metaMax !== undefined ? (
                <ReferenceArea
                  y1={kpi.meta}
                  y2={kpi.metaMax}
                  fill={COLORES.verde}
                  fillOpacity={0.08}
                  stroke={COLORES.verde}
                  strokeDasharray="4 4"
                  label={{ value: "Rango meta", position: "insideTopRight", fill: COLORES.verde, fontSize: 12 }}
                />
              ) : (
                <ReferenceLine
                  y={kpi.meta}
                  stroke={COLORES.verde}
                  strokeDasharray="6 4"
                  label={{ value: `Meta ${formatear(kpi, kpi.meta)}`, position: "insideTopRight", fill: COLORES.verde, fontSize: 12 }}
                />
              )}
              <Tooltip
                formatter={(v) => [`${formatear(kpi, Number(v))} ${kpi.unidad}`, kpi.nombre]}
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
          <div className="flex h-full items-center justify-center rounded-md bg-[#e7f5fc] text-sm text-[#5f7079]">
            {mensajeNoAplica}
          </div>
        )}
      </div>
    </section>
  );
}
