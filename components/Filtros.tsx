export interface Opcion<T extends string> {
  id: T;
  nombre: string;
}

interface Control<T extends string> {
  etiqueta: string;
  opciones: Opcion<T>[];
  valor: T;
  onChange: (v: T) => void;
}

interface Props<A extends string, B extends string> {
  /** Grupo de botones (p. ej. nivel gerencial o estado). */
  segmento?: Control<A>;
  /** Lista desplegable (p. ej. establecimiento). */
  selector?: Control<B>;
  /** Cuadro de búsqueda por texto. */
  busqueda?: {
    etiqueta: string;
    valor: string;
    placeholder?: string;
    onChange: (v: string) => void;
  };
}

export default function Filtros<A extends string, B extends string>({
  segmento,
  selector,
  busqueda,
}: Props<A, B>) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:flex-wrap md:items-end md:justify-between">
      {segmento ? (
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5f7079]">
            {segmento.etiqueta}
          </legend>
          <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-[#0093d0]">
            {segmento.opciones.map((o) => {
              const activo = segmento.valor === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => segmento.onChange(o.id)}
                  aria-pressed={activo}
                  className={`px-4 py-2 text-sm font-medium transition ${
                    activo
                      ? "bg-[#045a8f] text-white"
                      : "bg-white text-[#045a8f] hover:bg-[#e7f5fc]"
                  }`}
                >
                  {o.nombre}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <span />
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
      {busqueda && (
        <label className="flex flex-col">
          <span className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5f7079]">
            {busqueda.etiqueta}
          </span>
          <input
            type="search"
            value={busqueda.valor}
            placeholder={busqueda.placeholder}
            onChange={(e) => busqueda.onChange(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30 md:min-w-56"
          />
        </label>
      )}

      {selector && (
        <label className="flex flex-col">
          <span className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5f7079]">
            {selector.etiqueta}
          </span>
          <select
            value={selector.valor}
            onChange={(e) => selector.onChange(e.target.value as B)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30 md:min-w-72"
          >
            {selector.opciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      </div>
    </div>
  );
}
