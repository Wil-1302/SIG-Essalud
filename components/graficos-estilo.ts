import type { CSSProperties } from "react";

/** Tooltip "de vidrio" compartido por los gráficos. */
export const ESTILO_TOOLTIP: CSSProperties = {
  fontSize: 12,
  borderRadius: 12,
  background: "rgba(10, 28, 56, 0.85)",
  backdropFilter: "blur(10px)",
  WebkitBackdropFilter: "blur(10px)",
  border: "1px solid rgba(255, 255, 255, 0.15)",
  boxShadow: "0 10px 30px -10px rgba(0, 0, 0, 0.6)",
  color: "#eaf3fc",
};

export const ETIQUETA_TOOLTIP: CSSProperties = { color: "#9fdcf3", fontWeight: 600 };
