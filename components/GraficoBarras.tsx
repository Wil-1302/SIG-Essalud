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
import { ESTABLECIMIENTOS, type EstablecimientoId, type Kpi } from "@/data/kpis";
import { COLOR_ESTADO, COLORES, evaluar, formatear, valorEn } from "@/lib/indicadores";

interface Props {
  kpi: Kpi;
  seleccionado: EstablecimientoId;
}

export default function GraficoBarras({ kpi, seleccionado }: Props) {
  const datos = ESTABLECIMIENTOS.map((e) => {
    const valor = valorEn(kpi, e.id);
    return { id: e.id, nombre: e.corto, valor, estado: evaluar(kpi, valor) };
  });
  const noAplica = datos.filter((d) => d.valor === null).map((d) => d.nombre);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-[#045a8f]">Comparación entre establecimientos</h2>
      <p className="text-sm text-[#5f7079]">
        {kpi.nombre} · último mes ({kpi.unidad}) · color según semáforo
      </p>

      <div className="mt-4 h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
            <CartesianGrid stroke="#e5e7eb" vertical={false} />
            <XAxis dataKey="nombre" tick={{ fontSize: 12, fill: COLORES.gris }} tickLine={false} />
            <YAxis tick={{ fontSize: 12, fill: COLORES.gris }} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: COLORES.azulClaro }}
              formatter={(v) => [`${formatear(kpi, v == null ? null : Number(v))} ${kpi.unidad}`, kpi.nombre]}
              contentStyle={{ fontSize: 12, borderRadius: 6 }}
            />
            <ReferenceLine
              y={kpi.meta}
              stroke={COLORES.verde}
              strokeDasharray="6 4"
              label={{ value: `Meta ${kpi.meta}`, position: "insideTopRight", fill: COLORES.verde, fontSize: 12 }}
            />
            {kpi.metaMax !== undefined && (
              <ReferenceLine y={kpi.metaMax} stroke={COLORES.verde} strokeDasharray="6 4" />
            )}
            <Bar dataKey="valor" radius={[4, 4, 0, 0]} maxBarSize={64}>
              {datos.map((d) => (
                <Cell
                  key={d.id}
                  fill={COLOR_ESTADO[d.estado]}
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
