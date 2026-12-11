"use client";

import { useState } from "react";
import { ESTABLECIMIENTOS, KPIS, MESES, type EstablecimientoId } from "@/data/kpis";
import { HOSPITALIZACION, esHospital } from "@/data/hospitalizacion";
import { KPI_OCUPACION, serviciosDe } from "@/lib/hospitalizacion";
import {
  CLASE_PASTILLA,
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
import { GraficoBarras, GraficoLinea } from "./GraficosDiferidos";
import { Vacio } from "./ui/Estados";
import { IconoInfo } from "./ui/Iconos";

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
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Hospitalización</h1>
        <p className="text-sm text-suave">
          Uso de camas y estancia por servicio · Noviembre 2026 · {est.nombre}
        </p>
      </div>

      <p className="vidrio flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-suave">
        <IconoInfo className="h-4 w-4 shrink-0 text-marca-celeste" />
        Los datos de esta página son locales (demostrativos) y se conectarán a la base de datos
        en el siguiente paso.
      </p>

      <Filtros
        selector={{ etiqueta: "Establecimiento", opciones: OPCIONES, valor: sede, onChange: setSede }}
      />

      {esHospital(sede) ? (
        <ContenidoHospital sede={sede} corto={est.corto} />
      ) : (
        <Vacio titulo="Este establecimiento no tiene hospitalización">
          Los CAP y postas médicas brindan atención ambulatoria; los pacientes que requieren
          internamiento se refieren al Hospital II Pasco o al Hospital I Oxapampa.
        </Vacio>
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          titulo={KPI_OCUPACION.nombre}
          valor={formatear(KPI_OCUPACION, ocupacion)}
          numero={ocupacion}
          decimales={KPI_OCUPACION.decimales}
          unidad={KPI_OCUPACION.unidad}
          meta={metaTexto(KPI_OCUPACION)}
          estado={evaluar(KPI_OCUPACION, ocupacion)}
          detalle="Promedio del mes"
        />
        <KpiCard
          titulo={KPI_ESTANCIA.nombre}
          valor={formatear(KPI_ESTANCIA, estancia)}
          numero={estancia}
          decimales={KPI_ESTANCIA.decimales}
          indice={1}
          unidad={KPI_ESTANCIA.unidad}
          meta={metaTexto(KPI_ESTANCIA)}
          estado={evaluar(KPI_ESTANCIA, estancia)}
          detalle="Promedio del mes"
        />
        <KpiCard
          titulo="Camas disponibles hoy"
          valor={formatearNumero(datos.camasDisponiblesHoy)}
          numero={datos.camasDisponiblesHoy}
          indice={2}
          unidad="camas"
          detalle={`de ${formatearNumero(totalCamas)} camas`}
        />
        <KpiCard
          titulo="Ingresos / egresos del mes"
          valor={`${formatearNumero(datos.ingresosMes)} / ${formatearNumero(datos.egresosMes)}`}
          detalle="pacientes"
          indice={3}
        />
      </div>

      <section className="vidrio entrada overflow-hidden" aria-labelledby="titulo-camas">
        <div className="p-5">
          <h2 id="titulo-camas" className="text-base font-semibold text-white">Camas por servicio</h2>
          <p className="text-sm text-suave">
            Camas ocupadas = promedio diario del mes · semáforo según meta de ocupación (
            {metaTexto(KPI_OCUPACION)})
          </p>
        </div>
        <div className="tabla-contenedor rounded-none">
          <table className="tabla min-w-[560px]">
            <thead>
              <tr>
                <th scope="col">Servicio</th>
                <th scope="col" style={{ textAlign: "right" }}>Camas totales</th>
                <th scope="col" style={{ textAlign: "right" }}>Ocupadas</th>
                <th scope="col" style={{ textAlign: "right" }}>% ocupación</th>
                <th scope="col" style={{ textAlign: "right" }}>Estancia prom. (días)</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {servicios.map((s) => (
                <tr key={s.nombre}>
                  <td className="font-medium text-white">{s.nombre}</td>
                  {s.camasTotales === 0 ? (
                    <td colSpan={4} className="text-right text-suave">
                      Sin servicio en este establecimiento
                    </td>
                  ) : (
                    <>
                      <td className="text-right">{formatearNumero(s.camasTotales)}</td>
                      <td className="text-right">{formatearNumero(s.camasOcupadas)}</td>
                      <td className="text-right">
                        <span className={CLASE_PASTILLA[s.estado]} title={ETIQUETA_ESTADO[s.estado]}>
                          {formatearNumero(s.pct, 1)} %
                          <span className="sr-only"> ({ETIQUETA_ESTADO[s.estado]})</span>
                        </span>
                      </td>
                      <td className="text-right">
                        {formatearNumero(s.estanciaPromedio, 1)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot className="font-semibold tabular-nums text-white [&_td]:border-t [&_td]:border-white/15 [&_td]:px-3 [&_td]:py-2.5">
              <tr>
                <td>Total</td>
                <td className="text-right">{formatearNumero(totalCamas)}</td>
                <td className="text-right">{formatearNumero(totalOcupadas)}</td>
                <td className="text-right">{formatearNumero(pctTotal, 1)} %</td>
                <td className="text-right">{formatear(KPI_ESTANCIA, estancia)}</td>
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
