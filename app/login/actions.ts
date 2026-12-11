"use server";

import { redirect } from "next/navigation";
import { CLAVE_DEMO } from "@/lib/demo/datos";
import { MENSAJE_DESACTIVADA } from "@/lib/mensajes";
import { modoDemo } from "@/lib/supabase/config";
import { crearClienteConToken, crearClienteServidor } from "@/lib/supabase/server";

export interface EstadoLogin {
  error?: string;
  correo?: string;
}

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Traduce los errores de Supabase Auth a mensajes claros en español. */
function traducirError(e: { message: string; code?: string; status?: number }): string {
  const codigo = e.code ?? "";
  const msg = e.message.toLowerCase();
  if (codigo === "invalid_credentials" || msg.includes("invalid login credentials"))
    return "Correo o contraseña incorrectos.";
  if (codigo === "email_not_confirmed" || msg.includes("email not confirmed"))
    return "Su correo aún no ha sido confirmado. Pida al administrador que confirme su cuenta en Supabase.";
  if (codigo === "user_banned") return MENSAJE_DESACTIVADA;
  if (codigo === "over_request_rate_limit" || e.status === 429)
    return "Demasiados intentos. Espere unos minutos e inténtelo de nuevo.";
  if (msg.includes("fetch") || msg.includes("network"))
    return "No se pudo conectar con el servidor de autenticación. Revise su conexión.";
  return "No se pudo iniciar sesión. Inténtelo de nuevo.";
}

export async function iniciarSesion(_: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const correo = String(formData.get("correo") ?? "").trim().toLowerCase();
  const clave = String(formData.get("clave") ?? "");

  if (!correo) return { error: "Ingrese su correo electrónico.", correo };
  if (!CORREO_VALIDO.test(correo) || correo.length > 254)
    return { error: "El correo electrónico no tiene un formato válido.", correo };
  if (!clave) return { error: "Ingrese su contraseña.", correo };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({ email: correo, password: clave });
  if (error || !data.session) return { error: traducirError(error ?? { message: "" }), correo };

  // La cookie de sesión recién creada aún no viaja en esta petición:
  // se consulta con el token de acceso obtenido.
  const db = crearClienteConToken(data.session.access_token);
  const { data: perfil, error: errPerfil } = await db
    .from("perfiles")
    .select("activo")
    .eq("id", data.user.id)
    .maybeSingle();

  if (errPerfil || !perfil) {
    await supabase.auth.signOut({ scope: "local" });
    return {
      error: errPerfil
        ? "No se pudo verificar su perfil. ¿Se ejecutó supabase/schema.sql en el proyecto?"
        : "Su usuario no tiene perfil de acceso. Contacte al administrador.",
      correo,
    };
  }

  if (!perfil.activo) {
    await db.rpc("registrar_evento", { p_accion: "acceso_denegado_inactivo" });
    await supabase.auth.signOut({ scope: "local" });
    return { error: MENSAJE_DESACTIVADA, correo };
  }

  await db.rpc("registrar_evento", { p_accion: "inicio_sesion" });
  redirect("/");
}

/** Modo demostración: entra con una cuenta de prueba (un botón por rol en el login). */
export async function entrarDemo(formData: FormData): Promise<void> {
  if (!modoDemo()) return;
  const datos = new FormData();
  datos.set("correo", String(formData.get("correo") ?? ""));
  datos.set("clave", CLAVE_DEMO);
  await iniciarSesion({}, datos);
}
