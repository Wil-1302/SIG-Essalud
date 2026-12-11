"use client";

import { useEffect, useRef } from "react";
import { formatearNumero } from "@/lib/indicadores";

const DURACION = 900;

interface Props {
  valor: number;
  decimales: number;
}

/**
 * Cuenta desde 0 hasta el valor. Escribe directamente en el DOM con
 * requestAnimationFrame (sin re-renders de React). Reserva el ancho final
 * (copia invisible del valor) para que no haya desplazamientos (CLS).
 * Con "reducir movimiento" muestra el valor final directamente.
 */
export default function NumeroAnimado({ valor, decimales }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const final = formatearNumero(valor, decimales);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let id = 0;
    const inicio = performance.now();
    const paso = (t: number) => {
      const p = Math.min(1, (t - inicio) / DURACION);
      const suave = 1 - Math.pow(1 - p, 3);
      el.textContent = formatearNumero(valor * suave, decimales);
      if (p < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => {
      cancelAnimationFrame(id);
      el.textContent = final;
    };
  }, [valor, decimales, final]);

  // El valor final invisible reserva el ancho exacto; el animado va encima.
  return (
    <span aria-hidden="true" className="inline-grid tabular-nums">
      <span className="invisible col-start-1 row-start-1">{final}</span>
      <span ref={ref} className="col-start-1 row-start-1 text-left">
        {final}
      </span>
    </span>
  );
}
