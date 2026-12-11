"use client";

import { useState, useSyncExternalStore } from "react";
import {
  SEVERIDAD_STOCK,
  consolidarPersonal,
  consolidarServicios,
  consolidarStock,
  type EstadoStock,
  type FilaPersonal,
  type FilaStock,
  type ResumenServicio,
} from "@/lib/calculos";
import { valorActualDe, type DatosIndicadores } from "@/lib/datos";
import {
  ETIQUETA_ESTADO,
  evaluar,
  formatear,
  formatearNumero,
  metaTexto,
  nombreMes,
  type Estado,
} from "@/lib/indicadores";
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
import { NIVELES, type Establecimiento, type Indicador, type Nivel } from "@/lib/tipos";
import Filtros from "./Filtros";
import TablaReporte from "./TablaReporte";
import { Vacio } from "./ui/Estados";
import { IconoDescarga, IconoImprimir } from "./ui/Iconos";

type TipoReporte = "indicadores" | "hospitalizacion" | "stock" | "personal";
type FiltroEst = string;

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
  {
    id: "personal",
    nombre: "Personal (dotación y brecha)",
    titulo: "Reporte de dotación y brecha de personal",
    archivo: "personal",
  },
];

/** Orden inicial de cada reporte: lo más crítico primero. */
const ORDEN_INICIAL: Record<TipoReporte, Orden> = {
  indicadores: { col: "estado", asc: false },
  hospitalizacion: { col: "pct", asc: false },
  stock: { col: "estado", asc: false },
  personal: { col: "brecha", asc: false },
};

const SEMAFORO_STOCK: Record<EstadoStock, Estado> = { Normal: "verde", Alerta: "ambar", Quiebre: "rojo" };

const nombreNivel = (n: Nivel) => NIVELES.find((x) => x.id === n)?.nombre ?? n;
const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

// ---------- Indicadores de gestión ----------

interface FilaIndicador {
  kpi: Indicador;
  est: Establecimiento;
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

/** Filas por establecimiento: "todos" = cada sede; "red" = consolidado; otro = esa sede. */
function porEstablecimiento<T extends { establecimientoId: string }>(
  filas: T[],
  est: FiltroEst,
  consolidar: (fs: T[]) => T[],
): T[] {
  if (est === "red") return consolidar(filas);
  return est === "todos" ? filas : filas.filter((f) => f.establecimientoId === est);
}

// ---------- Hospitalización por servicio ----------

const colsHosp = (corto: (id: string) => string, ocupacion?: Indicador): ColumnaReporte<ResumenServicio>[] => [
  { id: "est", titulo: "Establecimiento", valor: (f) => corto(f.establecimientoId), texto: (f) => corto(f.establecimientoId) },
  { id: "servicio", titulo: "Servicio", valor: (f) => f.servicio, texto: (f) => f.servicio },
  { id: "camas", titulo: "Camas", numerica: true, valor: (f) => f.camas, texto: (f) => formatearNumero(f.camas) },
  {
    id: "ocupadas",
    titulo: "Ocupadas (prom.)",
    numerica: true,
    valor: (f) => r1(f.ocupadasProm),
    texto: (f) => formatearNumero(f.ocupadasProm, 1),
  },
  {
    id: "pct",
    titulo: "% ocupación",
    numerica: true,
    valor: (f) => r1(f.pct),
    texto: (f) => `${formatearNumero(f.pct, 1)} %`,
    semaforo: (f) => (ocupacion ? evaluar(ocupacion, f.pct) : "na"),
  },
  { id: "ingresos", titulo: "Ingresos", numerica: true, valor: (f) => f.ingresos, texto: (f) => formatearNumero(f.ingresos) },
  { id: "egresos", titulo: "Egresos", numerica: true, valor: (f) => f.egresos, texto: (f) => formatearNumero(f.egresos) },
  {
    id: "estancia",
    titulo: "Estancia promedio (días)",
    numerica: true,
    valor: (f) => r1(f.estancia),
    texto: (f) => formatearNumero(f.estancia, 1),
  },
];

// ---------- Stock de medicamentos ----------

const colsStock = (corto: (id: string) => string): ColumnaReporte<FilaStock>[] => [
  { id: "est", titulo: "Establecimiento", valor: (f) => corto(f.establecimientoId), texto: (f) => corto(f.establecimientoId) },
  { id: "codigo", titulo: "Código", valor: (f) => f.medicamento.codigo, texto: (f) => f.medicamento.codigo },
  { id: "medicamento", titulo: "Medicamento", valor: (f) => f.medicamento.nombre, texto: (f) => f.medicamento.nombre },
  { id: "stock", titulo: "Stock actual", numerica: true, valor: (f) => f.stock, texto: (f) => formatearNumero(f.stock) },
  { id: "minimo", titulo: "Stock mínimo", numerica: true, valor: (f) => f.minimo, texto: (f) => formatearNumero(f.minimo) },
  {
    id: "cobertura",
    titulo: "Meses de cobertura",
    numerica: true,
    valor: (f) => r1(f.cobertura),
    texto: (f) => formatearNumero(f.cobertura, 1),
  },
  {
    id: "estado",
    titulo: "Estado",
    valor: (f) => SEVERIDAD_STOCK[f.estado],
    texto: (f) => f.estado,
    semaforo: (f) => SEMAFORO_STOCK[f.estado],
  },
];

// ---------- Personal ----------

const colsPersonal = (corto: (id: string) => string, brecha?: Indicador): ColumnaReporte<FilaPersonal>[] => [
  { id: "est", titulo: "Establecimiento", valor: (f) => corto(f.establecimientoId), texto: (f) => corto(f.establecimientoId) },
  { id: "servicio", titulo: "Servicio", valor: (f) => f.servicio, texto: (f) => f.servicio },
  { id: "requerido", titulo: "Requerido", numerica: true, valor: (f) => f.requerido, texto: (f) => formatearNumero(f.requerido) },
  { id: "actual", titulo: "Actual", numerica: true, valor: (f) => f.actual, texto: (f) => formatearNumero(f.actual) },
  { id: "faltante", titulo: "Faltante", numerica: true, valor: (f) => f.faltante, texto: (f) => formatearNumero(f.faltante) },
  {
    id: "brecha",
    titulo: "Brecha (%)",
    numerica: true,
    valor: (f) => r1(f.brecha),
    texto: (f) => `${formatearNumero(f.brecha, 1)} %`,
    semaforo: (f) => (brecha ? evaluar(brecha, f.brecha) : "na"),
  },
];

// ---------- Fecha de generación (solo en el navegador) ----------

const sinSuscripcion = () => () => {};
const fechaActual = () =>
  new Date().toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short" });

// ---------- Página ----------

interface Props {
  datos: DatosIndicadores;
  /** Establecimientos que el usuario puede ver (la Red primero si corresponde). */
  establecimientos: Establecimiento[];
  servicios: ResumenServicio[];
  periodoCamas: string | null;
  stock: FilaStock[];
  periodoStock: string | null;
  personal: FilaPersonal[];
  periodoPersonal: string | null;
  puedeCargar: boolean;
}

export default function Reportes(props: Props) {
  const { datos, establecimientos } = props;
  const [tipo, setTipo] = useState<TipoReporte>("indicadores");
  const unico = establecimientos.length === 1;
  const [est, setEst] = useState<FiltroEst>(unico ? establecimientos[0].id : "todos");
  const [nivel, setNivel] = useState<Nivel | "todos">("todos");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL.indicadores);
  // En el prerender estático no hay fecha; se completa al cargar en el navegador.
  const generado = useSyncExternalStore(sinSuscripcion, fechaActual, () => null);

  const cambiarTipo = (t: TipoReporte) => {
    setTipo(t);
    setOrden(ORDEN_INICIAL[t]);
  };

  const opcionesEst = [
    ...(unico ? [] : [{ id: "todos", nombre: "Todos los establecimientos" }]),
    ...establecimientos.map((e) => ({ id: e.id, nombre: e.nombre })),
  ];
  const corto = (id: string) => establecimientos.find((e) => e.id === id)?.corto ?? id;
  const indicador = (c: string) => datos.indicadores.find((i) => i.codigo === c);

  const info = TIPOS.find((t) => t.id === tipo)!;
  const resumenFiltros = [
    `Establecimiento: ${opcionesEst.find((o) => o.id === est)?.nombre ?? est}`,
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

  const sinDatos = (que: string, fuente: string) => (
    <Vacio titulo={`Todavía no hay datos de ${que}`} enlaceCarga={props.puedeCargar}>
      Los datos provienen de {fuente}.
    </Vacio>
  );
  const notaRed = (detalle: string) =>
    est === "todos"
      ? " Se lista cada establecimiento por separado (el consolidado está en “Red Asistencial Pasco”)."
      : est === "red"
        ? ` Consolidado de la Red: ${detalle}.`
        : "";

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Reportes</h1>
        <p className="text-sm text-suave">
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
            opciones: opcionesEst,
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
      {tipo === "hospitalizacion" &&
        (props.periodoCamas ? (
          <CuerpoReporte
            {...comun}
            columnas={colsHosp(corto, indicador("ocupacion"))}
            filas={porEstablecimiento(props.servicios, est, consolidarServicios)}
            claveFila={(f) => `${f.establecimientoId}-${f.servicio}`}
            nota={`Registros del Gestor de Camas de ${nombreMes(props.periodoCamas)}. Ocupación = camas ocupadas / camas totales; estancia = días de estancia / egresos.${notaRed("suma de los hospitales por servicio")}`}
            mensajeVacio={est === "cap-postas" ? "Este establecimiento no tiene hospitalización." : undefined}
          />
        ) : (
          sinDatos("hospitalización", "el Gestor de Camas")
        ))}
      {tipo === "stock" &&
        (props.periodoStock ? (
          <CuerpoReporte
            {...comun}
            columnas={colsStock(corto)}
            filas={porEstablecimiento(props.stock, est, consolidarStock)}
            claveFila={(f) => `${f.establecimientoId}-${f.medicamento.id}`}
            nota={`Último corte de stock (SAP) de ${nombreMes(props.periodoStock)}.${notaRed("suma de los establecimientos")}`}
          />
        ) : (
          sinDatos("stock de medicamentos", "SAP")
        ))}
      {tipo === "personal" &&
        (props.periodoPersonal ? (
          <CuerpoReporte
            {...comun}
            columnas={colsPersonal(corto, indicador("brecha-personal"))}
            filas={porEstablecimiento(props.personal, est, consolidarPersonal)}
            claveFila={(f) => `${f.establecimientoId}-${f.servicio}`}
            nota={`Dotación de ${nombreMes(props.periodoPersonal)}. Brecha = (requerido − actual) / requerido × 100.${notaRed("suma de los establecimientos por servicio")}`}
          />
        ) : (
          sinDatos("personal", "el registro de dotación de personal")
        ))}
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
    <section className="entrada space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="hidden text-xs uppercase tracking-widest print:block">
            SIG EsSalud – Red Asistencial Pasco
          </p>
          <h2 className="text-xl font-semibold text-white">{titulo}</h2>
          <p className="text-sm text-suave">
            Generado el {generado ?? "…"} · {formatearNumero(visibles.length)}{" "}
            {visibles.length === 1 ? "registro" : "registros"}
          </p>
          <p className="text-sm text-suave">{resumenFiltros}</p>
          {nota && <p className="text-xs text-tenue">{nota}</p>}
          <p className="pastilla pastilla-ambar mt-2">
            Datos demostrativos · Prototipo académico, no usa datos reales de pacientes
          </p>
        </div>

        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            onClick={exportar}
            disabled={visibles.length === 0}
            className="boton boton-primario"
          >
            <IconoDescarga className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="boton boton-secundario"
          >
            <IconoImprimir className="h-4 w-4" />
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
        titulo={titulo}
      />
    </section>
  );
}
