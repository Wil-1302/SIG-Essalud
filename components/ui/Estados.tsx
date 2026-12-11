/** Estados de carga (esqueletos), error, vacío y acceso denegado. */
import Link from "next/link";
import { IconoAlerta, IconoCandado, IconoSubir, IconoVacio } from "./Iconos";

/** Bloque de esqueleto con destello. */
export function Esqueleto({ className = "" }: { className?: string }) {
  return <div className={`esqueleto ${className}`} aria-hidden="true" />;
}

/** Esqueleto con la forma del tablero: filtros, 8 tarjetas y 2 gráficos. */
export function EsqueletoTablero() {
  return (
    <div className="space-y-6" role="status" aria-label="Cargando indicadores">
      <Esqueleto className="h-24" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Esqueleto key={i} className="h-40" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Esqueleto className="h-96" />
        <Esqueleto className="h-96" />
      </div>
      <span className="sr-only">Cargando indicadores…</span>
    </div>
  );
}

/** Esqueleto genérico: encabezado y tabla. */
export function EsqueletoTabla({ texto = "Cargando datos…" }: { texto?: string }) {
  return (
    <div className="space-y-4" role="status" aria-label={texto}>
      <Esqueleto className="h-20" />
      <Esqueleto className="h-12" />
      {Array.from({ length: 6 }, (_, i) => (
        <Esqueleto key={i} className="h-10" />
      ))}
      <span className="sr-only">{texto}</span>
    </div>
  );
}

/** Compatibilidad: carga genérica. */
export function Cargando({ texto = "Cargando datos…" }: { texto?: string }) {
  return <EsqueletoTabla texto={texto} />;
}

export function ErrorDatos({ mensaje }: { mensaje: string }) {
  return (
    <div role="alert" className="vidrio entrada flex gap-3 border-peligro/40 p-5">
      <IconoAlerta className="mt-0.5 h-5 w-5 shrink-0 text-peligro" />
      <div>
        <p className="font-semibold text-peligro">No se pudieron cargar los datos</p>
        <p className="mt-1 text-sm text-suave">{mensaje}</p>
        <p className="mt-2 text-xs text-tenue">
          Recargue la página. Si el problema continúa, contacte al administrador.
        </p>
      </div>
    </div>
  );
}

export function Vacio({
  titulo,
  children,
  enlaceCarga = false,
}: {
  titulo: string;
  children?: React.ReactNode;
  /** Muestra el enlace a /datos (solo a roles que pueden cargar). */
  enlaceCarga?: boolean;
}) {
  return (
    <div className="vidrio entrada flex flex-col items-center p-10 text-center">
      <IconoVacio className="h-10 w-10 text-marca-celeste" />
      <p className="mt-3 text-lg font-semibold text-texto">{titulo}</p>
      {children && <div className="mt-1 max-w-md text-sm text-suave">{children}</div>}
      {enlaceCarga && (
        <Link href="/datos" className="boton boton-primario mt-5">
          <IconoSubir className="h-4 w-4" />
          Cargar datos
        </Link>
      )}
    </div>
  );
}

export function AccesoDenegado({
  mensaje = "Esta sección es solo para el rol Administrador.",
}: {
  mensaje?: string;
}) {
  return (
    <div className="vidrio entrada flex flex-col items-center p-10 text-center">
      <IconoCandado className="h-10 w-10 text-peligro" />
      <p className="mt-3 text-lg font-semibold text-peligro">Acceso denegado</p>
      <p className="mt-1 text-sm text-suave">{mensaje}</p>
    </div>
  );
}
