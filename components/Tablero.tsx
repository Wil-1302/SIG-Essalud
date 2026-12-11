"use client";

import { useState } from "react";
import { NIVELES } from "@/data/kpis";
import { serieDe, valorActualDe, type DatosIndicadores } from "@/lib/datos";
import {
  COLOR_ESTADO,
  ETIQUETA_ESTADO,
  etiquetaMes,
  evaluar,
  formatear,
  metaTexto,
  nombreMes,
  umbralTexto,
  type Estado,
} from "@/lib/indicadores";
import type { Nivel } from "@/lib/tipos";
import Filtros from "./Filtros";
import KpiCard from "./KpiCard";
import GraficoLinea from "./GraficoLinea";
import GraficoBarras from "./GraficoBarras";

const ORIGEN: Record<string, string> = {
  trabajo: "Valor del trabajo académico",
  simulado: "Dato simulado",
  manual: "Registro manual",
  importado: "Importado",
};

interface Props {
  datos: DatosIndicadores;
  /** Si el usuario solo ve un establecimiento (rol operativo), su nombre. */
  restringidoA?: string | null;
}

export default function Tablero({ datos, restringidoA }: Props) {
  const { indicadores, establecimientos, periodos } = datos;
  const [nivel, setNivel] = useState<Nivel | "todos">("todos");
  const [establecimiento, setEstablecimiento] = useState(
    establecimientos.find((e) => e.id === "red")?.id ?? establecimientos[0]?.id ?? "",
  );
  const [codigo, setCodigo] = useState(indicadores[0]?.codigo ?? "");

  if (indicadores.length === 0 || establecimientos.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#0093d0]/50 bg-[#e7f5fc] p-10 text-center">
        <p className="text-lg font-semibold text-[#045a8f]">No hay mediciones disponibles</p>
        <p className="mt-1 text-sm text-[#5f7079]">
          {restringidoA === null
            ? "Su usuario no tiene un establecimiento asignado. Pida al administrador que se lo asigne."
            : "Todavía no hay datos registrados que usted pueda ver."}
        </p>
      </div>
    );
  }

  const visibles =
    nivel === "todos" ? indicadores : indicadores.filter((k) => k.nivel === nivel);
  // Si el indicador seleccionado queda oculto por el filtro, se toma el primero visible.
  const ind = visibles.find((k) => k.codigo === codigo) ?? visibles[0];
  const est = establecimientos.find((e) => e.id === establecimiento) ?? establecimientos[0];
  const ultimo = periodos.at(-1)!;
  const valor = (c: string, e: string) => valorActualDe(datos, c, e);

  const resumen = visibles.reduce<Record<Estado, number>>(
    (acc, k) => {
      acc[evaluar(k, valor(k.codigo, est.id))]++;
      return acc;
    },
    { verde: 0, ambar: 0, rojo: 0, na: 0 },
  );

  return (
    <div className="space-y-6">
      <Filtros
        segmento={{
          etiqueta: "Nivel gerencial",
          opciones: [{ id: "todos" as const, nombre: "Todos" }, ...NIVELES],
          valor: nivel,
          onChange: setNivel,
        }}
        selector={{
          etiqueta: "Establecimiento",
          opciones: establecimientos,
          valor: est.id,
          onChange: setEstablecimiento,
        }}
      />

      {restringidoA && (
        <p className="text-xs text-[#5f7079]">
          Su perfil operativo solo tiene acceso a los datos de {restringidoA}.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#5f7079]">
        <span>
          <strong className="text-slate-800">{visibles.length}</strong> indicadores · {est.nombre} ·{" "}
          {nombreMes(ultimo)}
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
          const v = valor(k.codigo, est.id);
          return (
            <KpiCard
              key={k.codigo}
              titulo={k.nombre}
              valor={formatear(k, v)}
              unidad={k.unidad}
              meta={metaTexto(k)}
              detalle={k.frecuencia}
              estado={evaluar(k, v)}
              seleccionado={k.codigo === ind.codigo}
              onSelect={() => setCodigo(k.codigo)}
            />
          );
        })}
      </div>

      <section className="rounded-lg border border-[#0093d0]/30 bg-[#e7f5fc] p-4 text-sm text-slate-700">
        <h2 className="font-semibold text-[#045a8f]">Ficha del indicador: {ind.nombre}</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <dt className="inline font-medium">Fórmula: </dt>
            <dd className="inline">{ind.formula}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Meta: </dt>
            <dd className="inline">
              {metaTexto(ind)} ({umbralTexto(ind)})
            </dd>
          </div>
          <div>
            <dt className="inline font-medium">Frecuencia: </dt>
            <dd className="inline">{ind.frecuencia}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Nivel: </dt>
            <dd className="inline">{NIVELES.find((n) => n.id === ind.nivel)?.nombre}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Fuente del último valor: </dt>
            <dd className="inline">
              {ORIGEN[datos.origenActual[ind.codigo]?.[est.id] ?? ""] ?? "Sin dato"}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GraficoLinea
          indicador={ind}
          meses={periodos.map(etiquetaMes)}
          serie={serieDe(datos, ind.codigo, est.id)}
          establecimiento={est.corto}
          mensajeNoAplica="No hay mediciones de este indicador en el establecimiento seleccionado."
        />
        <GraficoBarras
          titulo="Comparación entre establecimientos"
          subtitulo={`${ind.nombre} · ${nombreMes(ultimo)} (${ind.unidad}) · color según semáforo`}
          serie={ind.nombre}
          unidad={ind.unidad}
          decimales={ind.decimales}
          meta={ind.meta}
          umbral={ind.umbralAlerta}
          seleccionado={est.id}
          datos={establecimientos.map((e) => {
            const v = valor(ind.codigo, e.id);
            return { id: e.id, nombre: e.corto, valor: v, estado: evaluar(ind, v) };
          })}
        />
      </div>
    </div>
  );
}
