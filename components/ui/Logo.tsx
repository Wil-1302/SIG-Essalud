import Image from "next/image";

/**
 * Logo de EsSalud (public/logo-essalud.avif, copia sin modificar del original).
 *
 * El archivo tiene fondo blanco sólido y mucho margen, por eso:
 * - se muestra sobre una "pastilla" blanca (en tema oscuro se fundiría como
 *   un rectángulo blanco cualquiera, y un fondo translúcido dejaría ver sus bordes);
 * - el margen se recorta SOLO con CSS (contenedor con overflow oculto y la
 *   imagen desplazada), sin alterar el archivo.
 */
const ANCHO = 980;
const ALTO = 603;

/** Zonas del logo (en píxeles del original) que se muestran. */
const ZONAS = {
  completo: { x: 30, y: 118, w: 900, h: 300 }, // familia + "EsSalud" + lema
  icono: { x: 33, y: 120, w: 338, h: 215 }, // solo la familia
} as const;

interface Props {
  variante?: keyof typeof ZONAS;
  /** Ancho en píxeles de la zona visible. */
  ancho: number;
  /** Solo en la pantalla de inicio de sesión (imagen principal). */
  priority?: boolean;
  className?: string;
}

export default function Logo({ variante = "completo", ancho, priority = false, className = "" }: Props) {
  const z = ZONAS[variante];
  const escala = ancho / z.w;
  const alto = Math.round(z.h * escala);
  const anchoImagen = Math.round(ANCHO * escala);

  return (
    <span
      className={`inline-block rounded-xl bg-white p-1.5 shadow-[0_0_24px_-6px_rgb(62_185_230/0.6)] ring-1 ring-white/40 ${className}`}
    >
      <span className="relative block overflow-hidden" style={{ width: ancho, height: alto }}>
        <Image
          src="/logo-essalud.avif"
          alt={variante === "icono" ? "EsSalud" : "EsSalud – Seguridad Social para todos"}
          width={ANCHO}
          height={ALTO}
          priority={priority}
          sizes={`${anchoImagen}px`}
          className="absolute max-w-none"
          style={{
            width: anchoImagen,
            height: "auto",
            left: -Math.round(z.x * escala),
            top: -Math.round(z.y * escala),
          }}
        />
      </span>
    </span>
  );
}
