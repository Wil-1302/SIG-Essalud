"use client";

import { useState } from "react";
import { consolidarServicios, sumarResumenes, type ResumenServicio } from "@/lib/calculos";
import { serieDe, type DatosIndicadores } from "@/lib/datos";
import {
  CLASE_PASTILLA,
  ETIQUETA_ESTADO,
  etiquetaMes,
  evaluar,
  formatear,
  formatearNumero,
  metaTexto,
  nombreMes,
} from "@/lib/indicadores";
import type { Establecimiento, Indicador } from "@/lib/tipos";
import Filtros from "./Filtros";
import KpiCard from "./KpiCard";
import { GraficoBarras, GraficoLinea } from "./GraficosDiferidos";
import { Vacio } from "./ui/Estados";

interface Props {
  /** Establecimientos que el usuario puede ver (la Red primero si corresponde). */
  establecimientos: Establecimiento[];
  /** Resumen del mes por establecimiento y servicio (de camas_registro). */
  servicios: ResumenServicio[];
  periodo: string | null;
  ocupacion: Indicador;
  estancia: Indicador;
  indicadores: DatosIndicadores;
  puedeCargar: boolean;
}

export default function Hospitalizacion(props: Props) {
  const { establecimientos, servicios, periodo, ocupacion: KPI_OCUPACION, estancia: KPI_ESTANCIA } = props;
  const [sede, setSede] = useState(establecimientos[0]?.id ?? "");
  const est = establecimientos.find((e) => e.id === sede) ?? establecimientos[0];

  const encabezado = (
    <div>
      <h1 className="text-2xl font-semibold text-white sm:text-3xl">Hospitalización</h1>
      <p className="text-sm text-suave">
        Uso de camas y estancia por servicio
        {periodo && ` · ${nombreMes(periodo)}`}
        {est && ` · ${est.nombre}`}
      </p>
    </div>
  );

  if (!periodo || !est)
    return (
      <div className="space-y-6">
        {encabezado}
        <Vacio titulo="Todavía no hay registros de camas" enlaceCarga={props.puedeCargar}>
          Los datos de hospitalización provienen del Gestor de Camas.
          {props.puedeCargar ? " Cárguelos desde el módulo de datos." : " Consulte al responsable de datos."}
        </Vacio>
      </div>
    );

  const filas = sede === "red" ? consolidarServicios(servicios) : servicios.filter((s) => s.establecimientoId === sede);
  const total = sumarResumenes(filas, sede, "Total");
  const conDatos = filas.length > 0;

  return (
    <div className="space-y-6">
      {encabezado}

      <Filtros
        selector={{
          etiqueta: "Establecimiento",
          opciones: establecimientos.map((e) => ({ id: e.id, nombre: e.nombre })),
          valor: est.id,
          onChange: setSede,
        }}
      />

      {!conDatos ? (
        <Vacio titulo="Este establecimiento no tiene registros de hospitalización">
          {sede === "cap-postas"
            ? "Los CAP y postas médicas brindan atención ambulatoria; los pacientes que requieren internamiento se refieren al Hospital II Pasco o al Hospital I Oxapampa."
            : `No hay registros de camas en ${nombreMes(periodo)}.`}
        </Vacio>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              titulo={KPI_OCUPACION.nombre}
              valor={formatear(KPI_OCUPACION, total.pct)}
              numero={total.pct}
              decimales={KPI_OCUPACION.decimales}
              unidad={KPI_OCUPACION.unidad}
              meta={metaTexto(KPI_OCUPACION)}
              estado={evaluar(KPI_OCUPACION, total.pct)}
              detalle="Camas ocupadas / camas del mes"
            />
            <KpiCard
              titulo={KPI_ESTANCIA.nombre}
              valor={formatear(KPI_ESTANCIA, total.estancia)}
              numero={total.estancia}
              decimales={KPI_ESTANCIA.decimales}
              indice={1}
              unidad={KPI_ESTANCIA.unidad}
              meta={metaTexto(KPI_ESTANCIA)}
              estado={evaluar(KPI_ESTANCIA, total.estancia)}
              detalle="Días de estancia / egresos"
            />
            <KpiCard
              titulo="Camas disponibles"
              valor={formatearNumero(total.disponibles)}
              numero={total.disponibles}
              indice={2}
              unidad="camas"
              detalle={`de ${formatearNumero(total.camas)} camas · último registro`}
            />
            <KpiCard
              titulo="Ingresos / egresos del mes"
              valor={`${formatearNumero(total.ingresos)} / ${formatearNumero(total.egresos)}`}
              detalle="pacientes"
              indice={3}
            />
          </div>

          <section className="vidrio entrada overflow-hidden" aria-labelledby="titulo-camas">
            <div className="p-5">
              <h2 id="titulo-camas" className="text-base font-semibold text-white">Camas por servicio</h2>
              <p className="text-sm text-suave">
                Ocupadas = promedio diario del mes · semáforo según meta de ocupación (
                {metaTexto(KPI_OCUPACION)})
              </p>
            </div>
            <div className="tabla-contenedor rounded-none">
              <table className="tabla min-w-[640px]">
                <thead>
                  <tr>
                    <th scope="col">Servicio</th>
                    <th scope="col" style={{ textAlign: "right" }}>Camas</th>
                    <th scope="col" style={{ textAlign: "right" }}>Ocupadas (prom.)</th>
                    <th scope="col" style={{ textAlign: "right" }}>% ocupación</th>
                    <th scope="col" style={{ textAlign: "right" }}>Egresos</th>
                    <th scope="col" style={{ textAlign: "right" }}>Estancia prom. (días)</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {filas.map((s) => {
                    const estado = evaluar(KPI_OCUPACION, s.pct);
                    return (
                      <tr key={s.servicio}>
                        <td className="font-medium text-white">{s.servicio}</td>
                        <td className="text-right">{formatearNumero(s.camas)}</td>
                        <td className="text-right">{formatearNumero(s.ocupadasProm, 1)}</td>
                        <td className="text-right">
                          <span className={CLASE_PASTILLA[estado]} title={ETIQUETA_ESTADO[estado]}>
                            {formatearNumero(s.pct, 1)} %
                            <span className="sr-only"> ({ETIQUETA_ESTADO[estado]})</span>
                          </span>
                        </td>
                        <td className="text-right">{formatearNumero(s.egresos)}</td>
                        <td className="text-right">{formatearNumero(s.estancia, 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="font-semibold tabular-nums text-white [&_td]:border-t [&_td]:border-white/15 [&_td]:px-3 [&_td]:py-2.5">
                  <tr>
                    <td>Total</td>
                    <td className="text-right">{formatearNumero(total.camas)}</td>
                    <td className="text-right">{formatearNumero(total.ocupadasProm, 1)}</td>
                    <td className="text-right">{formatearNumero(total.pct, 1)} %</td>
                    <td className="text-right">{formatearNumero(total.egresos)}</td>
                    <td className="text-right">{formatearNumero(total.estancia, 1)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <GraficoLinea
              indicador={KPI_OCUPACION}
              meses={props.indicadores.periodos.map(etiquetaMes)}
              serie={serieDe(props.indicadores, KPI_OCUPACION.codigo, est.id)}
              establecimiento={est.corto}
              titulo="Ocupación de camas – últimos 12 meses"
            />
            <GraficoBarras
              titulo="Estancia promedio por servicio"
              subtitulo={`${est.corto} · ${nombreMes(periodo)} (días)`}
              serie="Estancia promedio"
              unidad="días"
              decimales={1}
              datos={filas.map((s) => ({
                id: s.servicio,
                nombre: s.servicio === "Gineco-obstetricia" ? "Gineco-obst." : s.servicio,
                valor: s.estancia,
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}
