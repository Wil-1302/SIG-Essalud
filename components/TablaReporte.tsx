import { CLASE_PASTILLA } from "@/lib/indicadores";
import type { ColumnaReporte, Orden } from "@/lib/reportes";

interface Props<F> {
  columnas: ColumnaReporte<F>[];
  /** Filas ya filtradas y ordenadas. */
  filas: F[];
  claveFila: (f: F) => string;
  orden: Orden;
  onOrdenar: (col: string) => void;
  mensajeVacio?: string;
  /** Descripción para lectores de pantalla. */
  titulo?: string;
}

export default function TablaReporte<F>({
  columnas,
  filas,
  claveFila,
  orden,
  onOrdenar,
  mensajeVacio = "No hay resultados con los filtros aplicados.",
  titulo,
}: Props<F>) {
  return (
    <div className="vidrio tabla-contenedor print:shadow-none">
      <table className="tabla min-w-[640px] print:min-w-0 print:text-xs">
        {titulo && <caption className="sr-only">{titulo}</caption>}
        <thead>
          <tr>
            {columnas.map((c) => {
              const activa = orden.col === c.id;
              return (
                <th
                  key={c.id}
                  scope="col"
                  aria-sort={activa ? (orden.asc ? "ascending" : "descending") : "none"}
                  className={c.numerica ? "text-right" : "text-left"}
                  style={{ textAlign: c.numerica ? "right" : "left" }}
                >
                  <button
                    type="button"
                    onClick={() => onOrdenar(c.id)}
                    className={`inline-flex items-center gap-1 rounded uppercase transition-colors hover:text-white ${
                      c.numerica ? "flex-row-reverse" : ""
                    }`}
                  >
                    {c.titulo}
                    <span aria-hidden="true" className={`print:hidden ${activa ? "text-marca-celeste" : "opacity-30"}`}>
                      {activa && orden.asc ? "▲" : "▼"}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {filas.map((f) => (
            <tr key={claveFila(f)} className="break-inside-avoid">
              {columnas.map((c) => {
                const estado = c.semaforo?.(f);
                return (
                  <td key={c.id} className={c.numerica ? "text-right" : "text-left"}>
                    {estado ? <span className={CLASE_PASTILLA[estado]}>{c.texto(f)}</span> : c.texto(f)}
                  </td>
                );
              })}
            </tr>
          ))}
          {filas.length === 0 && (
            <tr>
              <td colSpan={columnas.length} className="py-10 text-center text-suave">
                {mensajeVacio}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
