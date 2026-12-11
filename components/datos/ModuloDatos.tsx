"use client";

import { useState } from "react";
import type { Medicamento } from "@/lib/calculos";
import { CARGAS, type Destino } from "@/lib/carga/plantillas";
import type { ContextoValidacion } from "@/lib/carga/validar";
import type { Carga } from "@/lib/datos-origen";
import type { Establecimiento, Rol } from "@/lib/tipos";
import Filtros from "../Filtros";
import { IconoCandado } from "../ui/Iconos";
import FormularioManual from "./FormularioManual";
import HistorialCargas from "./HistorialCargas";
import PanelCarga from "./PanelCarga";

interface Props {
  rol: Rol;
  destinos: Destino[];
  establecimientoUsuario: string | null;
  /** Establecimientos que reciben datos (sin la Red). */
  establecimientos: Establecimiento[];
  medicamentos: Medicamento[];
  cargas: Carga[];
  hoy: string;
  verUsuarios: boolean;
}

export default function ModuloDatos(props: Props) {
  const { rol, destinos, establecimientoUsuario, establecimientos, medicamentos, cargas, hoy } = props;
  const [destino, setDestino] = useState<Destino>(destinos[0]);
  const def = CARGAS[destino];

  const ctx: ContextoValidacion = {
    hoy,
    rol,
    establecimientoUsuario,
    establecimientos: establecimientos.map((e) => ({ id: e.id, nombre: e.nombre })),
    medicamentos: medicamentos.map((m) => m.codigo),
  };
  const nombreEst = establecimientos.find((e) => e.id === establecimientoUsuario)?.nombre;

  return (
    <div className="space-y-6">
      <p className="vidrio flex items-start gap-2 rounded-xl px-4 py-3 text-sm text-suave">
        <IconoCandado className="mt-0.5 h-4 w-4 shrink-0 text-marca-celeste" />
        <span>
          Solo se aceptan <strong className="text-white">datos agregados</strong>: los archivos con
          columnas de datos personales (nombre, DNI, paciente, historia clínica…) se rechazan por la
          Ley 29733.
          {rol === "operativo" && nombreEst && (
            <>
              {" "}
              Como personal operativo, registra camas y stock de{" "}
              <strong className="text-white">{nombreEst}</strong>.
            </>
          )}
        </span>
      </p>

      <Filtros
        segmento={{
          etiqueta: "Fuente de datos",
          opciones: destinos.map((d) => ({ id: d, nombre: CARGAS[d].nombre })),
          valor: destino,
          onChange: setDestino,
        }}
      />

      <div className={def.manual ? "grid gap-6 xl:grid-cols-[1.4fr_1fr]" : ""}>
        <PanelCarga key={destino} destino={destino} />
        {def.manual && (
          <FormularioManual
            key={`manual-${destino}`}
            destino={destino}
            ctx={ctx}
            establecimientos={establecimientos.filter(
              (e) => rol !== "operativo" || e.id === establecimientoUsuario,
            )}
            medicamentos={medicamentos}
          />
        )}
      </div>

      <HistorialCargas
        destino={destino}
        cargas={cargas.filter((c) => c.destino === destino)}
        verUsuarios={props.verUsuarios}
      />
    </div>
  );
}
