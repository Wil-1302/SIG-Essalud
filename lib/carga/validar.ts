/**
 * Validación de cargas de datos. Se ejecuta SIEMPRE en el servidor (vista
 * previa y confirmación); el formulario manual la reutiliza en el navegador
 * para validar en vivo. La base de datos vuelve a comprobar permisos (RLS),
 * coherencia y fechas como última barrera.
 */
import type { Rol } from "../tipos";
import { decodificarUtf8, normalizarEncabezado, parsearCsv, type Separador } from "./csv";
import { CARGAS, puedeCargar, type ColumnaPlantilla, type Destino } from "./plantillas";

export const LIMITE_BYTES = 2 * 1024 * 1024;
export const LIMITE_FILAS = 5000;
/** Errores que se devuelven y guardan como máximo (el conteo de filas sigue siendo exacto). */
export const MAX_ERRORES = 2000;
const MAX_NUMERO = 10_000_000;
const MUESTRA = 10;

/** Columnas que delatan datos personales: se rechaza el archivo (Ley 29733). */
const COLUMNAS_PERSONALES = [
  "nombre", "apellido", "dni", "documento", "paciente", "historia",
  "telefono", "celular", "direccion", "correo", "email",
];

export interface ContextoValidacion {
  /** Hoy en Lima, AAAA-MM-DD. */
  hoy: string;
  rol: Rol;
  establecimientoUsuario: string | null;
  /** Establecimientos activos (sin la Red). */
  establecimientos: { id: string; nombre: string }[];
  /** Códigos del catálogo de medicamentos. */
  medicamentos: string[];
}

export interface ErrorFila {
  /** Línea del archivo (el encabezado es la 1); null = error del archivo. */
  fila: number | null;
  columna: string | null;
  valor?: string;
  motivo: string;
}

/** Fila lista para la base de datos (nombres de columna de la tabla). */
export type FilaNormalizada = Record<string, string | number>;

export interface ResultadoValidacion {
  /** false = el archivo completo se rechaza (ver errorGeneral). */
  ok: boolean;
  errorGeneral?: string;
  separador?: Separador;
  encabezados: string[];
  total: number;
  validas: FilaNormalizada[];
  invalidas: number;
  errores: ErrorFila[];
  /** Primeras filas del archivo para la vista previa. */
  muestra: { fila: number; valores: string[]; valida: boolean }[];
}

/** Hoy en la zona horaria de Lima (AAAA-MM-DD). */
export function hoyLima(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

// ---------------------------------------------------------------------------
// Valores
// ---------------------------------------------------------------------------

type Lectura<T> = { valor: T } | { error: string };

function fechaValida(a: number, m: number, d: number): boolean {
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}
const iso = (a: number, m: number, d: number) =>
  `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function leerFecha(t: string, hoy: string): Lectura<string> {
  let a: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (r) [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return { error: "Fecha con formato no válido: use AAAA-MM-DD." };
  if (!fechaValida(a, m, d)) return { error: "La fecha no existe en el calendario." };
  const f = iso(a, m, d);
  if (a < 2000) return { error: "Fecha fuera de rango (anterior al año 2000)." };
  if (f > hoy) return { error: "La fecha es futura: no se aceptan registros posteriores a hoy." };
  return { valor: f };
}

export function leerPeriodo(t: string, hoy: string): Lectura<string> {
  let r = /^(\d{4})-(\d{1,2})$/.exec(t);
  let a: number, m: number;
  if (r) [a, m] = [Number(r[1]), Number(r[2])];
  else if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) {
    if (Number(r[3]) !== 1) return { error: "El periodo es un mes: use AAAA-MM (o el día 01)." };
    [a, m] = [Number(r[1]), Number(r[2])];
  } else return { error: "Periodo con formato no válido: use AAAA-MM." };
  if (m < 1 || m > 12) return { error: "El mes del periodo no existe." };
  if (a < 2000) return { error: "Periodo fuera de rango (anterior al año 2000)." };
  const p = iso(a, m, 1);
  if (p > hoy.slice(0, 8) + "01") return { error: "El periodo es futuro." };
  return { valor: p };
}

export function leerNumero(t: string, entero: boolean, comaDecimal: boolean): Lectura<number> {
  const v = comaDecimal ? t.replace(",", ".") : t;
  if (/^-\d/.test(v)) return { error: "No puede ser negativo." };
  if (!/^\d+(\.\d+)?$/.test(v))
    return {
      error: /[.,]\d{3}([.,]|$)/.test(t)
        ? "Número no válido: no use separador de miles."
        : "Debe ser un número.",
    };
  const n = Number(v);
  if (entero && !Number.isInteger(n)) return { error: "Debe ser un número entero." };
  if (n > MAX_NUMERO) return { error: "Valor demasiado grande." };
  return { valor: n };
}

// ---------------------------------------------------------------------------
// Fila
// ---------------------------------------------------------------------------

export interface ResultadoFila {
  fila: FilaNormalizada | null;
  errores: { columna: string; valor: string; motivo: string }[];
}

/**
 * Valida una fila (valores como texto, por nombre de columna de la plantilla).
 * Devuelve la fila normalizada para la base de datos o la lista de errores.
 */
export function validarRegistro(
  destino: Destino,
  registro: Record<string, string>,
  ctx: ContextoValidacion,
  comaDecimal = false,
): ResultadoFila {
  const def = CARGAS[destino];
  const errores: ResultadoFila["errores"] = [];
  const fila: FilaNormalizada = {};
  const error = (c: ColumnaPlantilla | string, motivo: string) => {
    const id = typeof c === "string" ? c : c.id;
    errores.push({ columna: id, valor: registro[id] ?? "", motivo });
  };

  for (const col of def.columnas) {
    const t = (registro[col.id] ?? "").trim();
    if (t === "") {
      error(col, "Dato obligatorio vacío.");
      continue;
    }
    switch (col.tipo) {
      case "establecimiento": {
        const id = t.toLowerCase();
        if (id === "red") error(col, "La Red es un consolidado calculado: registre los datos de cada establecimiento.");
        else if (!ctx.establecimientos.some((e) => e.id === id))
          error(col, `Establecimiento inexistente. Válidos: ${ctx.establecimientos.map((e) => e.id).join(", ")}.`);
        else if (ctx.rol === "operativo" && id !== ctx.establecimientoUsuario)
          error(col, "Su rol solo puede registrar datos de su propio establecimiento.");
        else fila.establecimiento_id = id;
        break;
      }
      case "texto":
        if (t.length > 80) error(col, "Texto demasiado largo (máximo 80 caracteres).");
        else if (/^\d{8}$/.test(t)) error(col, "Parece un número de DNI: no se aceptan datos personales.");
        else fila[col.id] = t;
        break;
      case "medicamento": {
        const codigo = t.toUpperCase();
        if (!ctx.medicamentos.includes(codigo)) error(col, "El código no existe en el catálogo de medicamentos.");
        else fila[col.id] = codigo;
        break;
      }
      case "fecha": {
        const r = leerFecha(t, ctx.hoy);
        if ("error" in r) error(col, r.error);
        else fila[col.id] = r.valor;
        break;
      }
      case "periodo": {
        const r = leerPeriodo(t, ctx.hoy);
        if ("error" in r) error(col, r.error);
        else fila[col.id] = r.valor;
        break;
      }
      case "entero":
      case "decimal": {
        const r = leerNumero(t, col.tipo === "entero", comaDecimal);
        if ("error" in r) error(col, r.error);
        else fila[col.id] = r.valor;
        break;
      }
    }
  }

  // Coherencia entre columnas (solo si las columnas involucradas son válidas).
  const n = (c: string) => (typeof fila[c] === "number" ? (fila[c] as number) : null);
  if (destino === "camas") {
    const tot = n("camas_totales"), ocu = n("camas_ocupadas");
    if (tot !== null && ocu !== null && ocu > tot)
      error("camas_ocupadas", "Las camas ocupadas no pueden superar las camas totales.");
    const egr = n("egresos"), dias = n("dias_estancia");
    if (egr === 0 && dias !== null && dias > 0)
      error("dias_estancia", "Sin egresos, los días de estancia deben ser 0.");
  }
  if (destino === "citas") {
    const prog = n("citas_programadas"), ina = n("inasistencias");
    if (prog !== null && ina !== null && ina > prog)
      error("inasistencias", "Las inasistencias no pueden superar las citas programadas.");
    const otor = n("citas_otorgadas"), dias = n("suma_dias_espera");
    if (otor === 0 && dias !== null && dias > 0)
      error("suma_dias_espera", "Sin citas otorgadas, la suma de días de espera debe ser 0.");
  }

  return errores.length ? { fila: null, errores } : { fila, errores };
}

/** Clave natural de una fila normalizada (misma clave = misma fila en la base). */
export function claveNatural(destino: Destino, fila: FilaNormalizada): string {
  return CARGAS[destino].clave
    .map((c) => String(fila[c === "establecimiento" ? "establecimiento_id" : c]).toLowerCase())
    .join("|");
}

// ---------------------------------------------------------------------------
// Archivo
// ---------------------------------------------------------------------------

const rechazo = (errorGeneral: string, extra: Partial<ResultadoValidacion> = {}): ResultadoValidacion => ({
  ok: false,
  errorGeneral,
  encabezados: [],
  total: 0,
  validas: [],
  invalidas: 0,
  errores: [{ fila: null, columna: null, motivo: errorGeneral }],
  muestra: [],
  ...extra,
});

export function validarArchivo(
  destino: Destino,
  bytes: Uint8Array,
  ctx: ContextoValidacion,
): ResultadoValidacion {
  const def = CARGAS[destino];
  if (!puedeCargar(ctx.rol, destino))
    return rechazo(`Su rol no puede cargar datos de ${def.titulo.toLowerCase()}.`);
  if (ctx.rol === "operativo" && !ctx.establecimientoUsuario)
    return rechazo("Su usuario no tiene un establecimiento asignado. Pida al administrador que se lo asigne.");
  if (bytes.byteLength === 0) return rechazo("El archivo está vacío.");
  if (bytes.byteLength > LIMITE_BYTES) return rechazo("El archivo supera el límite de 2 MB.");

  const texto = decodificarUtf8(bytes);
  if (texto === null)
    return rechazo("El archivo no está en UTF-8. En Excel, guárdelo como «CSV UTF-8 (delimitado por comas)».");

  const csv = parsearCsv(texto);
  if (!csv.ok) return rechazo(csv.error);

  const encabezados = csv.encabezados.map(normalizarEncabezado);

  // Protección de datos personales (Ley 29733): ni una columna sospechosa.
  const personales = csv.encabezados.filter((_, i) =>
    COLUMNAS_PERSONALES.some((p) => encabezados[i].includes(p)),
  );
  if (personales.length)
    return rechazo(
      `El archivo contiene columnas de datos personales (${personales.join(", ")}). ` +
        "Por la Ley 29733 de protección de datos personales solo se aceptan datos agregados.",
      { encabezados: csv.encabezados },
    );

  const esperadas = def.columnas.map((c) => c.id);
  const faltan = esperadas.filter((c) => !encabezados.includes(c));
  const sobran = csv.encabezados.filter((_, i) => !esperadas.includes(encabezados[i]));
  const repetidas = encabezados.filter((c, i) => encabezados.indexOf(c) !== i);
  if (faltan.length || sobran.length || repetidas.length)
    return rechazo(
      [
        faltan.length && `Faltan columnas obligatorias: ${faltan.join(", ")}.`,
        sobran.length && `Columnas no reconocidas: ${sobran.join(", ")}.`,
        repetidas.length && `Columnas repetidas: ${[...new Set(repetidas)].join(", ")}.`,
        "Descargue la plantilla para ver las columnas esperadas.",
      ]
        .filter(Boolean)
        .join(" "),
      { encabezados: csv.encabezados },
    );

  if (!csv.filas.length) return rechazo("El archivo no tiene filas de datos.", { encabezados: csv.encabezados });
  if (csv.filas.length > LIMITE_FILAS)
    return rechazo(`El archivo tiene ${csv.filas.length.toLocaleString("es-PE")} filas: el límite es 5,000.`, {
      encabezados: csv.encabezados,
    });

  const errores: ErrorFila[] = [];
  const agregarError = (e: ErrorFila) => {
    if (errores.length < MAX_ERRORES) errores.push(e);
  };
  const validas: FilaNormalizada[] = [];
  const vistas = new Map<string, number>();
  const muestra: ResultadoValidacion["muestra"] = [];
  let invalidas = 0;

  for (const { linea, celdas } of csv.filas) {
    let valida = false;
    if (celdas.length !== encabezados.length) {
      agregarError({
        fila: linea,
        columna: null,
        motivo: `La fila tiene ${celdas.length} columnas; se esperaban ${encabezados.length}.`,
      });
    } else {
      const registro = Object.fromEntries(encabezados.map((c, i) => [c, celdas[i]]));
      const r = validarRegistro(destino, registro, ctx, csv.separador === ";");
      if (r.fila) {
        const clave = claveNatural(destino, r.fila);
        const previa = vistas.get(clave);
        if (previa !== undefined) {
          agregarError({
            fila: linea,
            columna: def.clave.join(" + "),
            motivo: `Fila duplicada: repite la clave de la fila ${previa}.`,
          });
        } else {
          vistas.set(clave, linea);
          validas.push(r.fila);
          valida = true;
        }
      } else {
        for (const e of r.errores) agregarError({ fila: linea, ...e });
      }
    }
    if (!valida) invalidas++;
    if (muestra.length < MUESTRA) muestra.push({ fila: linea, valores: celdas, valida });
  }

  return {
    ok: true,
    separador: csv.separador,
    encabezados: csv.encabezados,
    total: csv.filas.length,
    validas,
    invalidas,
    errores,
    muestra,
  };
}
