"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { iniciarSesion, type EstadoLogin } from "@/app/login/actions";
import { MOTIVOS_LOGIN } from "@/lib/mensajes";
import { IconoAlerta } from "./ui/Iconos";

export default function LoginForm() {
  const [estado, accion, enviando] = useActionState<EstadoLogin, FormData>(iniciarSesion, {});
  const motivo = useSearchParams().get("motivo");
  // El error del formulario tiene prioridad sobre el motivo de la redirección.
  const error = estado.error ?? (motivo ? MOTIVOS_LOGIN[motivo] : undefined);

  return (
    <form action={accion} className="space-y-5" noValidate aria-describedby={error ? "error-login" : undefined}>
      {error && (
        <p
          id="error-login"
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-peligro/40 bg-peligro/10 px-3 py-2.5 text-sm font-medium text-peligro"
        >
          <IconoAlerta className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      <div>
        <label htmlFor="correo" className="etiqueta">
          Correo electrónico
        </label>
        <input
          id="correo"
          name="correo"
          type="email"
          autoComplete="email"
          required
          placeholder="usuario@ejemplo.com"
          defaultValue={estado.correo}
          key={estado.correo}
          aria-invalid={!!error || undefined}
          className="campo h-11"
        />
      </div>

      <div>
        <label htmlFor="clave" className="etiqueta">
          Contraseña
        </label>
        <input
          id="clave"
          name="clave"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={!!error || undefined}
          className="campo h-11"
        />
      </div>

      <button
        type="submit"
        disabled={enviando}
        aria-busy={enviando}
        className="boton boton-primario h-11 w-full text-base"
      >
        {enviando && (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
          />
        )}
        {enviando ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
