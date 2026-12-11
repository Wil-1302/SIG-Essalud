"use client";

import { useState, useSyncExternalStore } from "react";
import {
  ESTABLECIMIENTOS,
  NIVELES,
  type Establecimiento,
  type EstablecimientoId,
  type Nivel,
} from "@/data/kpis";
import { valorActualDe, type DatosIndicadores } from "@/lib/datos";
import type { Establecimiento as EstablecimientoBD, Indicador } from "@/lib/tipos";
import { esHospital, type HospitalId } from "@/data/hospitalizacion";
import { MEDICAMENTOS, MESES_STOCK_MINIMO } from "@/data/farmacia";
import {
  ETIQUETA_ESTADO,
  evaluar,
  formatear,
  formatearNumero,
  metaTexto,
  nombreMes,
  type Estado,
} from "@/lib/indicadores";
import { serviciosDe, serviciosRed, type FilaServicio } from "@/lib/hospitalizacion";
import {
  SEDES_FARMACIA,
  SEMAFORO_STOCK,
  SEVERIDAD_STOCK,
  filaStock,
  type FilaStock,
} from "@/lib/farmacia";
import {
  SEVERIDAD_ESTADO,
  descargarCsv,
  fechaArchivo,
  filtrarPorTexto,
  generarCsv,
  ordenarFilas,
  type ColumnaReporte,
  type Orden,
} from "@/lib/reportes";
import Filtros from "./Filtros";
import TablaReporte from "./TablaReporte";

type TipoReporte = "indicadores" | "hospitalizacion" | "stock";
type FiltroEst = EstablecimientoId | "todos";

const TIPOS: { id: TipoReporte; nombre: string; titulo: string; archivo: string }[] = [
  {
    id: "indicadores",
    nombre: "Indicadores de gestión",
    titulo: "Reporte de indicadores de gestión",
    archivo: "indicadores",
  },
  {
    id: "hospitalizacion",
    nombre: "Hospitalización por servicio",
    titulo: "Reporte de hospitalización por servicio",
    archivo: "hospitalizacion",
  },
  {
    id: "stock",
    nombre: "Stock de medicamentos",
    titulo: "Reporte de stock de medicamentos",
    archivo: "stock-medicamentos",
  },
];

const OPCIONES_EST: { id: FiltroEst; nombre: string }[] = [
  { id: "todos", nombre: "Todos los establecimientos" },
  ...ESTABLECIMIENTOS,
];

/** Orden inicial de cada reporte: lo más crítico primero. */
const ORDEN_INICIAL: Record<TipoReporte, Orden> = {
  indicadores: { col: "estado", asc: false },
  hospitalizacion: { col: "pct", asc: false },
  stock: { col: "estado", asc: false },
};

const nombreNivel = (n: Nivel) => NIVELES.find((x) => x.id === n)?.nombre ?? n;
const establecimiento = (id: EstablecimientoId) => ESTABLECIMIENTOS.find((e) => e.id === id)!;

// ---------- Indicadores de gestión ----------

interface FilaIndicador {
  kpi: Indicador;
  est: EstablecimientoBD;
  valor: number | null;
  estado: Estado;
}

const COLS_INDICADORES: ColumnaReporte<FilaIndicador>[] = [
  { id: "indicador", titulo: "Indicador", valor: (f) => f.kpi.nombre, texto: (f) => f.kpi.nombre },
  { id: "est", titulo: "Establecimiento", valor: (f) => f.est.corto, texto: (f) => f.est.corto },
  {
    id: "valor",
    titulo: "Valor actual",
    numerica: true,
    valor: (f) => f.valor,
    texto: (f) => formatear(f.kpi, f.valor),
  },
  { id: "unidad", titulo: "Unidad", valor: (f) => f.kpi.unidad, texto: (f) => f.kpi.unidad },
  { id: "meta", titulo: "Meta", valor: (f) => metaTexto(f.kpi), texto: (f) => metaTexto(f.kpi) },
  {
    id: "estado",
    titulo: "Estado",
    valor: (f) => SEVERIDAD_ESTADO[f.estado],
    texto: (f) => ETIQUETA_ESTADO[f.estado],
    semaforo: (f) => f.estado,
  },
  { id: "frecuencia", titulo: "Frecuencia", valor: (f) => f.kpi.frecuencia, texto: (f) => f.kpi.frecuencia },
  {
    id: "nivel",
    titulo: "Nivel",
    valor: (f) => nombreNivel(f.kpi.nivel),
    texto: (f) => nombreNivel(f.kpi.nivel),
  },
];

/** Filas del último periodo; solo establecimientos que el usuario puede ver (RLS). */
function filasIndicadores(
  datos: DatosIndicadores,
  est: FiltroEst,
  nivel: Nivel | "todos",
): FilaIndicador[] {
  const ests = datos.establecimientos.filter((e) => est === "todos" || e.id === est);
  const kpis =
    nivel === "todos" ? datos.indicadores : datos.indicadores.filter((k) => k.nivel === nivel);
  return kpis.flatMap((kpi) =>
    ests.map((e) => {
      const valor = valorActualDe(datos, kpi.codigo, e.id);
      return { kpi, est: e, valor, estado: evaluar(kpi, valor) };
    }),
  );
}

// ---------- Hospitalización por servicio ----------

interface FilaHosp {
  est: Establecimiento;
  s: FilaServicio;
}

const COLS_HOSP: ColumnaReporte<FilaHosp>[] = [
  { id: "est", titulo: "Establecimiento", valor: (f) => f.est.corto, texto: (f) => f.est.corto },
  { id: "servicio", titulo: "Servicio", valor: (f) => f.s.nombre, texto: (f) => f.s.nombre },
  {
    id: "camas",
    titulo: "Camas totales",
    numerica: true,
    valor: (f) => f.s.camasTotales,
    texto: (f) => formatearNumero(f.s.camasTotales),
  },
  {
    id: "ocupadas",
    titulo: "Ocupadas",
    numerica: true,
    valor: (f) => f.s.camasOcupadas,
    texto: (f) => formatearNumero(f.s.camasOcupadas),
  },
  {
    id: "pct",
    titulo: "% ocupación",
    numerica: true,
    valor: (f) => (f.s.pct === null ? null : Math.round(f.s.pct * 10) / 10),
    texto: (f) => `${formatearNumero(f.s.pct, 1)} %`,
    semaforo: (f) => f.s.estado,
  },
  {
    id: "estancia",
    titulo: "Estancia promedio (días)",
    numerica: true,
    valor: (f) =>
      f.s.estanciaPromedio === null ? null : Math.round(f.s.estanciaPromedio * 10) / 10,
    texto: (f) => formatearNumero(f.s.estanciaPromedio, 1),
  },
];

function filasHosp(est: FiltroEst): FilaHosp[] {
  const de = (id: HospitalId) => serviciosDe(id).map((s) => ({ est: establecimiento(id), s }));
  let filas: FilaHosp[];
  if (est === "todos") filas = (["h2-pasco", "h1-oxapampa"] as const).flatMap(de);
  else if (est === "red") filas = serviciosRed().map((s) => ({ est: establecimiento("red"), s }));
  else filas = esHospital(est) ? de(est) : [];
  // Servicios sin camas (p. ej. UCI en H. I Oxapampa) no se listan.
  return filas.filter((f) => f.s.camasTotales > 0);
}

// ---------- Stock de medicamentos ----------

interface FilaMed {
  est: Establecimiento;
  m: FilaStock;
}

const COLS_STOCK: ColumnaReporte<FilaMed>[] = [
  { id: "est", titulo: "Establecimiento", valor: (f) => f.est.corto, texto: (f) => f.est.corto },
  { id: "medicamento", titulo: "Medicamento", valor: (f) => f.m.nombre, texto: (f) => f.m.nombre },
  {
    id: "stock",
    titulo: "Stock actual",
    numerica: true,
    valor: (f) => f.m.stock,
    texto: (f) => formatearNumero(f.m.stock),
  },
  {
    id: "minimo",
    titulo: "Stock mínimo",
    numerica: true,
    valor: (f) => f.m.minimo,
    texto: (f) => formatearNumero(f.m.minimo),
  },
  {
    id: "cobertura",
    titulo: "Meses de cobertura",
    numerica: true,
    valor: (f) => Math.round(f.m.cobertura * 10) / 10,
    texto: (f) => formatearNumero(f.m.cobertura, 1),
  },
  {
    id: "estado",
    titulo: "Estado",
    valor: (f) => SEVERIDAD_STOCK[f.m.estado],
    texto: (f) => f.m.estado,
    semaforo: (f) => SEMAFORO_STOCK[f.m.estado],
  },
];

function filasStock(est: FiltroEst): FilaMed[] {
  const ids: EstablecimientoId[] = est === "todos" ? SEDES_FARMACIA : [est];
  return ids.flatMap((id) =>
    MEDICAMENTOS.map((m) => ({ est: establecimiento(id), m: filaStock(m, id) })),
  );
}

// ---------- Fecha de generación (solo en el navegador) ----------

const sinSuscripcion = () => () => {};
const fechaActual = () =>
  new Date().toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short" });

// ---------- Página ----------

export default function Reportes({ datos }: { datos: DatosIndicadores }) {
  const [tipo, setTipo] = useState<TipoReporte>("indicadores");
  const [est, setEst] = useState<FiltroEst>("todos");
  const [nivel, setNivel] = useState<Nivel | "todos">("todos");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL.indicadores);
  // En el prerender estático no hay fecha; se completa al cargar en el navegador.
  const generado = useSyncExternalStore(sinSuscripcion, fechaActual, () => null);

  const cambiarTipo = (t: TipoReporte) => {
    setTipo(t);
    setOrden(ORDEN_INICIAL[t]);
  };

  const info = TIPOS.find((t) => t.id === tipo)!;
  const resumenFiltros = [
    `Establecimiento: ${OPCIONES_EST.find((o) => o.id === est)!.nombre}`,
    tipo === "indicadores" && `Nivel: ${nivel === "todos" ? "Todos" : nombreNivel(nivel)}`,
    busqueda.trim() && `Búsqueda: “${busqueda.trim()}”`,
  ]
    .filter(Boolean)
    .join(" · ");

  const comun = {
    titulo: info.titulo,
    archivo: info.archivo,
    generado,
    resumenFiltros,
    busqueda,
    orden,
    onOrdenar: (col: string, numerica: boolean) =>
      setOrden((o) => (o.col === col ? { col, asc: !o.asc } : { col, asc: !numerica })),
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold text-[#045a8f]">Reportes</h1>
        <p className="text-sm text-[#5f7079]">
          Consulte, exporte a CSV o imprima los datos del SIG con los filtros aplicados.
        </p>
      </div>

      <div className="space-y-3 print:hidden">
        <Filtros
          segmento={{
            etiqueta: "Tipo de reporte",
            opciones: TIPOS,
            valor: tipo,
            onChange: cambiarTipo,
          }}
        />
        <Filtros
          segmento={
            tipo === "indicadores"
              ? {
                  etiqueta: "Nivel gerencial",
                  opciones: [{ id: "todos" as const, nombre: "Todos" }, ...NIVELES],
                  valor: nivel,
                  onChange: setNivel,
                }
              : undefined
          }
          busqueda={{
            etiqueta: "Buscar",
            valor: busqueda,
            placeholder: "Texto en cualquier columna…",
            onChange: setBusqueda,
          }}
          selector={{
            etiqueta: "Establecimiento",
            opciones: OPCIONES_EST,
            valor: est,
            onChange: setEst,
          }}
        />
      </div>

      {tipo === "indicadores" && (
        <CuerpoReporte
          {...comun}
          columnas={COLS_INDICADORES}
          filas={filasIndicadores(datos, est, nivel)}
          claveFila={(f) => `${f.kpi.codigo}-${f.est.id}`}
          nota={
            datos.periodos.length
              ? `Valores de ${nombreMes(datos.periodos.at(-1)!)} leídos de la base de datos.`
              : "No hay mediciones registradas."
          }
        />
      )}
      {tipo === "hospitalizacion" && (
        <CuerpoReporte
          {...comun}
          columnas={COLS_HOSP}
          filas={filasHosp(est)}
          claveFila={(f) => `${f.est.id}-${f.s.nombre}`}
          nota={`${
            est === "todos"
              ? "Incluye los dos hospitales de la Red; los servicios sin camas no se listan."
              : est === "red"
                ? "Consolidado de la Red: suma de camas de ambos hospitales; estancia ponderada por camas ocupadas."
                : ""
          } Datos locales: se conectarán a la base de datos en el siguiente paso.`}
          mensajeVacio={
            est === "cap-postas"
              ? "Este establecimiento no tiene hospitalización."
              : undefined
          }
        />
      )}
      {tipo === "stock" && (
        <CuerpoReporte
          {...comun}
          columnas={COLS_STOCK}
          filas={filasStock(est)}
          claveFila={(f) => `${f.est.id}-${f.m.id}`}
          nota={`Stock mínimo = ${MESES_STOCK_MINIMO} meses de consumo.${
            est === "todos"
              ? " Se lista cada sede por separado (el consolidado está en “Red Asistencial Pasco”)."
              : est === "red"
                ? " Consolidado de la Red: suma de las tres sedes."
                : ""
          } Datos locales: se conectarán a la base de datos en el siguiente paso.`}
        />
      )}
    </div>
  );
}

// ---------- Encabezado + tabla + acciones (genérico por tipo de fila) ----------

interface CuerpoProps<F> {
  titulo: string;
  archivo: string;
  generado: string | null;
  resumenFiltros: string;
  nota?: string;
  busqueda: string;
  orden: Orden;
  onOrdenar: (col: string, numerica: boolean) => void;
  columnas: ColumnaReporte<F>[];
  filas: F[];
  claveFila: (f: F) => string;
  mensajeVacio?: string;
}

function CuerpoReporte<F>({
  titulo,
  archivo,
  generado,
  resumenFiltros,
  nota,
  busqueda,
  orden,
  onOrdenar,
  columnas,
  filas,
  claveFila,
  mensajeVacio,
}: CuerpoProps<F>) {
  const visibles = ordenarFilas(filtrarPorTexto(filas, columnas, busqueda), columnas, orden);

  const exportar = () =>
    descargarCsv(generarCsv(visibles, columnas), `reporte-${archivo}-${fechaArchivo()}.csv`);

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="hidden text-xs uppercase tracking-widest text-[#5f7079] print:block">
            SIG EsSalud – Red Asistencial Pasco
          </p>
          <h2 className="text-xl font-semibold text-[#045a8f]">{titulo}</h2>
          <p className="text-sm text-[#5f7079]">
            Generado el {generado ?? "…"} · {formatearNumero(visibles.length)}{" "}
            {visibles.length === 1 ? "registro" : "registros"}
          </p>
          <p className="text-sm text-[#5f7079]">{resumenFiltros}</p>
          {nota && <p className="text-xs text-[#5f7079]">{nota}</p>}
          <p className="mt-2 inline-block rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
            Datos demostrativos · Prototipo académico, no usa datos reales de pacientes
          </p>
        </div>

        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            onClick={exportar}
            disabled={visibles.length === 0}
            className="rounded-md bg-[#045a8f] px-4 py-2 text-sm font-medium text-white hover:bg-[#0093d0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md border border-[#045a8f] bg-white px-4 py-2 text-sm font-medium text-[#045a8f] hover:bg-[#e7f5fc]"
          >
            Imprimir / PDF
          </button>
        </div>
      </div>

      <TablaReporte
        columnas={columnas}
        filas={visibles}
        claveFila={claveFila}
        orden={orden}
        onOrdenar={(col) => {
          const c = columnas.find((x) => x.id === col);
          onOrdenar(col, !!(c?.numerica || c?.semaforo));
        }}
        mensajeVacio={mensajeVacio}
      />
    </section>
  );
}
