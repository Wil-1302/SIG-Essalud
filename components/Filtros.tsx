import {
  ESTABLECIMIENTOS,
  NIVELES,
  type EstablecimientoId,
  type Nivel,
} from "@/data/kpis";

interface Props {
  nivel: Nivel | "todos";
  establecimiento: EstablecimientoId;
  onNivel: (n: Nivel | "todos") => void;
  onEstablecimiento: (e: EstablecimientoId) => void;
}

export default function Filtros({ nivel, establecimiento, onNivel, onEstablecimiento }: Props) {
  const opciones: { id: Nivel | "todos"; nombre: string }[] = [
    { id: "todos", nombre: "Todos" },
    ...NIVELES,
  ];

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-end md:justify-between">
      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5f7079]">
          Nivel gerencial
        </legend>
        <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-[#0093d0]">
          {opciones.map((o) => {
            const activo = nivel === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => onNivel(o.id)}
                aria-pressed={activo}
                className={`px-4 py-2 text-sm font-medium transition ${
                  activo ? "bg-[#045a8f] text-white" : "bg-white text-[#045a8f] hover:bg-[#e7f5fc]"
                }`}
              >
                {o.nombre}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="flex flex-col">
        <span className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5f7079]">
          Establecimiento
        </span>
        <select
          value={establecimiento}
          onChange={(e) => onEstablecimiento(e.target.value as EstablecimientoId)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30 md:min-w-72"
        >
          {ESTABLECIMIENTOS.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
