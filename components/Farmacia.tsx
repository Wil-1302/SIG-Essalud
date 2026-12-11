"use client";

import { useState } from "react";
import {
  SEVERIDAD_STOCK,
  consolidarStock,
  disponibilidadDe,
  type EstadoStock,
  type FilaStock,
} from "@/lib/calculos";
import { serieDe, type DatosIndicadores } from "@/lib/datos";
import {
  CLASE_PASTILLA,
  etiquetaMes,
  evaluar,
  formatear,
  formatearNumero,
  metaTexto,
  nombreMes,
  type Estado,
} from "@/lib/indicadores";
import type { Establecimiento, Indicador } from "@/lib/tipos";
import Filtros from "./Filtros";
import KpiCard from "./KpiCard";
import { GraficoBarras, GraficoLinea } from "./GraficosDiferidos";
import { Vacio } from "./ui/Estados";

const SEMAFORO_STOCK: Record<EstadoStock, Estado> = { Normal: "verde", Alerta: "ambar", Quiebre: "rojo" };

type Columna = "nombre" | "stock" | "minimo" | "consumo" | "cobertura" | "estado";

const COLUMNAS: { id: Columna; nombre: string; numerica: boolean }[] = [
  { id: "nombre", nombre: "Medicamento", numerica: false },
  { id: "stock", nombre: "Stock actual", numerica: true },
  { id: "minimo", nombre: "Stock mínimo", numerica: true },
  { id: "consumo", nombre: "Consumo mensual", numerica: true },
  { id: "cobertura", nombre: "Cobertura (meses)", numerica: true },
  { id: "estado", nombre: "Estado", numerica: false },
];

function comparar(a: FilaStock, b: FilaStock, col: Columna): number {
  if (col === "estado") return SEVERIDAD_STOCK[a.estado] - SEVERIDAD_STOCK[b.estado];
  if (col === "nombre") return a.medicamento.nombre.localeCompare(b.medicamento.nombre, "es");
  return (a[col] ?? -1) - (b[col] ?? -1);
}

interface Props {
  establecimientos: Establecimiento[];
  /** Último stock de cada medicamento por establecimiento (sin la Red). */
  filas: FilaStock[];
  periodo: string | null;
  disponibilidad: Indicador;
  indicadores: DatosIndicadores;
  puedeCargar: boolean;
}

export default function Farmacia(props: Props) {
  const { establecimientos, periodo, disponibilidad: KPI } = props;
  const [sede, setSede] = useState(establecimientos[0]?.id ?? "");
  const [filtro, setFiltro] = useState<EstadoStock | "todos">("todos");
  const [orden, setOrden] = useState<{ col: Columna; asc: boolean }>({ col: "estado", asc: false });
  const est = establecimientos.find((e) => e.id === sede) ?? establecimientos[0];

  const encabezado = (
    <div>
      <h1 className="text-2xl font-semibold text-white sm:text-3xl">Farmacia</h1>
      <p className="text-sm text-suave">
        Abastecimiento de medicamentos
        {periodo && ` · ${nombreMes(periodo)}`}
        {est && ` · ${est.nombre}`}
      </p>
    </div>
  );

  if (!periodo || !est || props.filas.length === 0)
    return (
      <div className="space-y-6">
        {encabezado}
        <Vacio titulo="Todavía no hay registros de stock" enlaceCarga={props.puedeCargar}>
          Los datos de farmacia provienen de SAP.
          {props.puedeCargar ? " Cárguelos desde el módulo de datos." : " Consulte al responsable de datos."}
        </Vacio>
      </div>
    );

  // Filas por establecimiento (KPI y barras) y filas de la tabla (la Red se consolida).
  const propias = sede === "red" ? props.filas : props.filas.filter((f) => f.establecimientoId === sede);
  const filas = sede === "red" ? consolidarStock(props.filas) : propias;
  const disp = disponibilidadDe(propias);
  const cuenta = (fs: FilaStock[], e: EstadoStock) => fs.filter((f) => f.estado === e).length;
  const quiebres = cuenta(propias, "Quiebre");
  const bajoMinimo = cuenta(propias, "Alerta");
  const coberturas = filas
    .map((f) => f.cobertura)
    .filter((c): c is number => c !== null)
    .sort((a, b) => a - b);
  const mediana = coberturas.length ? coberturas[Math.floor((coberturas.length - 1) / 2)] : null;
  const vitales = propias.filter((f) => f.medicamento.esencial).length;

  const conteo = { Normal: cuenta(filas, "Normal"), Alerta: cuenta(filas, "Alerta"), Quiebre: cuenta(filas, "Quiebre") };
  const visibles = filas
    .filter((f) => filtro === "todos" || f.estado === filtro)
    .sort((a, b) => {
      const r = comparar(a, b, orden.col) || a.medicamento.nombre.localeCompare(b.medicamento.nombre, "es");
      return orden.asc ? r : -r;
    });
  const ordenarPor = (col: Columna) => setOrden((o) => ({ col, asc: o.col === col ? !o.asc : col === "nombre" }));

  const sedes = establecimientos.filter((e) => e.id !== "red");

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          titulo={KPI.nombre}
          valor={formatear(KPI, disp)}
          numero={disp}
          decimales={KPI.decimales}
          unidad={KPI.unidad}
          meta={metaTexto(KPI)}
          estado={evaluar(KPI, disp)}
          detalle="Ítems vitales con stock > 0"
        />
        <KpiCard
          titulo="Quiebres de stock"
          valor={formatearNumero(quiebres)}
          numero={quiebres}
          indice={1}
          unidad="ítems"
          detalle={`de ${formatearNumero(vitales)} registros de ítems vitales`}
        />
        <KpiCard
          titulo="Productos bajo el mínimo"
          valor={formatearNumero(bajoMinimo)}
          numero={bajoMinimo}
          indice={2}
          unidad="ítems"
          detalle="Stock por debajo del mínimo"
        />
        <KpiCard
          titulo="Cobertura mediana"
          valor={formatearNumero(mediana, 1)}
          numero={mediana}
          decimales={1}
          indice={3}
          unidad="meses"
          detalle="Stock / consumo mensual"
        />
      </div>

      <section className="space-y-3">
        <Filtros
          segmento={{
            etiqueta: "Filtrar medicamentos por estado",
            opciones: [
              { id: "todos" as const, nombre: `Todos (${filas.length})` },
              { id: "Normal" as const, nombre: `Normal (${conteo.Normal})` },
              { id: "Alerta" as const, nombre: `Alerta (${conteo.Alerta})` },
              { id: "Quiebre" as const, nombre: `Quiebre (${conteo.Quiebre})` },
            ],
            valor: filtro,
            onChange: setFiltro,
          }}
        />

        <div className="vidrio entrada overflow-hidden">
          <div className="p-5">
            <h2 id="titulo-medicamentos" className="text-base font-semibold text-white">Medicamentos</h2>
            <p className="text-sm text-suave">
              Último corte de stock del mes
              {sede === "red" && " · Red: suma de los establecimientos"} · Haga clic en un
              encabezado para ordenar
            </p>
          </div>
          <div className="tabla-contenedor rounded-none">
            <table className="tabla min-w-[720px]" aria-labelledby="titulo-medicamentos">
              <thead>
                <tr>
                  {COLUMNAS.map((c) => {
                    const activa = orden.col === c.id;
                    return (
                      <th
                        key={c.id}
                        scope="col"
                        aria-sort={activa ? (orden.asc ? "ascending" : "descending") : "none"}
                        style={{ textAlign: c.numerica ? "right" : "left" }}
                      >
                        <button
                          type="button"
                          onClick={() => ordenarPor(c.id)}
                          className={`inline-flex items-center gap-1 rounded uppercase transition-colors hover:text-white ${
                            c.numerica ? "flex-row-reverse" : ""
                          }`}
                        >
                          {c.nombre}
                          <span aria-hidden className={activa ? "text-marca-celeste" : "opacity-30"}>
                            {activa && orden.asc ? "▲" : "▼"}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {visibles.map((f) => (
                  <tr key={`${f.establecimientoId}-${f.medicamento.id}`}>
                    <td>
                      <span className="font-medium text-white">{f.medicamento.nombre}</span>
                      <span className="block text-xs text-suave">
                        {f.medicamento.codigo} · {f.medicamento.presentacion}
                      </span>
                    </td>
                    <td className="text-right">{formatearNumero(f.stock)}</td>
                    <td className="text-right">{formatearNumero(f.minimo)}</td>
                    <td className="text-right">{formatearNumero(f.consumo)}</td>
                    <td className="text-right">{formatearNumero(f.cobertura, 1)}</td>
                    <td>
                      <span className={CLASE_PASTILLA[SEMAFORO_STOCK[f.estado]]}>{f.estado}</span>
                    </td>
                  </tr>
                ))}
                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNAS.length} className="py-10 text-center text-suave">
                      No hay medicamentos con este estado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GraficoLinea
          indicador={KPI}
          meses={props.indicadores.periodos.map(etiquetaMes)}
          serie={serieDe(props.indicadores, KPI.codigo, est.id)}
          establecimiento={est.corto}
          titulo="Disponibilidad – últimos 12 meses"
        />
        <GraficoBarras
          titulo="Quiebres de stock por establecimiento"
          subtitulo={`Ítems sin stock · ${nombreMes(periodo)} · color según semáforo de disponibilidad`}
          serie="Quiebres de stock"
          unidad="ítems"
          seleccionado={sede}
          datos={sedes.map((e) => {
            const fs = props.filas.filter((f) => f.establecimientoId === e.id);
            return {
              id: e.id,
              nombre: e.corto,
              valor: fs.length ? cuenta(fs, "Quiebre") : null,
              estado: evaluar(KPI, disponibilidadDe(fs)),
            };
          })}
        />
      </div>
    </div>
  );
}
