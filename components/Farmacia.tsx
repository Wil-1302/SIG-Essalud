"use client";

import { useState } from "react";
import { ESTABLECIMIENTOS, KPIS, type EstablecimientoId } from "@/data/kpis";
import {
  MEDICAMENTOS,
  MESES_STOCK_MINIMO,
  RESUMEN_FARMACIA,
  type Medicamento,
  type SedeFarmacia,
} from "@/data/farmacia";
import {
  COLOR_ESTADO,
  evaluar,
  formatear,
  formatearNumero,
  kpiPorId,
  serieEn,
  valorEn,
  type Estado,
} from "@/lib/indicadores";
import Filtros from "./Filtros";
import KpiCard from "./KpiCard";
import GraficoLinea from "./GraficoLinea";
import GraficoBarras from "./GraficoBarras";

const KPI_DISPONIBILIDAD = kpiPorId(KPIS, "medicamentos");

type EstadoStock = "Normal" | "Alerta" | "Quiebre";
const SEVERIDAD: Record<EstadoStock, number> = { Normal: 0, Alerta: 1, Quiebre: 2 };
const SEMAFORO_STOCK: Record<EstadoStock, Estado> = {
  Normal: "verde",
  Alerta: "ambar",
  Quiebre: "rojo",
};

interface Fila {
  id: string;
  nombre: string;
  presentacion: string;
  stock: number;
  minimo: number;
  consumo: number;
  cobertura: number;
  estado: EstadoStock;
}

type Columna = "nombre" | "stock" | "minimo" | "consumo" | "cobertura" | "estado";

const COLUMNAS: { id: Columna; nombre: string; numerica: boolean }[] = [
  { id: "nombre", nombre: "Medicamento", numerica: false },
  { id: "stock", nombre: "Stock actual", numerica: true },
  { id: "minimo", nombre: "Stock mínimo", numerica: true },
  { id: "consumo", nombre: "Consumo mensual", numerica: true },
  { id: "cobertura", nombre: "Cobertura (meses)", numerica: true },
  { id: "estado", nombre: "Estado", numerica: false },
];

const SEDES = ESTABLECIMIENTOS.filter((e) => e.id !== "red").map((e) => e.id as SedeFarmacia);

function filaDe(m: Medicamento, est: EstablecimientoId): Fila {
  const suma = (r: Record<SedeFarmacia, number>) =>
    est === "red" ? SEDES.reduce((a, s) => a + r[s], 0) : r[est];
  const stock = suma(m.stock);
  const consumo = suma(m.consumo);
  const minimo = consumo * MESES_STOCK_MINIMO;
  const estado: EstadoStock = stock === 0 ? "Quiebre" : stock < minimo ? "Alerta" : "Normal";
  return {
    id: m.id,
    nombre: m.nombre,
    presentacion: m.presentacion,
    stock,
    minimo,
    consumo,
    cobertura: consumo > 0 ? stock / consumo : 0,
    estado,
  };
}

function comparar(a: Fila, b: Fila, col: Columna): number {
  if (col === "estado") return SEVERIDAD[a.estado] - SEVERIDAD[b.estado];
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

  const filas = MEDICAMENTOS.map((m) => filaDe(m, sede));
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
        <h1 className="text-2xl font-semibold text-[#045a8f]">Farmacia</h1>
        <p className="text-sm text-[#5f7079]">
          Abastecimiento de medicamentos · Noviembre 2026 · {est.nombre}
        </p>
      </div>

      <Filtros
        selector={{
          etiqueta: "Establecimiento",
          opciones: ESTABLECIMIENTOS,
          valor: sede,
          onChange: setSede,
        }}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          titulo={KPI_DISPONIBILIDAD.nombre}
          valor={formatear(KPI_DISPONIBILIDAD, disponibilidad)}
          unidad={KPI_DISPONIBILIDAD.unidad}
          meta={KPI_DISPONIBILIDAD.metaTexto}
          estado={evaluar(KPI_DISPONIBILIDAD, disponibilidad)}
          detalle={KPI_DISPONIBILIDAD.frecuencia}
        />
        <KpiCard
          titulo="Quiebres de stock"
          valor={formatearNumero(resumen.quiebresStock)}
          unidad="ítems"
          detalle={`de ${formatearNumero(resumen.petitorioVitales)} vitales del petitorio`}
        />
        <KpiCard
          titulo="Productos bajo el mínimo"
          valor={formatearNumero(resumen.bajoMinimo)}
          unidad="ítems"
          detalle={`Stock < ${MESES_STOCK_MINIMO} meses de consumo`}
        />
        <KpiCard
          titulo="Compras de emergencia del mes"
          valor={formatearNumero(resumen.comprasEmergencia)}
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

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="p-4">
            <h2 className="text-base font-semibold text-[#045a8f]">Medicamentos esenciales</h2>
            <p className="text-sm text-[#5f7079]">
              Stock mínimo = {MESES_STOCK_MINIMO} meses de consumo · Haga clic en un encabezado
              para ordenar
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-[#e7f5fc] text-xs uppercase tracking-wide text-[#045a8f]">
                <tr>
                  {COLUMNAS.map((c) => {
                    const activa = orden.col === c.id;
                    return (
                      <th
                        key={c.id}
                        aria-sort={activa ? (orden.asc ? "ascending" : "descending") : "none"}
                        className={`px-4 py-2 font-semibold ${c.numerica ? "text-right" : "text-left"}`}
                      >
                        <button
                          type="button"
                          onClick={() => ordenarPor(c.id)}
                          className="inline-flex items-center gap-1 uppercase hover:text-[#0093d0]"
                        >
                          {c.nombre}
                          <span aria-hidden className={activa ? "" : "opacity-30"}>
                            {activa && orden.asc ? "▲" : "▼"}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {visibles.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2">
                      <span className="font-medium text-slate-800">{f.nombre}</span>
                      <span className="block text-xs text-[#5f7079]">{f.presentacion}</span>
                    </td>
                    <td className="px-4 py-2 text-right">{formatearNumero(f.stock)}</td>
                    <td className="px-4 py-2 text-right">{formatearNumero(f.minimo)}</td>
                    <td className="px-4 py-2 text-right">{formatearNumero(f.consumo)}</td>
                    <td className="px-4 py-2 text-right">{formatearNumero(f.cobertura, 1)}</td>
                    <td className="px-4 py-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                        style={{ backgroundColor: COLOR_ESTADO[SEMAFORO_STOCK[f.estado]] }}
                      >
                        {f.estado}
                      </span>
                    </td>
                  </tr>
                ))}
                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNAS.length} className="px-4 py-6 text-center text-[#5f7079]">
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
          kpi={KPI_DISPONIBILIDAD}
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
