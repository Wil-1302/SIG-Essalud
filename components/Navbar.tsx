"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Páginas del menú; `soloAdmin` las muestra únicamente al rol administrador. */
export const PAGINAS = [
  { href: "/", nombre: "Tablero", soloAdmin: false },
  { href: "/hospitalizacion", nombre: "Hospitalización", soloAdmin: false },
  { href: "/farmacia", nombre: "Farmacia", soloAdmin: false },
  { href: "/reportes", nombre: "Reportes", soloAdmin: false },
  { href: "/administracion", nombre: "Administración", soloAdmin: true },
];

export default function Navbar({ esAdmin }: { esAdmin: boolean }) {
  const pathname = usePathname();
  const visibles = PAGINAS.filter((p) => esAdmin || !p.soloAdmin);
  return (
    <nav className="bg-[#0093d0] print:hidden" aria-label="Navegación principal">
      <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
        {visibles.map((p) => {
          const activo = p.href === "/" ? pathname === "/" : pathname.startsWith(p.href);
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                aria-current={activo ? "page" : undefined}
                className={`block whitespace-nowrap border-b-4 px-4 py-2.5 text-sm font-medium transition ${
                  activo
                    ? "border-white text-white"
                    : "border-transparent text-white/80 hover:border-white/50 hover:text-white"
                }`}
              >
                {p.nombre}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
