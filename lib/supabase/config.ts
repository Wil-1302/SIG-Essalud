/** Configuración pública de Supabase (URL y clave anon). Nunca la service_role. */
export function configSupabase(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export const MENSAJE_SIN_CONFIG =
  "Falta configurar Supabase: defina NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local (vea .env.example).";

/**
 * Modo demostración: sin las variables de Supabase la aplicación funciona con
 * una base en memoria (lib/demo) y cuentas de prueba. Con
 * NEXT_PUBLIC_MODO_DEMO=1 se fuerza aunque Supabase esté configurado.
 */
export const modoDemo = () => process.env.NEXT_PUBLIC_MODO_DEMO === "1" || configSupabase() === null;
