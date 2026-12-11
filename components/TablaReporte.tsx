import { COLOR_ESTADO } from "@/lib/indicadores";
import type { ColumnaReporte, Orden } from "@/lib/reportes";

interface Props<F> {
  columnas: ColumnaReporte<F>[];
  /** Filas ya filtradas y ordenadas. */
  filas: F[];
  claveFila: (f: F) => string;
  orden: Orden;
  onOrdenar: (col: string) => void;
  mensajeVacio?: string;
}

export default function TablaReporte<F>({
  columnas,
  filas,
  claveFila,
  orden,
  onOrdenar,
  mensajeVacio = "No hay resultados con los filtros aplicados.",
}: Props<F>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm print:overflow-visible print:shadow-none">
      <table className="w-full min-w-[640px] text-sm print:min-w-0 print:text-xs">
        <thead className="bg-[#e7f5fc] text-xs uppercase tracking-wide text-[#045a8f]">
          <tr>
            {columnas.map((c) => {
              const activa = orden.col === c.id;
              return (
                <th
                  key={c.id}
                  scope="col"
                  aria-sort={activa ? (orden.asc ? "ascending" : "descending") : "none"}
                  className={`px-3 py-2 font-semibold ${c.numerica ? "text-right" : "text-left"}`}
                >
                  <button
                    type="button"
                    onClick={() => onOrdenar(c.id)}
                    className={`inline-flex items-center gap-1 uppercase hover:text-[#0093d0] ${
                      c.numerica ? "flex-row-reverse" : ""
                    }`}
                  >
                    {c.titulo}
                    <span aria-hidden className={`print:hidden ${activa ? "" : "opacity-30"}`}>
                      {activa && orden.asc ? "▲" : "▼"}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">
          {filas.map((f) => (
            <tr key={claveFila(f)} className="break-inside-avoid">
              {columnas.map((c) => {
                const estado = c.semaforo?.(f);
                return (
                  <td
                    key={c.id}
                    className={`px-3 py-2 ${c.numerica ? "text-right" : "text-left"}`}
                  >
                    {estado ? (
                      <span
                        className="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold text-white [print-color-adjust:exact]"
                        style={{ backgroundColor: COLOR_ESTADO[estado] }}
                      >
                        {c.texto(f)}
                      </span>
                    ) : (
                      c.texto(f)
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          {filas.length === 0 && (
            <tr>
              <td colSpan={columnas.length} className="px-4 py-8 text-center text-[#5f7079]">
                {mensajeVacio}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
