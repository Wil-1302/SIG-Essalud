import type { Estado } from "./indicadores";

/** Definición de una columna de reporte (genérica sobre el tipo de fila F). */
export interface ColumnaReporte<F> {
  id: string;
  titulo: string;
  numerica?: boolean;
  /** Valor crudo: se usa para ordenar y, en columnas numéricas, para el CSV. */
  valor: (f: F) => string | number | null;
  /** Texto mostrado en pantalla (formato es-PE). */
  texto: (f: F) => string;
  /** Si se indica, la celda se muestra como etiqueta de color (semáforo). */
  semaforo?: (f: F) => Estado;
}

export interface Orden {
  col: string;
  asc: boolean;
}

/** Severidad del semáforo, para ordenar la columna de estado. */
export const SEVERIDAD_ESTADO: Record<Estado, number> = { na: 0, verde: 1, ambar: 2, rojo: 3 };

const sinTildes = (t: string) =>
  t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Filtra filas cuyo texto visible (en cualquier columna) contenga la búsqueda. */
export function filtrarPorTexto<F>(filas: F[], columnas: ColumnaReporte<F>[], q: string): F[] {
  const buscado = sinTildes(q.trim());
  if (!buscado) return filas;
  return filas.filter((f) => columnas.some((c) => sinTildes(c.texto(f)).includes(buscado)));
}

/** Ordena por una columna; los vacíos (null) van siempre al final. */
export function ordenarFilas<F>(filas: F[], columnas: ColumnaReporte<F>[], orden: Orden): F[] {
  const col = columnas.find((c) => c.id === orden.col);
  if (!col) return filas;
  return [...filas].sort((a, b) => {
    const va = col.valor(a);
    const vb = col.valor(b);
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    const r =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb), "es");
    return orden.asc ? r : -r;
  });
}

function celdaCsv(v: string | number | null): string {
  if (v === null) return "";
  const t = String(v);
  return /[",;\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/**
 * CSV separado por comas. Los números van sin separador de miles y con punto
 * decimal (valor crudo); los textos y estados, tal como se ven en pantalla.
 */
export function generarCsv<F>(filas: F[], columnas: ColumnaReporte<F>[]): string {
  const cabecera = columnas.map((c) => celdaCsv(c.titulo)).join(",");
  const cuerpo = filas.map((f) =>
    columnas
      .map((c) => {
        const v = c.valor(f);
        return celdaCsv(c.numerica && typeof v === "number" ? v : c.texto(f));
      })
      .join(","),
  );
  return [cabecera, ...cuerpo].join("\r\n");
}

/** Descarga el CSV con BOM UTF-8 para que Excel muestre bien las tildes. */
export function descargarCsv(contenido: string, nombreArchivo: string) {
  const blob = new Blob(["﻿" + contenido], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Fecha local en formato AAAA-MM-DD (para nombres de archivo). */
export function fechaArchivo(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
