// Proxy de Next.js 16 (antes llamado "middleware"): se ejecuta antes de
// cada petición. Exige sesión en TODAS las rutas salvo /login, renueva la
// sesión de Supabase y cierra la sesión de usuarios desactivados.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_DEMO, perfilActivoDemo } from "@/lib/demo/cliente";
import { MENSAJE_SIN_CONFIG, configSupabase, modoDemo } from "@/lib/supabase/config";

const RUTA_LOGIN = "/login";

export async function proxy(request: NextRequest) {
  if (modoDemo()) return proxyDemo(request);
  const cfg = configSupabase();
  if (!cfg) {
    return new NextResponse(MENSAJE_SIN_CONFIG, {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // getClaims valida el JWT (no confía a ciegas en la cookie).
  const { data } = await supabase.auth.getClaims();
  const usuarioId = data?.claims?.sub;
  const enLogin = request.nextUrl.pathname === RUTA_LOGIN;

  if (!usuarioId) {
    return enLogin ? response : redirigir(request, response, RUTA_LOGIN);
  }

  // Perfil activo: un usuario desactivado pierde la sesión de inmediato.
  const { data: perfil, error } = await supabase
    .from("perfiles")
    .select("activo")
    .eq("id", usuarioId)
    .maybeSingle();

  if (error) {
    // Fallo de base de datos: no se deja pasar, pero se informa.
    return enLogin ? response : redirigir(request, response, RUTA_LOGIN, "error_perfil");
  }
  if (!perfil || !perfil.activo) {
    await supabase.auth.signOut({ scope: "local" });
    return redirigir(request, response, RUTA_LOGIN, perfil ? "desactivada" : "sin_perfil");
  }

  if (enLogin) return redirigir(request, response, "/");
  return response;
}

/** Modo demostración: la sesión es una cookie con el id de la cuenta de prueba. */
function proxyDemo(request: NextRequest) {
  const response = NextResponse.next({ request });
  const enLogin = request.nextUrl.pathname === RUTA_LOGIN;
  const cookie = request.cookies.get(COOKIE_DEMO)?.value;
  if (!cookie) return enLogin ? response : redirigir(request, response, RUTA_LOGIN);
  const estado = perfilActivoDemo(cookie);
  if (estado !== "ok") {
    const res = redirigir(request, response, RUTA_LOGIN, estado);
    res.cookies.delete(COOKIE_DEMO);
    return res;
  }
  return enLogin ? redirigir(request, response, "/") : response;
}

/** Redirige conservando las cookies de sesión que Supabase haya actualizado. */
function redirigir(request: NextRequest, base: NextResponse, ruta: string, motivo?: string) {
  const url = request.nextUrl.clone();
  url.pathname = ruta;
  url.search = motivo ? `?motivo=${motivo}` : "";
  const res = NextResponse.redirect(url);
  base.cookies.getAll().forEach((c) => res.cookies.set(c));
  const cache = base.headers.get("cache-control");
  if (cache) res.headers.set("cache-control", cache);
  return res;
}

export const config = {
  // Todas las rutas excepto archivos estáticos, imágenes y las plantillas CSV
  // públicas (solo encabezados y filas de ejemplo, sin datos).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|plantillas/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)"],
};
