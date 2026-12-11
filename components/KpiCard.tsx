import { COLOR_ESTADO, ETIQUETA_ESTADO, type Estado } from "@/lib/indicadores";

interface Props {
  titulo: string;
  /** Valor ya formateado (es-PE). */
  valor: string;
  unidad?: string;
  /** Texto de la meta; si se omite, no se muestra la línea de meta. */
  meta?: string;
  /** Estado del semáforo; si se omite, la tarjeta es solo informativa. */
  estado?: Estado;
  /** Texto pequeño a la derecha del pie (p. ej. frecuencia). */
  detalle?: string;
  seleccionado?: boolean;
  /** Si se indica, la tarjeta es un botón seleccionable. */
  onSelect?: () => void;
}

export default function KpiCard({
  titulo,
  valor,
  unidad,
  meta,
  estado,
  detalle,
  seleccionado = false,
  onSelect,
}: Props) {
  const color = estado ? COLOR_ESTADO[estado] : "#0093d0";
  const mostrarUnidad = unidad && valor !== "N/A";

  const contenido = (
    <>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold leading-snug text-[#045a8f]">{titulo}</h3>
        {estado && (
          <span
            className="mt-1 inline-block h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
            title={ETIQUETA_ESTADO[estado]}
            aria-hidden
          />
        )}
      </div>

      <p className="mt-3 text-3xl font-bold tabular-nums text-slate-800">
        {valor}
        {mostrarUnidad && (
          <span className="ml-1 text-base font-medium text-[#5f7079]">{unidad}</span>
        )}
      </p>

      <div className="mt-auto pt-3 text-xs text-[#5f7079]">
        {meta && (
          <p>
            <span className="font-medium">Meta:</span> {meta}
          </p>
        )}
        <p className="mt-1 flex items-center justify-between gap-2">
          {estado ? (
            <span style={{ color }} className="font-semibold">
              {ETIQUETA_ESTADO[estado]}
            </span>
          ) : (
            <span />
          )}
          {detalle && <span className="text-right">{detalle}</span>}
        </p>
      </div>
    </>
  );

  const clases = `flex h-full flex-col rounded-lg border bg-white p-4 text-left shadow-sm ${
    seleccionado ? "border-[#0093d0] ring-2 ring-[#0093d0]" : "border-slate-200"
  }`;
  const estilo = { borderTopColor: color, borderTopWidth: 4 };

  if (!onSelect) {
    return (
      <div className={clases} style={estilo}>
        {contenido}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={seleccionado}
      className={`${clases} transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0093d0]`}
      style={estilo}
    >
      {contenido}
    </button>
  );
}
