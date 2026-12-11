/** Mensajes de estado reutilizables para las páginas que leen de la base de datos. */

export function Cargando({ texto = "Cargando datos…" }: { texto?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-6 text-sm text-[#5f7079]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0093d0] border-t-transparent" />
      {texto}
    </div>
  );
}

export function ErrorDatos({ mensaje }: { mensaje: string }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-[#c1443a]/40 bg-[#c1443a]/10 p-4 text-sm text-[#c1443a]"
    >
      <p className="font-semibold">No se pudieron cargar los datos</p>
      <p className="mt-1">{mensaje}</p>
    </div>
  );
}

export function AccesoDenegado() {
  return (
    <div className="rounded-lg border border-[#c1443a]/40 bg-white p-10 text-center">
      <p className="text-lg font-semibold text-[#c1443a]">Acceso denegado</p>
      <p className="mt-1 text-sm text-[#5f7079]">
        Esta sección es solo para el rol Administrador.
      </p>
    </div>
  );
}
