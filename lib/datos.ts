import type { Sesion } from "./sesion";
import type { Establecimiento, Indicador, Nivel, Sentido } from "./tipos";

/** Indicadores y mediciones de los últimos 12 meses, tal como los ve el usuario (RLS). */
export interface DatosIndicadores {
  indicadores: Indicador[];
  /** Establecimientos con al menos una medición visible para el usuario. */
  establecimientos: Establecimiento[];
  /** Periodos (AAAA-MM-01) del más antiguo al más reciente. */
  periodos: string[];
  /** codigo → establecimiento → valores alineados con `periodos` (null = sin dato). */
  series: Record<string, Record<string, (number | null)[]>>;
  /** codigo → establecimiento → origen del último valor. */
  origenActual: Record<string, Record<string, string | null>>;
}

export type Resultado<T> = { ok: true; datos: T } | { ok: false; mensaje: string };

const MESES_SERIE = 12;

interface FilaIndicador {
  id: number;
  codigo: string;
  nombre: string;
  formula: string;
  unidad: string;
  decimales: number;
  meta: number | string;
  umbral_alerta: number | string;
  sentido: Sentido;
  frecuencia: string;
  nivel: Nivel;
  calculo?: string | null;
}

interface FilaEstablecimiento {
  id: string;
  nombre: string;
  abreviatura: string;
}

interface FilaMedicion {
  indicador_id: number;
  establecimiento_id: string;
  periodo: string;
  valor: number | string;
  origen: string;
}

export function aIndicador(f: FilaIndicador): Indicador {
  return {
    codigo: f.codigo,
    nombre: f.nombre,
    formula: f.formula,
    unidad: f.unidad,
    decimales: f.decimales,
    meta: Number(f.meta),
    umbralAlerta: Number(f.umbral_alerta),
    sentido: f.sentido,
    frecuencia: f.frecuencia,
    nivel: f.nivel,
    calculo: f.calculo ?? null,
  };
}

function restarMeses(periodo: string, n: number): string {
  const [a, m] = periodo.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - n, 1));
  return d.toISOString().slice(0, 10);
}

const errorLectura = (que: string, e: { message: string }) =>
  ({ ok: false, mensaje: `No se pudieron leer ${que} de la base de datos (${e.message}).` }) as const;

export async function obtenerDatosIndicadores({
  supabase,
}: Sesion): Promise<Resultado<DatosIndicadores>> {
  const [ind, est, ultimo] = await Promise.all([
    supabase
      .from("indicadores")
      .select("id, codigo, nombre, formula, unidad, decimales, meta, umbral_alerta, sentido, frecuencia, nivel, calculo")
      .order("id")
      .returns<FilaIndicador[]>(),
    supabase
      .from("establecimientos")
      .select("id, nombre, abreviatura")
      .eq("activo", true)
      .order("orden")
      .returns<FilaEstablecimiento[]>(),
    supabase
      .from("mediciones")
      .select("periodo")
      .order("periodo", { ascending: false })
      .limit(1)
      .returns<{ periodo: string }[]>(),
  ]);
  if (ind.error) return errorLectura("los indicadores", ind.error);
  if (est.error) return errorLectura("los establecimientos", est.error);
  if (ultimo.error) return errorLectura("las mediciones", ultimo.error);

  const indicadoresBD = ind.data ?? [];
  const vacio: DatosIndicadores = {
    indicadores: indicadoresBD.map(aIndicador),
    establecimientos: [],
    periodos: [],
    series: {},
    origenActual: {},
  };
  const fin = ultimo.data?.[0]?.periodo;
  if (!fin) return { ok: true, datos: vacio };

  const inicio = restarMeses(fin, MESES_SERIE - 1);
  const med = await supabase
    .from("mediciones")
    .select("indicador_id, establecimiento_id, periodo, valor, origen")
    .gte("periodo", inicio)
    .lte("periodo", fin)
    .returns<FilaMedicion[]>();
  if (med.error) return errorLectura("las mediciones", med.error);

  const periodos = Array.from({ length: MESES_SERIE }, (_, i) =>
    restarMeses(fin, MESES_SERIE - 1 - i),
  );
  const posicion = new Map(periodos.map((p, i) => [p, i]));
  const codigoDe = new Map(indicadoresBD.map((i) => [i.id, i.codigo]));

  const series: DatosIndicadores["series"] = {};
  const origenActual: DatosIndicadores["origenActual"] = {};
  const conDatos = new Set<string>();

  for (const m of med.data ?? []) {
    const codigo = codigoDe.get(m.indicador_id);
    const i = posicion.get(m.periodo);
    if (!codigo || i === undefined) continue;
    series[codigo] ??= {};
    series[codigo][m.establecimiento_id] ??= Array(MESES_SERIE).fill(null);
    series[codigo][m.establecimiento_id][i] = Number(m.valor);
    if (i === MESES_SERIE - 1) {
      origenActual[codigo] ??= {};
      origenActual[codigo][m.establecimiento_id] = m.origen;
    }
    conDatos.add(m.establecimiento_id);
  }

  return {
    ok: true,
    datos: {
      ...vacio,
      establecimientos: (est.data ?? [])
        .filter((e) => conDatos.has(e.id))
        .map((e) => ({ id: e.id, nombre: e.nombre, corto: e.abreviatura })),
      periodos,
      series,
      origenActual,
    },
  };
}

/** Serie de un indicador en un establecimiento (null si no hay datos). */
export function serieDe(d: DatosIndicadores, codigo: string, est: string): (number | null)[] | null {
  return d.series[codigo]?.[est] ?? null;
}

/** Valor del último periodo (null si no hay dato ese mes). */
export function valorActualDe(d: DatosIndicadores, codigo: string, est: string): number | null {
  return serieDe(d, codigo, est)?.at(-1) ?? null;
}
