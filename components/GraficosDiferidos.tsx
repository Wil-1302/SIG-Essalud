"use client";

/**
 * Gráficos cargados de forma diferida (dynamic import): Recharts no entra en
 * el JavaScript inicial de la página. Mientras carga se muestra un esqueleto
 * del mismo tamaño (sin saltos de diseño).
 */
import dynamic from "next/dynamic";

function EsqueletoGrafico() {
  return (
    <div className="vidrio p-5" role="status" aria-label="Cargando gráfico">
      <div className="esqueleto h-5 w-48" />
      <div className="esqueleto mt-2 h-4 w-64" />
      <div className="esqueleto mt-4 h-72" />
    </div>
  );
}

export const GraficoLinea = dynamic(() => import("./GraficoLinea"), {
  ssr: false,
  loading: EsqueletoGrafico,
});

export const GraficoBarras = dynamic(() => import("./GraficoBarras"), {
  ssr: false,
  loading: EsqueletoGrafico,
});
