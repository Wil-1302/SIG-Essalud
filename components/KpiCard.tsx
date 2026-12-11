import type { Kpi } from "@/data/kpis";
import { COLOR_ESTADO, ETIQUETA_ESTADO, formatear, type Estado } from "@/lib/indicadores";

interface Props {
  kpi: Kpi;
  valor: number | null;
  estado: Estado;
  seleccionado: boolean;
  onSelect: () => void;
}

export default function KpiCard({ kpi, valor, estado, seleccionado, onSelect }: Props) {
  const color = COLOR_ESTADO[estado];
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={seleccionado}
      className={`flex h-full flex-col rounded-lg border bg-white p-4 text-left shadow-sm transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0093d0] ${
        seleccionado ? "border-[#0093d0] ring-2 ring-[#0093d0]" : "border-slate-200"
      }`}
      style={{ borderTopColor: color, borderTopWidth: 4 }}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold leading-snug text-[#045a8f]">{kpi.nombre}</h3>
        <span
          className="mt-1 inline-block h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
          title={ETIQUETA_ESTADO[estado]}
          aria-hidden
        />
      </div>

      <p className="mt-3 text-3xl font-bold tabular-nums text-slate-800">
        {formatear(kpi, valor)}
        {valor !== null && (
          <span className="ml-1 text-base font-medium text-[#5f7079]">{kpi.unidad}</span>
        )}
      </p>

      <div className="mt-auto pt-3 text-xs text-[#5f7079]">
        <p>
          <span className="font-medium">Meta:</span> {kpi.metaTexto}
        </p>
        <p className="mt-1 flex items-center justify-between">
          <span style={{ color }} className="font-semibold">
            {ETIQUETA_ESTADO[estado]}
          </span>
          <span>{kpi.frecuencia}</span>
        </p>
      </div>
    </button>
  );
}
