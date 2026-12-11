/** Aviso obligatorio de datos demostrativos (se muestra en todas las páginas). */
export default function AvisoDemo() {
  return (
    <div role="note" className="border-b border-amber-200 bg-amber-50 print:hidden">
      <p className="mx-auto max-w-7xl px-4 py-2 text-sm font-medium text-amber-900">
        ⚠ Prototipo académico con datos demostrativos. No usa datos reales de pacientes.
      </p>
    </div>
  );
}
