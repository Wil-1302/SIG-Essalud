"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { iniciarSesion, type EstadoLogin } from "@/app/login/actions";
import { MOTIVOS_LOGIN } from "@/lib/mensajes";

export default function LoginForm() {
  const [estado, accion, enviando] = useActionState<EstadoLogin, FormData>(iniciarSesion, {});
  const motivo = useSearchParams().get("motivo");
  // El error del formulario tiene prioridad sobre el motivo de la redirección.
  const error = estado.error ?? (motivo ? MOTIVOS_LOGIN[motivo] : undefined);

  return (
    <form action={accion} className="space-y-4" noValidate>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-[#c1443a]/40 bg-[#c1443a]/10 px-3 py-2 text-sm font-medium text-[#c1443a]"
        >
          {error}
        </p>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Correo electrónico</span>
        <input
          name="correo"
          type="email"
          autoComplete="email"
          required
          defaultValue={estado.correo}
          key={estado.correo}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Contraseña</span>
        <input
          name="clave"
          type="password"
          autoComplete="current-password"
          required
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30"
        />
      </label>

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-md bg-[#045a8f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0093d0] disabled:cursor-wait disabled:opacity-60"
      >
        {enviando ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
