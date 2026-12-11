"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cerrarSesion } from "@/lib/acciones/sesion";
import type { Rol } from "@/lib/tipos";
import Logo from "./ui/Logo";
import {
  IconoAdmin,
  IconoCama,
  IconoContraer,
  IconoDatos,
  IconoFarmacia,
  IconoMenu,
  IconoCerrar,
  IconoReportes,
  IconoSalir,
  IconoTablero,
} from "./ui/Iconos";

/** Páginas del menú; `roles` limita quién las ve (sin `roles`: todos). */
export const PAGINAS: { href: string; nombre: string; Icono: typeof IconoTablero; roles?: Rol[] }[] = [
  { href: "/", nombre: "Tablero", Icono: IconoTablero },
  { href: "/hospitalizacion", nombre: "Hospitalización", Icono: IconoCama },
  { href: "/farmacia", nombre: "Farmacia", Icono: IconoFarmacia },
  { href: "/reportes", nombre: "Reportes", Icono: IconoReportes },
  { href: "/datos", nombre: "Datos", Icono: IconoDatos, roles: ["responsable_datos", "administrador", "operativo"] },
  { href: "/administracion", nombre: "Administración", Icono: IconoAdmin, roles: ["administrador"] },
];

const PASO = 48; // alto de cada ítem (44px) + separación (4px)

// ---- Estado "colapsada" guardado en <html data-sidebar> y localStorage ----
const EVENTO = "sig-sidebar";
const suscribir = (cb: () => void) => {
  window.addEventListener(EVENTO, cb);
  return () => window.removeEventListener(EVENTO, cb);
};
const leerColapsada = () => document.documentElement.dataset.sidebar === "colapsada";

function alternarColapsada() {
  const nueva = !leerColapsada();
  if (nueva) document.documentElement.dataset.sidebar = "colapsada";
  else delete document.documentElement.dataset.sidebar;
  try {
    localStorage.setItem("sig-sidebar", nueva ? "colapsada" : "expandida");
  } catch {}
  window.dispatchEvent(new Event(EVENTO));
}

// ---- Pantalla móvil (< 768 px) ----
const MOVIL = "(max-width: 767px)";
const suscribirMovil = (cb: () => void) => {
  const mq = window.matchMedia(MOVIL);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

interface Props {
  rol: Rol;
  nombre: string;
  detalle: string;
}

export default function Sidebar({ rol, nombre, detalle }: Props) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const colapsada = useSyncExternalStore(suscribir, leerColapsada, () => false);
  const esMovil = useSyncExternalStore(suscribirMovil, () => window.matchMedia(MOVIL).matches, () => false);

  const paginas = PAGINAS.filter((p) => !p.roles || p.roles.includes(rol));
  const activo = paginas.findIndex((p) =>
    p.href === "/" ? pathname === "/" : pathname.startsWith(p.href),
  );
  const iniciales = nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  // Escape cierra el menú móvil.
  useEffect(() => {
    if (!abierto) return;
    const alPresionar = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [abierto]);

  return (
    <>
      {/* Barra superior (solo móvil) */}
      <div className="vidrio no-imprimir fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 rounded-none border-x-0 border-t-0 px-3 md:hidden">
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-label="Abrir menú"
          aria-expanded={abierto}
          aria-controls="menu-lateral"
          className="boton boton-secundario h-10 w-10 p-0"
        >
          <IconoMenu />
        </button>
        <Logo variante="icono" ancho={44} />
        <span className="truncate text-sm font-semibold">SIG EsSalud · Red Pasco</span>
      </div>

      {/* Fondo oscurecido del menú móvil */}
      <div
        aria-hidden="true"
        onClick={() => setAbierto(false)}
        className={`no-imprimir fixed inset-0 z-40 bg-black/60 transition-opacity duration-300 md:hidden ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        id="menu-lateral"
        aria-label="Menú principal"
        inert={esMovil && !abierto}
        className={`vidrio no-imprimir fixed inset-y-0 left-0 z-50 flex w-72 flex-col overflow-hidden rounded-none border-y-0 border-l-0 transition-transform duration-300 md:w-[var(--ancho-sidebar)] md:translate-x-0 md:rounded-r-2xl ${
          abierto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Marca */}
        <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-5">
          <Link href="/" className="block rounded-xl" onClick={() => setAbierto(false)} aria-label="Ir al Tablero">
            <span className="solo-expandida block">
              <Logo ancho={176} />
            </span>
            <span className="solo-colapsada block">
              <Logo variante="icono" ancho={36} />
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setAbierto(false)}
            aria-label="Cerrar menú"
            className="boton boton-secundario h-9 w-9 p-0 md:hidden"
          >
            <IconoCerrar />
          </button>
        </div>
        <p className="solo-expandida px-5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-suave">
          SIG · Red Asistencial Pasco
        </p>

        {/* Navegación con indicador deslizante */}
        <nav className="mt-5 flex-1 px-3" aria-label="Secciones">
          <ul className="relative space-y-1">
            <li
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-11 rounded-xl border border-marca-celeste/40 bg-gradient-to-r from-marca/45 to-marca-celeste/15 shadow-[0_0_20px_-6px_rgb(62_185_230/0.7)] transition-[transform,opacity] duration-300 ease-out"
              style={{
                transform: `translateY(${Math.max(activo, 0) * PASO}px)`,
                opacity: activo < 0 ? 0 : 1,
              }}
            />
            {paginas.map(({ href, nombre: etiqueta, Icono }, i) => {
              const actual = i === activo;
              return (
                <li key={href} className="relative">
                  <Link
                    href={href}
                    onClick={() => setAbierto(false)}
                    aria-current={actual ? "page" : undefined}
                    aria-label={colapsada && !esMovil ? etiqueta : undefined}
                    title={colapsada && !esMovil ? etiqueta : undefined}
                    className={`group flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                      actual ? "text-white" : "text-suave hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icono className={`h-5 w-5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${actual ? "text-marca-celeste" : ""}`} />
                    <span className="solo-expandida truncate">{etiqueta}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Usuario y sesión */}
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 px-1">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-marca to-marca-celeste text-xs font-bold text-white"
            >
              {iniciales}
            </span>
            <div className="solo-expandida min-w-0">
              <p className="truncate text-sm font-semibold">{nombre}</p>
              <p className="truncate text-xs text-suave">{detalle}</p>
            </div>
          </div>
          <form action={cerrarSesion} className="mt-3">
            <button
              type="submit"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="boton boton-secundario w-full justify-start px-3"
            >
              <IconoSalir className="h-5 w-5 shrink-0" />
              <span className="solo-expandida">Cerrar sesión</span>
            </button>
          </form>
          <button
            type="button"
            onClick={alternarColapsada}
            aria-label={colapsada ? "Expandir menú lateral" : "Contraer menú lateral"}
            aria-expanded={!colapsada}
            className="boton mt-2 hidden w-full justify-start px-3 text-suave hover:text-white md:flex"
          >
            <IconoContraer
              className={`h-5 w-5 shrink-0 transition-transform duration-300 ${colapsada ? "rotate-180" : ""}`}
            />
            <span className="solo-expandida text-xs">Contraer menú</span>
          </button>
        </div>
      </aside>
    </>
  );
}
