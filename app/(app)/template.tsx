/** Transición suave al cambiar de página (opacidad + desplazamiento). */
export default function Plantilla({ children }: { children: React.ReactNode }) {
  return <div className="pagina">{children}</div>;
}
