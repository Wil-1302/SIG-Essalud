import { entrarDemo } from "@/app/login/actions";
import { CLAVE_DEMO, USUARIOS_DEMO } from "@/lib/demo/datos";
import { modoDemo } from "@/lib/supabase/config";
import { nombreRol } from "@/lib/tipos";

/** Modo demostración: cuentas de prueba, una por rol, para entrar con un clic. */
export default function CuentasDemo({ className = "" }: { className?: string }) {
  if (!modoDemo()) return null;
  return (
    <section aria-labelledby="titulo-demo" className={`vidrio p-5 ${className}`}>
      <h2 id="titulo-demo" className="text-sm font-semibold text-white">
        Modo demostración · entrar como
      </h2>
      <p className="mt-1 text-xs text-suave">
        Datos en memoria (sin base de datos). Contraseña de todas las cuentas:{" "}
        <code className="text-marca-celeste">{CLAVE_DEMO}</code>
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {USUARIOS_DEMO.map((u) => (
          <li key={u.id}>
            <form action={entrarDemo}>
              <input type="hidden" name="correo" value={u.correo} />
              <button
                type="submit"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left transition-colors hover:border-marca-celeste/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-marca-celeste"
              >
                <span className="block text-sm font-medium text-white">{nombreRol(u.rol)}</span>
                <span className="block truncate text-xs text-suave">{u.correo}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
