"use client";

import { useState } from "react";
import { ESTABLECIMIENTOS, KPIS, MESES, type EstablecimientoId } from "@/data/kpis";
import { MEDICAMENTOS, MESES_STOCK_MINIMO, RESUMEN_FARMACIA } from "@/data/farmacia";
import {
  SEMAFORO_STOCK,
  SEVERIDAD_STOCK,
  filaStock,
  type EstadoStock,
  type FilaStock,
} from "@/lib/farmacia";
import {
  CLASE_PASTILLA,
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
import { IconoInfo } from "./ui/Iconos";

const KPI_DISPONIBILIDAD = kpiPorId(KPIS, "medicamentos");

type Fila = FilaStock;

type Columna = "nombre" | "stock" | "minimo" | "consumo" | "cobertura" | "estado";

const COLUMNAS: { id: Columna; nombre: string; numerica: boolean }[] = [
  { id: "nombre", nombre: "Medicamento", numerica: false },
  { id: "stock", nombre: "Stock actual", numerica: true },
  { id: "minimo", nombre: "Stock mínimo", numerica: true },
  { id: "consumo", nombre: "Consumo mensual", numerica: true },
  { id: "cobertura", nombre: "Cobertura (meses)", numerica: true },
  { id: "estado", nombre: "Estado", numerica: false },
];

function comparar(a: Fila, b: Fila, col: Columna): number {
  if (col === "estado") return SEVERIDAD_STOCK[a.estado] - SEVERIDAD_STOCK[b.estado];
  if (col === "nombre") return a.nombre.localeCompare(b.nombre, "es");
  return a[col] - b[col];
}

export default function Farmacia() {
  const [sede, setSede] = useState<EstablecimientoId>("red");
  const [filtro, setFiltro] = useState<EstadoStock | "todos">("todos");
  const [orden, setOrden] = useState<{ col: Columna; asc: boolean }>({ col: "estado", asc: false });

  const est = ESTABLECIMIENTOS.find((e) => e.id === sede)!;
  const resumen = RESUMEN_FARMACIA[sede];
  const disponibilidad = valorEn(KPI_DISPONIBILIDAD, sede);

  const filas = MEDICAMENTOS.map((m) => filaStock(m, sede));
  const conteo = filas.reduce<Record<EstadoStock, number>>(
    (acc, f) => ({ ...acc, [f.estado]: acc[f.estado] + 1 }),
    { Normal: 0, Alerta: 0, Quiebre: 0 },
  );
  const visibles = filas
    .filter((f) => filtro === "todos" || f.estado === filtro)
    .sort((a, b) => {
      const r = comparar(a, b, orden.col) || a.nombre.localeCompare(b.nombre, "es");
      return orden.asc ? r : -r;
    });

  const ordenarPor = (col: Columna) =>
    setOrden((o) => ({ col, asc: o.col === col ? !o.asc : col === "nombre" }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Farmacia</h1>
        <p className="text-sm text-suave">
          Abastecimiento de medicamentos · Noviembre 2026 · {est.nombre}
        </p>
      </div>

      <p className="vidrio flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-suave">
        <IconoInfo className="h-4 w-4 shrink-0 text-marca-celeste" />
        Los datos de esta página son locales (demostrativos) y se conectarán a la base de datos
        en el siguiente paso.
      </p>

      <Filtros
        selector={{
          etiqueta: "Establecimiento",
          opciones: ESTABLECIMIENTOS,
          valor: sede,
          onChange: setSede,
        }}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          titulo={KPI_DISPONIBILIDAD.nombre}
          valor={formatear(KPI_DISPONIBILIDAD, disponibilidad)}
          numero={disponibilidad}
          decimales={KPI_DISPONIBILIDAD.decimales}
          unidad={KPI_DISPONIBILIDAD.unidad}
          meta={metaTexto(KPI_DISPONIBILIDAD)}
          estado={evaluar(KPI_DISPONIBILIDAD, disponibilidad)}
          detalle={KPI_DISPONIBILIDAD.frecuencia}
        />
        <KpiCard
          titulo="Quiebres de stock"
          valor={formatearNumero(resumen.quiebresStock)}
          numero={resumen.quiebresStock}
          indice={1}
          unidad="ítems"
          detalle={`de ${formatearNumero(resumen.petitorioVitales)} vitales del petitorio`}
        />
        <KpiCard
          titulo="Productos bajo el mínimo"
          valor={formatearNumero(resumen.bajoMinimo)}
          numero={resumen.bajoMinimo}
          indice={2}
          unidad="ítems"
          detalle={`Stock < ${MESES_STOCK_MINIMO} meses de consumo`}
        />
        <KpiCard
          titulo="Compras de emergencia del mes"
          valor={formatearNumero(resumen.comprasEmergencia)}
          numero={resumen.comprasEmergencia}
          indice={3}
          unidad="compras"
          detalle="Noviembre 2026"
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
            <h2 id="titulo-medicamentos" className="text-base font-semibold text-white">Medicamentos esenciales</h2>
            <p className="text-sm text-suave">
              Stock mínimo = {MESES_STOCK_MINIMO} meses de consumo · Haga clic en un encabezado
              para ordenar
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
                  <tr key={f.id}>
                    <td>
                      <span className="font-medium text-white">{f.nombre}</span>
                      <span className="block text-xs text-suave">{f.presentacion}</span>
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
          indicador={KPI_DISPONIBILIDAD}
          meses={MESES}
          serie={serieEn(KPI_DISPONIBILIDAD, sede)}
          establecimiento={est.corto}
          titulo="Disponibilidad – últimos 12 meses"
        />
        <GraficoBarras
          titulo="Quiebres de stock por establecimiento"
          subtitulo="Ítems vitales sin stock · noviembre 2026 · color según semáforo de disponibilidad"
          serie="Quiebres de stock"
          unidad="ítems"
          seleccionado={sede}
          datos={ESTABLECIMIENTOS.filter((e) => e.id !== "red").map((e) => ({
            id: e.id,
            nombre: e.corto,
            valor: RESUMEN_FARMACIA[e.id].quiebresStock,
            estado: evaluar(KPI_DISPONIBILIDAD, valorEn(KPI_DISPONIBILIDAD, e.id)),
          }))}
        />
      </div>
    </div>
  );
}
