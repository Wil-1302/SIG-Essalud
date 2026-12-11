/** Mensajes compartidos entre el servidor y la interfaz. */
export const MENSAJE_DESACTIVADA = "Cuenta desactivada. Contacte al administrador.";

/** Mensajes de /login según el motivo con que el proxy redirige. */
export const MOTIVOS_LOGIN: Record<string, string> = {
  desactivada: MENSAJE_DESACTIVADA,
  sin_perfil: "Su usuario no tiene perfil de acceso. Contacte al administrador.",
  error_perfil: "No se pudo verificar su perfil en la base de datos. Inténtelo de nuevo más tarde.",
};
