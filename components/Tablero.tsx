"use client";

import { useState } from "react";
import {
  ESTABLECIMIENTOS,
  KPIS,
  NIVELES,
  type EstablecimientoId,
  type Nivel,
} from "@/data/kpis";
import { ETIQUETA_ESTADO, COLOR_ESTADO, evaluar, serieEn, valorEn, type Estado } from "@/lib/indicadores";
import Filtros from "./Filtros";
import KpiCard from "./KpiCard";
import GraficoLinea from "./GraficoLinea";
import GraficoBarras from "./GraficoBarras";

export default function Tablero() {
  const [nivel, setNivel] = useState<Nivel | "todos">("todos");
  const [establecimiento, setEstablecimiento] = useState<EstablecimientoId>("red");
  const [kpiId, setKpiId] = useState(KPIS[0].id);

  const visibles = nivel === "todos" ? KPIS : KPIS.filter((k) => k.nivel === nivel);
  // Si el KPI seleccionado queda oculto por el filtro, se toma el primero visible.
  const kpi = visibles.find((k) => k.id === kpiId) ?? visibles[0];
  const est = ESTABLECIMIENTOS.find((e) => e.id === establecimiento)!;

  const resumen = visibles.reduce<Record<Estado, number>>(
    (acc, k) => {
      acc[evaluar(k, valorEn(k, establecimiento))]++;
      return acc;
    },
    { verde: 0, ambar: 0, rojo: 0, na: 0 },
  );

  return (
    <div className="space-y-6">
      <Filtros
        nivel={nivel}
        establecimiento={establecimiento}
        onNivel={setNivel}
        onEstablecimiento={setEstablecimiento}
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#5f7079]">
        <span>
          <strong className="text-slate-800">{visibles.length}</strong> indicadores · {est.nombre}
        </span>
        {(["verde", "ambar", "rojo"] as const).map((e) => (
          <span key={e} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLOR_ESTADO[e] }} />
            {ETIQUETA_ESTADO[e]}: <strong className="text-slate-800">{resumen[e]}</strong>
          </span>
        ))}
        <span className="text-xs">Haga clic en una tarjeta para ver sus gráficos.</span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibles.map((k) => {
          const valor = valorEn(k, establecimiento);
          return (
            <KpiCard
              key={k.id}
              kpi={k}
              valor={valor}
              estado={evaluar(k, valor)}
              seleccionado={k.id === kpi.id}
              onSelect={() => setKpiId(k.id)}
            />
          );
        })}
      </div>

      <section className="rounded-lg border border-[#0093d0]/30 bg-[#e7f5fc] p-4 text-sm text-slate-700">
        <h2 className="font-semibold text-[#045a8f]">Ficha del indicador: {kpi.nombre}</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <dt className="inline font-medium">Fórmula: </dt>
            <dd className="inline">{kpi.formula}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Meta: </dt>
            <dd className="inline">{kpi.metaTexto}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Frecuencia: </dt>
            <dd className="inline">{kpi.frecuencia}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Nivel: </dt>
            <dd className="inline">{NIVELES.find((n) => n.id === kpi.nivel)?.nombre}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Fuente: </dt>
            <dd className="inline">
              {kpi.origen === "trabajo" ? "Valor del trabajo académico" : "Dato simulado"}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GraficoLinea kpi={kpi} serie={serieEn(kpi, establecimiento)} establecimiento={est.corto} />
        <GraficoBarras kpi={kpi} seleccionado={establecimiento} />
      </div>
    </div>
  );
}
