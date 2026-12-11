import { IconoInfo } from "./ui/Iconos";

/** Aviso obligatorio de datos demostrativos: barra de vidrio discreta. */
export default function AvisoDemo({ className = "" }: { className?: string }) {
  return (
    <div role="note" className={`no-imprimir ${className}`}>
      <p className="vidrio flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-suave sm:text-sm">
        <IconoInfo className="h-4 w-4 shrink-0 text-alerta" />
        <span>
          <strong className="font-semibold text-alerta">Prototipo académico</strong> con datos
          demostrativos. No usa datos reales de pacientes.
        </span>
      </p>
    </div>
  );
}
