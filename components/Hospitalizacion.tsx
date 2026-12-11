"use client";

import { useState } from "react";
import { ESTABLECIMIENTOS, KPIS, MESES, type EstablecimientoId } from "@/data/kpis";
import { HOSPITALIZACION, esHospital } from "@/data/hospitalizacion";
import { KPI_OCUPACION, serviciosDe } from "@/lib/hospitalizacion";
import {
  COLOR_ESTADO,
  ETIQUETA_ESTADO,
  evaluar,
  formatear,
  formatearNumero,
  kpiPorId,
  metaTexto,
  serieEn,
  valorEn,
} from "@/lib/indicadores";
import Filtros from "./Filtros";
import KpiCard from "./KpiCard";
import GraficoLinea from "./GraficoLinea";
import GraficoBarras from "./GraficoBarras";

type Sede = Exclude<EstablecimientoId, "red">;

const KPI_ESTANCIA = kpiPorId(KPIS, "estancia");

// Se incluyen las CAP/postas solo para mostrar que no tienen hospitalización.
const OPCIONES = ESTABLECIMIENTOS.filter((e) => e.id !== "red").map((e) => ({
  id: e.id as Sede,
  nombre: e.id === "cap-postas" ? `${e.nombre} (sin hospitalización)` : e.nombre,
}));

export default function Hospitalizacion() {
  const [sede, setSede] = useState<Sede>("h2-pasco");
  const est = ESTABLECIMIENTOS.find((e) => e.id === sede)!;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#045a8f]">Hospitalización</h1>
        <p className="text-sm text-[#5f7079]">
          Uso de camas y estancia por servicio · Noviembre 2026 · {est.nombre}
        </p>
      </div>

      <p className="rounded-md border border-[#0093d0]/30 bg-[#e7f5fc] px-3 py-2 text-sm text-[#045a8f]">
        ℹ Los datos de esta página son locales (demostrativos) y se conectarán a la base de
        datos en el siguiente paso.
      </p>

      <Filtros
        selector={{ etiqueta: "Establecimiento", opciones: OPCIONES, valor: sede, onChange: setSede }}
      />

      {esHospital(sede) ? (
        <ContenidoHospital sede={sede} corto={est.corto} />
      ) : (
        <div className="rounded-lg border border-dashed border-[#0093d0]/50 bg-[#e7f5fc] p-10 text-center text-[#045a8f]">
          <p className="text-lg font-semibold">Este establecimiento no tiene hospitalización</p>
          <p className="mt-1 text-sm text-[#5f7079]">
            Los CAP y postas médicas brindan atención ambulatoria; los pacientes que requieren
            internamiento se refieren al Hospital II Pasco o al Hospital I Oxapampa.
          </p>
        </div>
      )}
    </div>
  );
}

function ContenidoHospital({ sede, corto }: { sede: keyof typeof HOSPITALIZACION; corto: string }) {
  const datos = HOSPITALIZACION[sede];
  const ocupacion = valorEn(KPI_OCUPACION, sede);
  const estancia = valorEn(KPI_ESTANCIA, sede);

  const servicios = serviciosDe(sede);
  const totalCamas = servicios.reduce((a, s) => a + s.camasTotales, 0);
  const totalOcupadas = servicios.reduce((a, s) => a + s.camasOcupadas, 0);
  const pctTotal = (totalOcupadas / totalCamas) * 100;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          titulo={KPI_OCUPACION.nombre}
          valor={formatear(KPI_OCUPACION, ocupacion)}
          unidad={KPI_OCUPACION.unidad}
          meta={metaTexto(KPI_OCUPACION)}
          estado={evaluar(KPI_OCUPACION, ocupacion)}
          detalle="Promedio del mes"
        />
        <KpiCard
          titulo={KPI_ESTANCIA.nombre}
          valor={formatear(KPI_ESTANCIA, estancia)}
          unidad={KPI_ESTANCIA.unidad}
          meta={metaTexto(KPI_ESTANCIA)}
          estado={evaluar(KPI_ESTANCIA, estancia)}
          detalle="Promedio del mes"
        />
        <KpiCard
          titulo="Camas disponibles hoy"
          valor={formatearNumero(datos.camasDisponiblesHoy)}
          unidad="camas"
          detalle={`de ${formatearNumero(totalCamas)} camas`}
        />
        <KpiCard
          titulo="Ingresos / egresos del mes"
          valor={`${formatearNumero(datos.ingresosMes)} / ${formatearNumero(datos.egresosMes)}`}
          detalle="pacientes"
        />
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="p-4">
          <h2 className="text-base font-semibold text-[#045a8f]">Camas por servicio</h2>
          <p className="text-sm text-[#5f7079]">
            Camas ocupadas = promedio diario del mes · semáforo según meta de ocupación (
            {metaTexto(KPI_OCUPACION)})
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-[#e7f5fc] text-left text-xs uppercase tracking-wide text-[#045a8f]">
              <tr>
                <th className="px-4 py-2 font-semibold">Servicio</th>
                <th className="px-4 py-2 text-right font-semibold">Camas totales</th>
                <th className="px-4 py-2 text-right font-semibold">Ocupadas</th>
                <th className="px-4 py-2 text-right font-semibold">% ocupación</th>
                <th className="px-4 py-2 text-right font-semibold">Estancia prom. (días)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {servicios.map((s) => (
                <tr key={s.nombre}>
                  <td className="px-4 py-2 font-medium text-slate-800">{s.nombre}</td>
                  {s.camasTotales === 0 ? (
                    <td colSpan={4} className="px-4 py-2 text-right text-[#5f7079]">
                      Sin servicio en este establecimiento
                    </td>
                  ) : (
                    <>
                      <td className="px-4 py-2 text-right">{formatearNumero(s.camasTotales)}</td>
                      <td className="px-4 py-2 text-right">{formatearNumero(s.camasOcupadas)}</td>
                      <td className="px-4 py-2 text-right">
                        <span
                          className="inline-flex items-center gap-2"
                          title={ETIQUETA_ESTADO[s.estado]}
                        >
                          {formatearNumero(s.pct, 1)} %
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: COLOR_ESTADO[s.estado] }}
                            aria-label={ETIQUETA_ESTADO[s.estado]}
                          />
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {formatearNumero(s.estanciaPromedio, 1)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 font-semibold tabular-nums">
              <tr>
                <td className="px-4 py-2">Total</td>
                <td className="px-4 py-2 text-right">{formatearNumero(totalCamas)}</td>
                <td className="px-4 py-2 text-right">{formatearNumero(totalOcupadas)}</td>
                <td className="px-4 py-2 text-right">{formatearNumero(pctTotal, 1)} %</td>
                <td className="px-4 py-2 text-right">{formatear(KPI_ESTANCIA, estancia)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GraficoLinea
          indicador={KPI_OCUPACION}
          meses={MESES}
          serie={serieEn(KPI_OCUPACION, sede)}
          establecimiento={corto}
          titulo="Ocupación de camas – últimos 12 meses"
        />
        <GraficoBarras
          titulo="Estancia promedio por servicio"
          subtitulo={`${corto} · noviembre 2026 (días)`}
          serie="Estancia promedio"
          unidad="días"
          decimales={1}
          datos={servicios.map((s) => ({
            id: s.nombre,
            nombre: s.nombre === "Gineco-obstetricia" ? "Gineco-obst." : s.nombre,
            valor: s.estanciaPromedio,
          }))}
        />
      </div>
    </>
  );
}
