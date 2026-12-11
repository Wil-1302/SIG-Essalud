import type { ErrorFila } from "@/lib/carga/validar";
import { descargarCsv, fechaArchivo, generarCsv, type ColumnaReporte } from "@/lib/reportes";

/** Evita que Excel interprete como fórmula un valor del archivo (inyección CSV). */
const seguro = (v: string | undefined) => (v && /^[=+\-@\t\r]/.test(v) ? `'${v}` : (v ?? ""));

const COLUMNAS: ColumnaReporte<ErrorFila>[] = [
  { id: "fila", titulo: "fila", numerica: true, valor: (e) => e.fila, texto: (e) => (e.fila === null ? "" : String(e.fila)) },
  { id: "columna", titulo: "columna", valor: (e) => e.columna, texto: (e) => e.columna ?? "" },
  { id: "valor", titulo: "valor", valor: (e) => seguro(e.valor), texto: (e) => seguro(e.valor) },
  { id: "motivo", titulo: "motivo", valor: (e) => e.motivo, texto: (e) => e.motivo },
];

/** CSV de errores por fila (fila, columna, valor, motivo). */
export const csvErrores = (errores: ErrorFila[]) => generarCsv(errores, COLUMNAS);

export function descargarErrores(errores: ErrorFila[], destino: string) {
  descargarCsv(csvErrores(errores), `errores-${destino}-${fechaArchivo()}.csv`);
}
