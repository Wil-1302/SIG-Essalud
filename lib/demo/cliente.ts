/**
 * MODO DEMOSTRACIÓN: cliente que imita la parte de Supabase que usa la
 * aplicación (consultas PostgREST, rpc y auth) sobre la base en memoria de
 * lib/demo/datos.ts. Aplica las mismas reglas de acceso que RLS.
 * Solo se usa cuando no están configuradas las variables de Supabase.
 */
import { CLAVE_DEMO, calcularIndicadores, crearTablas, mesDe, type Fila, type Tablas } from "./datos";

export const COOKIE_DEMO = "sig_demo_sesion";

/** Base en memoria compartida por todas las peticiones de este servidor. */
const g = globalThis as unknown as { __sigDemo?: Tablas };
export const tablas = (): Tablas => (g.__sigDemo ??= crearTablas());

export interface Galletas {
  get(nombre: string): { value: string } | undefined;
  set?(nombre: string, valor: string, opciones?: Record<string, unknown>): void;
  delete?(nombre: string): void;
}

type Resp = { data: unknown; error: { message: string; code?: string } | null };

/** Relaciones embebidas usadas en los select (tabla → relación → columna local). */
const RELACIONES: Record<string, Record<string, { tabla: string; local: string }>> = {
  perfiles: { establecimientos: { tabla: "establecimientos", local: "establecimiento_id" } },
  cargas: { perfiles: { tabla: "perfiles", local: "usuario_id" } },
  auditoria: { perfiles: { tabla: "perfiles", local: "usuario_id" } },
};

const POR_ESTABLECIMIENTO = new Set(["mediciones", "camas_registro", "stock_medicamentos", "personal_dotacion", "citas_agregadas"]);

function perfilDe(uid: string | null): Fila | null {
  if (!uid) return null;
  return tablas().perfiles.find((p) => p.id === uid && p.activo) ?? null;
}

/** Filas que el usuario puede leer (equivalente a las políticas RLS). */
function visibles(tabla: string, uid: string | null): Fila[] {
  const t = tablas();
  const filas = t[tabla];
  if (!filas) return [];
  const p = perfilDe(uid);
  if (!p) return [];
  const admin = p.rol === "administrador";
  if (tabla === "perfiles") return admin ? filas : filas.filter((f) => f.id === uid);
  if (tabla === "auditoria") return admin ? filas : [];
  if (tabla === "cargas") return admin ? filas : filas.filter((f) => f.usuario_id === uid);
  if (POR_ESTABLECIMIENTO.has(tabla) && p.rol === "operativo")
    return filas.filter((f) => f.establecimiento_id === p.establecimiento_id);
  return filas;
}

function separar(cols: string): string[] {
  const partes: string[] = [];
  let nivel = 0, actual = "";
  for (const c of cols) {
    if (c === "(") nivel++;
    if (c === ")") nivel--;
    if (c === "," && nivel === 0) {
      partes.push(actual.trim());
      actual = "";
    } else actual += c;
  }
  if (actual.trim()) partes.push(actual.trim());
  return partes;
}

function proyectar(tabla: string, fila: Fila, cols: string, uid: string | null): Fila {
  if (cols.trim() === "*") return { ...fila };
  const r: Fila = {};
  for (const parte of separar(cols)) {
    const m = parte.match(/^(\w+)\((.*)\)$/);
    if (m) {
      const rel = RELACIONES[tabla]?.[m[1]];
      const destino = rel ? tablas()[rel.tabla].find((f) => f.id === fila[rel.local]) : undefined;
      // Un perfil embebido se ve aunque RLS no deje listar todos (como la vista del historial).
      r[m[1]] = destino ? proyectar(rel!.tabla, destino, m[2], uid) : null;
    } else r[parte] = fila[parte] ?? null;
  }
  return r;
}

class Consulta implements PromiseLike<Resp> {
  private filtros: ((f: Fila) => boolean)[] = [];
  private orden: { col: string; asc: boolean }[] = [];
  private desde = 0;
  private hasta: number | null = null;
  private cols = "*";
  private cambios: Fila | null = null;
  private unico = false;

  constructor(private tabla: string, private uid: string | null) {}

  select(cols = "*") { this.cols = cols; return this; }
  update(cambios: Fila) { this.cambios = cambios; return this; }
  eq(c: string, v: unknown) { this.filtros.push((f) => f[c] === v); return this; }
  neq(c: string, v: unknown) { this.filtros.push((f) => f[c] !== v); return this; }
  gte(c: string, v: string | number) { this.filtros.push((f) => (f[c] as string | number) >= v); return this; }
  lte(c: string, v: string | number) { this.filtros.push((f) => (f[c] as string | number) <= v); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.orden.push({ col, asc: o?.ascending ?? true }); return this; }
  limit(n: number) { this.hasta = this.desde + n - 1; return this; }
  range(a: number, b: number) { this.desde = a; this.hasta = b; return this; }
  returns() { return this; }
  maybeSingle() { this.unico = true; return this; }

  private ejecutar(): Resp {
    const p = perfilDe(this.uid);
    let filas = visibles(this.tabla, this.uid).filter((f) => this.filtros.every((fn) => fn(f)));

    if (this.cambios) {
      const permitido = p?.rol === "administrador" && (this.tabla === "perfiles" || this.tabla === "indicadores");
      if (!permitido) filas = [];
      for (const f of filas) {
        const antes = { ...f };
        Object.assign(f, this.cambios);
        auditarCambio(this.tabla, antes, f, this.uid);
      }
    }

    for (const { col, asc } of [...this.orden].reverse())
      filas = [...filas].sort((a, b) => {
        const x = a[col] as string | number, y = b[col] as string | number;
        return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
      });
    filas = filas.slice(this.desde, this.hasta === null ? undefined : this.hasta + 1);
    const datos = filas.map((f) => proyectar(this.tabla, f, this.cols, this.uid));
    return { data: this.unico ? (datos[0] ?? null) : datos, error: null };
  }

  then<A = Resp, B = never>(ok?: ((v: Resp) => A | PromiseLike<A>) | null, mal?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.ejecutar()).then(ok, mal);
  }
}

function registrar(uid: string | null, accion: string, tabla: string | null, detalle: Fila = {}) {
  const a = tablas().auditoria;
  a.push({ id: a.length + 1, usuario_id: uid, accion, tabla, detalle, fecha: new Date().toISOString() });
}

function auditarCambio(tabla: string, antes: Fila, despues: Fila, uid: string | null) {
  if (tabla === "perfiles") {
    const campos = ["rol", "establecimiento_id", "activo"] as const;
    if (campos.every((c) => antes[c] === despues[c])) return;
    const elegir = (f: Fila) => Object.fromEntries(campos.map((c) => [c, f[c]]));
    registrar(uid, antes.rol !== despues.rol ? "cambio_rol" : "cambio_perfil", "perfiles", {
      perfil_id: despues.id, nombre: despues.nombre, correo: despues.correo, antes: elegir(antes), despues: elegir(despues),
    });
  } else if (tabla === "indicadores") {
    if (antes.meta === despues.meta && antes.umbral_alerta === despues.umbral_alerta) return;
    registrar(uid, "cambio_meta", "indicadores", {
      codigo: despues.codigo, nombre: despues.nombre, unidad: despues.unidad,
      antes: { meta: antes.meta, umbral_alerta: antes.umbral_alerta },
      despues: { meta: despues.meta, umbral_alerta: despues.umbral_alerta },
    });
  }
}

/** Claves únicas de cada tabla de datos (para el upsert de las cargas). */
const CLAVES: Record<string, string[]> = {
  citas_agregadas: ["establecimiento_id", "especialidad", "periodo"],
  camas_registro: ["establecimiento_id", "servicio", "fecha"],
  stock_medicamentos: ["establecimiento_id", "medicamento_id", "fecha"],
  personal_dotacion: ["establecimiento_id", "servicio", "periodo"],
};
const TABLA_DESTINO: Record<string, string> = {
  citas: "citas_agregadas", camas: "camas_registro", stock: "stock_medicamentos", personal: "personal_dotacion",
};

/** Equivalente de public.procesar_carga. */
function procesarCarga(uid: string | null, a: Fila): Resp {
  const p = perfilDe(uid);
  if (!p) return { data: null, error: { message: "Se requiere una sesión iniciada." } };
  const t = tablas();
  const destino = String(a.p_destino);
  const filas = (a.p_filas as Fila[]) ?? [];
  const total = Number(a.p_filas_total);
  const tabla = TABLA_DESTINO[destino];
  if (!tabla) return { data: null, error: { message: "Destino no válido.", code: "P0001" } };
  const permitido =
    p.rol === "responsable_datos" || p.rol === "administrador" ||
    (p.rol === "operativo" && (destino === "camas" || destino === "stock") &&
      filas.every((f) => f.establecimiento_id === p.establecimiento_id));
  if (!permitido) return { data: null, error: { message: "permiso denegado", code: "42501" } };

  const ok = filas.length;
  const estado = ok === 0 ? "rechazada" : ok < total ? "parcial" : "completada";
  const id = t.cargas.length + 1;
  const fuente = String(a.p_fuente);
  t.cargas.push({
    id, fuente, destino, archivo: String(a.p_archivo ?? "").slice(0, 200), usuario_id: uid, fecha: new Date().toISOString(),
    filas_total: total, filas_ok: ok, filas_rechazadas: total - ok, estado, detalle_errores: a.p_errores ?? [],
  });
  registrar(uid, fuente === "MANUAL" ? "registro_manual" : "carga_datos", "cargas", {
    carga_id: id, fuente, destino, archivo: a.p_archivo, filas_ok: ok, filas_rechazadas: total - ok, estado,
  });
  if (ok === 0) return { data: { carga_id: id, estado, filas_ok: 0 }, error: null };

  const origen = fuente === "MANUAL" ? "manual" : "carga";
  const periodos = new Set<string>();
  for (const f of filas) {
    const fila: Fila = { ...f, origen, carga_id: id };
    if (destino === "stock") {
      const med = t.medicamentos.find((m) => m.codigo === f.codigo_medicamento);
      if (!med) return { data: null, error: { message: "Un medicamento no existe.", code: "23503" } };
      delete fila.codigo_medicamento;
      fila.medicamento_id = med.id;
    }
    if (fila.fecha) fila.periodo = mesDe(String(fila.fecha));
    periodos.add(String(fila.periodo));
    const lista = t[tabla];
    const existente = lista.find((x) => CLAVES[tabla].every((c) => x[c] === fila[c]));
    if (existente) Object.assign(existente, fila);
    else lista.push({ id: lista.length + 1, ...fila });
  }
  const codigos = {
    citas: ["dif-consulta", "inasistencia"], camas: ["ocupacion", "estancia"],
    stock: ["medicamentos"], personal: ["brecha-personal"],
  }[destino as "citas"]!;
  for (const periodo of periodos) calcularIndicadores(t, periodo, codigos, uid);
  return { data: { carga_id: id, estado, filas_ok: ok }, error: null };
}

/** Crea el cliente de demostración. `uidFijo` se usa justo después de iniciar sesión. */
export function crearClienteDemo(galletas: Galletas | null, uidFijo?: string) {
  const uid = () => uidFijo ?? galletas?.get(COOKIE_DEMO)?.value ?? null;
  return {
    from: (tabla: string) => new Consulta(tabla, uid()),
    async rpc(nombre: string, args: Fila = {}): Promise<Resp> {
      if (nombre === "registrar_evento") {
        if (uid()) registrar(uid(), String(args.p_accion), "auth");
        return { data: null, error: null };
      }
      if (nombre === "procesar_carga") return procesarCarga(uid(), args);
      return { data: null, error: { message: `Función ${nombre} no disponible en modo demostración.` } };
    },
    auth: {
      async getClaims() {
        const id = uid();
        return { data: perfilDe(id) ? { claims: { sub: id } } : null, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const p = tablas().perfiles.find((x) => String(x.correo).toLowerCase() === email.toLowerCase());
        if (!p || password !== CLAVE_DEMO)
          return { data: { session: null, user: null }, error: { message: "Invalid login credentials", code: "invalid_credentials" } };
        galletas?.set?.(COOKIE_DEMO, String(p.id), { httpOnly: true, sameSite: "lax", path: "/" });
        return { data: { session: { access_token: String(p.id) }, user: { id: String(p.id) } }, error: null };
      },
      async signOut() {
        galletas?.delete?.(COOKIE_DEMO);
        return { error: null };
      },
    },
  };
}

/** ¿El usuario de esta cookie existe y está activo? (para el proxy) */
export function perfilActivoDemo(uid: string | undefined): "ok" | "desactivada" | "sin_perfil" {
  if (!uid) return "sin_perfil";
  const p = tablas().perfiles.find((x) => x.id === uid);
  if (!p) return "sin_perfil";
  return p.activo ? "ok" : "desactivada";
}
