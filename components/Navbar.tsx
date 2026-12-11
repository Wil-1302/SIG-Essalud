"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const PAGINAS = [
  { href: "/", nombre: "Tablero" },
  { href: "/hospitalizacion", nombre: "Hospitalización" },
  { href: "/farmacia", nombre: "Farmacia" },
  { href: "/reportes", nombre: "Reportes" },
];

export default function Navbar() {
  const pathname = usePathname();
  return (
    <nav className="bg-[#0093d0] print:hidden" aria-label="Navegación principal">
      <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
        {PAGINAS.map((p) => {
          const activo = pathname === p.href;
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
