import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { crearClienteDemo } from "../demo/cliente";
import { MENSAJE_SIN_CONFIG, configSupabase, modoDemo } from "./config";

/** Cliente de Supabase para Server Components y Server Actions (sesión en cookies). */
export async function crearClienteServidor() {
  // cookies() primero: marca la ruta como dinámica antes de cualquier error.
  const cookieStore = await cookies();
  // Supabase lee la hora (Date.now) para revisar la expiración del token:
  // io() indica a Next que esto ocurre en cada petición, no en el prerender.
  await io();
  if (modoDemo()) return crearClienteDemo(cookieStore) as unknown as ReturnType<typeof clienteReal>;
  return clienteReal(cookieStore);
}

function clienteReal(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  const cfg = configSupabase();
  if (!cfg) throw new Error(MENSAJE_SIN_CONFIG);
  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: no puede escribir cookies.
          // El proxy (proxy.ts) ya renueva la sesión en cada petición.
        }
      },
    },
  });
}

/**
 * Cliente que actúa con un token de acceso concreto. Se usa justo después de
 * iniciar sesión, cuando la cookie recién creada aún no está en la petición.
 */
export function crearClienteConToken(accessToken: string) {
  if (modoDemo()) return crearClienteDemo(null, accessToken) as unknown as ReturnType<typeof clienteConToken>;
  return clienteConToken(accessToken);
}

function clienteConToken(accessToken: string) {
  const cfg = configSupabase();
  if (!cfg) throw new Error(MENSAJE_SIN_CONFIG);
  return createClient(cfg.url, cfg.anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
