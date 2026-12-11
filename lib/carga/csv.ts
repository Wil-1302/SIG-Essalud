/**
 * Lectura de CSV sin dependencias: UTF-8 con o sin BOM, separador coma o
 * punto y coma (se detecta en el encabezado), comillas dobles con
 * separadores, saltos de línea y comillas escapadas ("") dentro.
 */

export type Separador = "," | ";";

export interface FilaCsv {
  /** Línea del archivo donde empieza la fila (el encabezado es la línea 1). */
  linea: number;
  celdas: string[];
}

export type CsvParseado =
  | { ok: true; separador: Separador; encabezados: string[]; filas: FilaCsv[] }
  | { ok: false; error: string };

/** Decodifica UTF-8 estricto (null si los bytes no son UTF-8 válido) y quita el BOM. */
export function decodificarUtf8(bytes: Uint8Array): string | null {
  try {
    const texto = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  } catch {
    return null;
  }
}

/** Separador del encabezado: el que más aparece fuera de comillas. */
export function detectarSeparador(texto: string): Separador {
  let comas = 0;
  let puntoComas = 0;
  let enComillas = false;
  for (const c of texto) {
    if (c === '"') enComillas = !enComillas;
    else if (!enComillas && (c === "\n" || c === "\r")) break;
    else if (!enComillas && c === ",") comas++;
    else if (!enComillas && c === ";") puntoComas++;
  }
  return puntoComas > comas ? ";" : ",";
}

export function parsearCsv(entrada: string): CsvParseado {
  const texto = entrada.charCodeAt(0) === 0xfeff ? entrada.slice(1) : entrada;
  const sep = detectarSeparador(texto);
  const registros: FilaCsv[] = [];

  let celdas: string[] = [];
  let celda = "";
  let enComillas = false;
  let linea = 1;
  let inicio = 1;

  const cerrarCelda = () => {
    celdas.push(celda.trim());
    celda = "";
  };
  const cerrarFila = () => {
    cerrarCelda();
    // Las filas completamente vacías se ignoran.
    if (celdas.some((c) => c !== "")) registros.push({ linea: inicio, celdas });
    celdas = [];
  };

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (enComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          celda += '"';
          i++;
        } else enComillas = false;
      } else {
        if (c === "\n") linea++;
        celda += c;
      }
    } else if (c === '"') {
      enComillas = true;
    } else if (c === sep) {
      cerrarCelda();
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      cerrarFila();
      linea++;
      inicio = linea;
    } else {
      celda += c;
    }
  }
  if (enComillas) return { ok: false, error: `Hay comillas sin cerrar a partir de la línea ${inicio}.` };
  if (celda !== "" || celdas.length) cerrarFila();

  if (!registros.length) return { ok: false, error: "El archivo está vacío." };
  const [encabezado, ...filas] = registros;
  return { ok: true, separador: sep, encabezados: encabezado.celdas, filas };
}

/** Normaliza un encabezado: minúsculas, sin tildes, espacios y guiones → "_". */
export function normalizarEncabezado(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
}
