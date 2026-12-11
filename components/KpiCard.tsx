import { CLASE_PASTILLA, COLOR_ESTADO, ETIQUETA_ESTADO, type Estado } from "@/lib/indicadores";
import NumeroAnimado from "./ui/NumeroAnimado";

interface Props {
  titulo: string;
  /** Valor ya formateado (es-PE). */
  valor: string;
  /** Si se indica, el número cuenta desde 0 hasta este valor. */
  numero?: number | null;
  decimales?: number;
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
  /** Posición para la entrada escalonada. */
  indice?: number;
}

export default function KpiCard({
  titulo,
  valor,
  numero,
  decimales = 0,
  unidad,
  meta,
  estado,
  detalle,
  seleccionado = false,
  onSelect,
  indice = 0,
}: Props) {
  const color = estado ? COLOR_ESTADO[estado] : "#3eb9e6";
  const mostrarUnidad = unidad && valor !== "N/A";
  const animar = typeof numero === "number";

  const contenido = (
    <>
      {/* Franja de color del semáforo */}
      <span
        aria-hidden="true"
        className="absolute inset-x-4 top-0 h-[3px] rounded-b-full"
        style={{ background: color, boxShadow: `0 0 14px ${color}` }}
      />
      <h2 className="text-sm font-semibold leading-snug text-marca-claro">{titulo}</h2>

      <p className="mt-3 text-3xl font-bold tracking-tight text-white">
        <span className="sr-only">{`${valor}${mostrarUnidad ? ` ${unidad}` : ""}`}</span>
        {animar ? <NumeroAnimado valor={numero} decimales={decimales} /> : <span aria-hidden="true">{valor}</span>}
        {mostrarUnidad && (
          <span aria-hidden="true" className="ml-1 text-base font-medium text-suave">
            {unidad}
          </span>
        )}
      </p>

      <div className="mt-auto space-y-2 pt-4 text-xs text-suave">
        {meta && (
          <p>
            <span className="font-medium text-tenue">Meta:</span> {meta}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          {estado ? <span className={CLASE_PASTILLA[estado]}>{ETIQUETA_ESTADO[estado]}</span> : <span />}
          {detalle && <span className="text-right text-tenue">{detalle}</span>}
        </div>
      </div>
    </>
  );

  const clases = `vidrio brillo elevable entrada flex h-full flex-col overflow-hidden p-5 text-left ${
    seleccionado ? "ring-2 ring-marca-celeste/70" : ""
  }`;
  const estilo = { "--i": indice } as React.CSSProperties;

  if (!onSelect) {
    return (
      <div className={clases} style={estilo}>
        {contenido}
      </div>
    );
  }

  return (
    <button type="button" onClick={onSelect} aria-pressed={seleccionado} className={clases} style={estilo}>
      {contenido}
    </button>
  );
}
