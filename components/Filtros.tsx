import { useId } from "react";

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
  const id = useId();
  return (
    <div className="vidrio flex flex-col gap-4 p-4 md:flex-row md:flex-wrap md:items-end md:justify-between">
      {segmento ? (
        <fieldset className="min-w-0">
          <legend className="etiqueta">{segmento.etiqueta}</legend>
          <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
            {segmento.opciones.map((o) => {
              const activo = segmento.valor === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => segmento.onChange(o.id)}
                  aria-pressed={activo}
                  className={`boton px-3.5 py-1.5 ${
                    activo ? "boton-primario" : "text-suave hover:bg-white/5 hover:text-white"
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
          <div className="flex flex-col">
            <label htmlFor={`${id}-busqueda`} className="etiqueta">
              {busqueda.etiqueta}
            </label>
            <input
              id={`${id}-busqueda`}
              type="search"
              value={busqueda.valor}
              placeholder={busqueda.placeholder}
              onChange={(e) => busqueda.onChange(e.target.value)}
              className="campo h-10 md:min-w-56"
            />
          </div>
        )}

        {selector && (
          <div className="flex flex-col">
            <label htmlFor={`${id}-selector`} className="etiqueta">
              {selector.etiqueta}
            </label>
            <select
              id={`${id}-selector`}
              value={selector.valor}
              onChange={(e) => selector.onChange(e.target.value as B)}
              className="campo h-10 md:min-w-72"
            >
              {selector.opciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
