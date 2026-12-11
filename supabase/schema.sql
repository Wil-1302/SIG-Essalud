-- =====================================================================
-- SIG EsSalud – Red Asistencial Pasco · Esquema de base de datos (Supabase)
-- Prototipo académico (UNDAC – curso Sistema de Información Gerencial).
-- DATOS DEMOSTRATIVOS: no contiene datos reales de pacientes.
--
-- CÓMO USARLO
--   Supabase → SQL Editor → New query → pegar TODO este archivo → Run.
--   Se puede ejecutar más de una vez: crea lo que falte y no borra datos.
--
-- CONTENIDO
--   1. Tablas: establecimientos, perfiles, indicadores, mediciones, auditoria
--   2. Funciones auxiliares de seguridad (rol, establecimiento, activo)
--   3. Triggers: alta automática de perfil, protección y auditoría
--   4. Row Level Security (RNF-03 acceso por roles)
--   5. Módulo de datos: citas, camas, stock, personal, cargas; cálculo de
--      indicadores, triggers de recálculo y auditoría, RLS
--   6. Datos semilla (generados por scripts/generar-semilla.mjs)
--   7. Ficha: fórmula y forma de cálculo de cada indicador
--
-- CONVERTIR A UN USUARIO EN ADMINISTRADOR
--   1. Cree el usuario en Authentication → Users → Add user → Create new user
--      (marque "Auto Confirm User"). El perfil se crea solo, con rol 'operativo'.
--   2. Ejecute en el SQL Editor (cambie el correo):
--
--        update public.perfiles
--        set rol = 'administrador', establecimiento_id = 'red'
--        where correo = 'admin@ejemplo.com';
--
--   El SQL Editor no tiene sesión de usuario de la aplicación, por eso esta
--   instrucción no la bloquea la protección "no puede quitarse su propio rol".
--   Desde la aplicación, solo un administrador puede cambiar roles.
--
-- ROLES: 'estrategico', 'tactico', 'operativo', 'responsable_datos', 'administrador'
-- ESTABLECIMIENTOS (id): 'red', 'h2-pasco', 'h1-oxapampa', 'cap-postas'
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABLAS
-- ---------------------------------------------------------------------

create table if not exists public.establecimientos (
  id          text primary key,
  nombre      text not null,
  abreviatura text not null,
  tipo        text not null check (tipo in ('red', 'hospital', 'primer_nivel')),
  orden       smallint not null default 0,
  activo      boolean not null default true
);
comment on table public.establecimientos is 'Establecimientos de la Red Asistencial Pasco (incluye la Red como consolidado).';

create table if not exists public.perfiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  nombre             text not null,
  correo             text,
  rol                text not null default 'operativo'
                     check (rol in ('estrategico', 'tactico', 'operativo', 'responsable_datos', 'administrador')),
  establecimiento_id text references public.establecimientos (id),
  activo             boolean not null default true,
  created_at         timestamptz not null default now()
);
comment on table public.perfiles is 'Perfil de acceso de cada usuario (RNF-03). Se crea automáticamente al registrarse.';

create table if not exists public.indicadores (
  id            bigint generated always as identity primary key,
  codigo        text not null unique,
  nombre        text not null,
  formula       text not null,
  unidad        text not null,
  decimales     smallint not null default 1 check (decimales between 0 and 4),
  meta          numeric not null,
  umbral_alerta numeric not null,
  sentido       text not null check (sentido in ('mejor_bajo', 'mejor_alto')),
  frecuencia    text not null,
  nivel         text not null check (nivel in ('estrategico', 'tactico', 'operativo')),
  -- mejor_bajo: verde ≤ meta, ámbar ≤ umbral, rojo > umbral  → umbral ≥ meta
  -- mejor_alto: verde ≥ meta, ámbar ≥ umbral, rojo < umbral  → umbral ≤ meta
  constraint indicadores_umbral_coherente check (
    (sentido = 'mejor_bajo' and umbral_alerta >= meta) or
    (sentido = 'mejor_alto' and umbral_alerta <= meta)
  )
);
comment on table public.indicadores is 'Ficha de indicadores de gestión. umbral_alerta separa el ámbar del rojo en el semáforo.';

create table if not exists public.mediciones (
  id                 bigint generated always as identity primary key,
  indicador_id       bigint not null references public.indicadores (id) on delete cascade,
  establecimiento_id text not null references public.establecimientos (id),
  periodo            date not null check (extract(day from periodo) = 1),
  valor              numeric not null,
  origen             text not null default 'manual'
                     check (origen in ('trabajo', 'simulado', 'manual', 'importado')),
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  unique (indicador_id, establecimiento_id, periodo)
);
comment on table public.mediciones is 'Valor mensual de cada indicador por establecimiento. periodo = primer día del mes.';
create index if not exists mediciones_establecimiento_periodo_idx
  on public.mediciones (establecimiento_id, periodo);

create table if not exists public.auditoria (
  id         bigint generated always as identity primary key,
  usuario_id uuid references public.perfiles (id) on delete set null,
  accion     text not null,
  tabla      text,
  detalle    jsonb not null default '{}'::jsonb,
  fecha      timestamptz not null default now()
);
comment on table public.auditoria is 'Registro de auditoría (RNF-08): sesiones, cambios de perfiles y de metas.';
create index if not exists auditoria_fecha_idx on public.auditoria (fecha desc);


-- ---------------------------------------------------------------------
-- 2. FUNCIONES AUXILIARES DE SEGURIDAD
--    SECURITY DEFINER: leen perfiles sin pasar por RLS (evita recursión).
-- ---------------------------------------------------------------------

create or replace function public.mi_perfil_activo()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.activo from public.perfiles p where p.id = auth.uid()), false)
$$;

create or replace function public.mi_rol()
returns text language sql stable security definer set search_path = '' as $$
  select p.rol from public.perfiles p where p.id = auth.uid() and p.activo
$$;

create or replace function public.mi_establecimiento()
returns text language sql stable security definer set search_path = '' as $$
  select p.establecimiento_id from public.perfiles p where p.id = auth.uid() and p.activo
$$;

create or replace function public.es_administrador()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.mi_rol() = 'administrador', false)
$$;


-- ---------------------------------------------------------------------
-- 3. TRIGGERS
-- ---------------------------------------------------------------------

-- 3.1 Crear el perfil al registrarse un usuario (rol 'operativo' por defecto,
--     sin establecimiento: el administrador lo asigna).
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre, correo)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''), split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

-- Mantener el correo del perfil sincronizado si cambia en Auth.
create or replace function public.sincronizar_correo_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.perfiles set correo = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists al_cambiar_correo on auth.users;
create trigger al_cambiar_correo
  after update of email on auth.users
  for each row when (new.email is distinct from old.email)
  execute function public.sincronizar_correo_perfil();

-- Perfiles para usuarios que ya existían antes de ejecutar este esquema.
insert into public.perfiles (id, nombre, correo)
select u.id, split_part(u.email, '@', 1), u.email
from auth.users u
on conflict (id) do nothing;

-- 3.2 Protección: un administrador no puede quitarse su rol ni desactivarse.
--     (auth.uid() es null en el SQL Editor, por eso ahí no aplica.)
create or replace function public.proteger_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.id <> old.id then
    raise exception 'No se puede cambiar el identificador del perfil.';
  end if;
  if auth.uid() is not null and new.id = auth.uid() and old.rol = 'administrador'
     and (new.rol <> 'administrador' or not new.activo) then
    raise exception 'No puede quitarse a sí mismo el rol de administrador ni desactivar su propia cuenta.';
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_perfil on public.perfiles;
create trigger proteger_perfil
  before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- 3.3 Auditoría de cambios de perfil (rol, establecimiento, estado).
create or replace function public.auditar_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.rol, new.establecimiento_id, new.activo)
     is distinct from (old.rol, old.establecimiento_id, old.activo) then
    insert into public.auditoria (usuario_id, accion, tabla, detalle)
    values (
      auth.uid(),
      case when new.rol is distinct from old.rol then 'cambio_rol' else 'cambio_perfil' end,
      'perfiles',
      jsonb_build_object(
        'perfil_id', new.id,
        'nombre', new.nombre,
        'correo', new.correo,
        'antes', jsonb_build_object('rol', old.rol, 'establecimiento_id', old.establecimiento_id, 'activo', old.activo),
        'despues', jsonb_build_object('rol', new.rol, 'establecimiento_id', new.establecimiento_id, 'activo', new.activo)
      )
    );
  end if;
  return null;
end;
$$;

drop trigger if exists auditar_perfil on public.perfiles;
create trigger auditar_perfil
  after update on public.perfiles
  for each row execute function public.auditar_perfil();

-- 3.4 Auditoría de cambios de meta y umbral de alerta.
create or replace function public.auditar_indicador()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.meta, new.umbral_alerta) is distinct from (old.meta, old.umbral_alerta) then
    insert into public.auditoria (usuario_id, accion, tabla, detalle)
    values (
      auth.uid(),
      'cambio_meta',
      'indicadores',
      jsonb_build_object(
        'codigo', new.codigo,
        'nombre', new.nombre,
        'unidad', new.unidad,
        'antes', jsonb_build_object('meta', old.meta, 'umbral_alerta', old.umbral_alerta),
        'despues', jsonb_build_object('meta', new.meta, 'umbral_alerta', new.umbral_alerta)
      )
    );
  end if;
  return null;
end;
$$;

drop trigger if exists auditar_indicador on public.indicadores;
create trigger auditar_indicador
  after update on public.indicadores
  for each row execute function public.auditar_indicador();

-- 3.5 Registro de inicio y cierre de sesión (lo llama la aplicación).
--     La tabla auditoria no admite INSERT directo: solo por esta función y
--     los triggers, así nadie puede escribir eventos arbitrarios.
create or replace function public.registrar_evento(p_accion text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión iniciada.';
  end if;
  if p_accion not in ('inicio_sesion', 'cierre_sesion', 'acceso_denegado_inactivo') then
    raise exception 'Acción de auditoría no permitida: %', p_accion;
  end if;
  insert into public.auditoria (usuario_id, accion, tabla)
  values (auth.uid(), p_accion, 'auth');
end;
$$;

revoke all on function public.registrar_evento(text) from public, anon;
grant execute on function public.registrar_evento(text) to authenticated;


-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RNF-03)
--    Sin política = sin acceso. Los usuarios inactivos no leen nada
--    (salvo su propio perfil, para saber que están desactivados).
-- ---------------------------------------------------------------------

alter table public.establecimientos enable row level security;
alter table public.perfiles         enable row level security;
alter table public.indicadores      enable row level security;
alter table public.mediciones       enable row level security;
alter table public.auditoria        enable row level security;

-- Establecimientos: leen los usuarios activos; modifica el administrador.
drop policy if exists "establecimientos_lectura" on public.establecimientos;
create policy "establecimientos_lectura" on public.establecimientos
  for select to authenticated
  using ((select public.mi_perfil_activo()));

drop policy if exists "establecimientos_admin" on public.establecimientos;
create policy "establecimientos_admin" on public.establecimientos
  for all to authenticated
  using ((select public.es_administrador()))
  with check ((select public.es_administrador()));

-- Perfiles: cada usuario lee el suyo; el administrador lee y modifica todos.
-- (No hay INSERT ni DELETE: los crea el trigger y se borran desde Auth.)
drop policy if exists "perfiles_lectura" on public.perfiles;
create policy "perfiles_lectura" on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.es_administrador()));

drop policy if exists "perfiles_admin_modifica" on public.perfiles;
create policy "perfiles_admin_modifica" on public.perfiles
  for update to authenticated
  using ((select public.es_administrador()))
  with check ((select public.es_administrador()));

-- Indicadores: leen los usuarios activos; modifica el administrador.
drop policy if exists "indicadores_lectura" on public.indicadores;
create policy "indicadores_lectura" on public.indicadores
  for select to authenticated
  using ((select public.mi_perfil_activo()));

drop policy if exists "indicadores_admin" on public.indicadores;
create policy "indicadores_admin" on public.indicadores
  for all to authenticated
  using ((select public.es_administrador()))
  with check ((select public.es_administrador()));

-- Mediciones: leen los usuarios activos; el rol 'operativo' solo las de su
-- establecimiento (sin establecimiento asignado no ve ninguna).
-- La escritura (carga de datos, RF de registro) se habilita en el siguiente paso.
drop policy if exists "mediciones_lectura" on public.mediciones;
create policy "mediciones_lectura" on public.mediciones
  for select to authenticated
  using (
    (select public.mi_perfil_activo())
    and (
      (select public.mi_rol()) <> 'operativo'
      or establecimiento_id = (select public.mi_establecimiento())
    )
  );

-- Auditoría: solo el administrador la lee. Nadie la modifica ni la borra.
drop policy if exists "auditoria_lectura_admin" on public.auditoria;
create policy "auditoria_lectura_admin" on public.auditoria
  for select to authenticated
  using ((select public.es_administrador()));


-- ---------------------------------------------------------------------
-- 5. MÓDULO DE DATOS (RF-06, RNF-05, RF-08, RF-09)
--    Los datos de ESSI/SES, SAP, el Gestor de Camas y Personal entran por
--    carga de CSV o registro manual. Los indicadores se CALCULAN de ellos.
--    Solo datos AGREGADOS: ninguna tabla guarda datos personales de
--    pacientes (nombres, DNI, historias clínicas) – Ley 29733.
-- ---------------------------------------------------------------------

-- 5.1 Ajustes a tablas existentes ---------------------------------------

-- Las mediciones calculadas por el sistema tienen origen 'calculado'.
alter table public.mediciones drop constraint if exists mediciones_origen_check;
alter table public.mediciones add constraint mediciones_origen_check
  check (origen in ('trabajo', 'simulado', 'manual', 'importado', 'calculado'));

-- Cómo calcula el sistema cada indicador (se muestra en la ficha).
alter table public.indicadores add column if not exists calculo text;

-- 5.2 Tablas -------------------------------------------------------------

create table if not exists public.cargas (
  id               bigint generated always as identity primary key,
  fuente           text not null check (fuente in ('ESSI', 'SES', 'SAP', 'GESTOR_CAMAS', 'PERSONAL', 'MANUAL')),
  destino          text not null check (destino in ('citas', 'camas', 'stock', 'personal')),
  archivo          text,
  usuario_id       uuid default auth.uid() references public.perfiles (id) on delete set null,
  fecha            timestamptz not null default now(),
  filas_total      integer not null default 0 check (filas_total >= 0),
  filas_ok         integer not null default 0 check (filas_ok >= 0),
  filas_rechazadas integer not null default 0 check (filas_rechazadas >= 0),
  estado           text not null check (estado in ('completada', 'parcial', 'rechazada')),
  detalle_errores  jsonb not null default '[]'::jsonb
);
comment on table public.cargas is 'Historial de cargas de datos (CSV o registro manual) con su resultado y errores por fila.';
create index if not exists cargas_usuario_fecha_idx on public.cargas (usuario_id, fecha desc);
create index if not exists cargas_destino_fecha_idx on public.cargas (destino, fecha desc);

create table if not exists public.medicamentos (
  id           bigint generated always as identity primary key,
  codigo       text not null unique,
  nombre       text not null,
  presentacion text not null,
  esencial     boolean not null default true
);
comment on table public.medicamentos is 'Catálogo de medicamentos (código SAP). esencial = cuenta para la disponibilidad de medicamentos vitales.';

-- Columnas comunes de las tablas de datos de origen:
--   origen: 'simulado' (semilla), 'carga' (CSV) o 'manual' (formulario)
--   carga_id: última carga que escribió la fila
--   periodo: mes (primer día) al que pertenece la fila; lo usa el cálculo.
-- La Red ('red') es un consolidado calculado: no recibe datos directos.

create table if not exists public.citas_agregadas (
  id                 bigint generated always as identity primary key,
  establecimiento_id text not null references public.establecimientos (id) check (establecimiento_id <> 'red'),
  especialidad       text not null check (length(trim(especialidad)) between 1 and 80),
  periodo            date not null check (extract(day from periodo) = 1),
  citas_otorgadas    integer not null check (citas_otorgadas >= 0),
  suma_dias_espera   numeric not null check (suma_dias_espera >= 0),
  citas_programadas  integer not null check (citas_programadas >= 0),
  inasistencias      integer not null check (inasistencias >= 0),
  origen             text not null default 'carga' check (origen in ('simulado', 'carga', 'manual')),
  carga_id           bigint references public.cargas (id) on delete set null,
  actualizado_por    uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en     timestamptz not null default now(),
  constraint citas_inasistencias_coherentes check (inasistencias <= citas_programadas),
  constraint citas_clave unique (establecimiento_id, especialidad, periodo)
);
comment on table public.citas_agregadas is 'Citas de consulta externa agregadas por mes y especialidad (ESSI/SES). Sin datos personales.';

create table if not exists public.camas_registro (
  id                 bigint generated always as identity primary key,
  establecimiento_id text not null references public.establecimientos (id) check (establecimiento_id <> 'red'),
  servicio           text not null check (length(trim(servicio)) between 1 and 80),
  fecha              date not null,
  periodo            date generated always as (date_trunc('month', fecha::timestamp)::date) stored,
  camas_totales      integer not null check (camas_totales >= 0),
  camas_ocupadas     integer not null check (camas_ocupadas >= 0),
  ingresos           integer not null check (ingresos >= 0),
  egresos            integer not null check (egresos >= 0),
  dias_estancia      integer not null check (dias_estancia >= 0),
  origen             text not null default 'carga' check (origen in ('simulado', 'carga', 'manual')),
  carga_id           bigint references public.cargas (id) on delete set null,
  actualizado_por    uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en     timestamptz not null default now(),
  constraint camas_ocupadas_coherentes check (camas_ocupadas <= camas_totales),
  constraint camas_clave unique (establecimiento_id, servicio, fecha)
);
comment on table public.camas_registro is 'Censo de camas por servicio y fecha (Gestor de Camas). dias_estancia = días de estancia de los egresos de esa fecha.';
create index if not exists camas_periodo_idx on public.camas_registro (periodo);

create table if not exists public.stock_medicamentos (
  id                 bigint generated always as identity primary key,
  establecimiento_id text not null references public.establecimientos (id) check (establecimiento_id <> 'red'),
  medicamento_id     bigint not null references public.medicamentos (id),
  fecha              date not null,
  periodo            date generated always as (date_trunc('month', fecha::timestamp)::date) stored,
  stock_actual       integer not null check (stock_actual >= 0),
  stock_minimo       integer not null check (stock_minimo >= 0),
  consumo_mensual    integer not null check (consumo_mensual >= 0),
  origen             text not null default 'carga' check (origen in ('simulado', 'carga', 'manual')),
  carga_id           bigint references public.cargas (id) on delete set null,
  actualizado_por    uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en     timestamptz not null default now(),
  constraint stock_clave unique (establecimiento_id, medicamento_id, fecha)
);
comment on table public.stock_medicamentos is 'Stock de medicamentos por establecimiento y fecha (SAP).';
create index if not exists stock_periodo_idx on public.stock_medicamentos (periodo);

create table if not exists public.personal_dotacion (
  id                 bigint generated always as identity primary key,
  establecimiento_id text not null references public.establecimientos (id) check (establecimiento_id <> 'red'),
  servicio           text not null check (length(trim(servicio)) between 1 and 80),
  periodo            date not null check (extract(day from periodo) = 1),
  requerido          integer not null check (requerido >= 0),
  actual             integer not null check (actual >= 0),
  origen             text not null default 'carga' check (origen in ('simulado', 'carga', 'manual')),
  carga_id           bigint references public.cargas (id) on delete set null,
  actualizado_por    uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en     timestamptz not null default now(),
  constraint personal_clave unique (establecimiento_id, servicio, periodo)
);
comment on table public.personal_dotacion is 'Dotación de personal asistencial requerido y actual por servicio y mes.';

-- 5.3 Permisos (funciones auxiliares) -------------------------------------

-- Lectura: todos los roles activos ven todo, salvo el operativo (solo su establecimiento).
create or replace function public.puede_leer_datos(p_establecimiento text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.mi_perfil_activo()
    and (public.mi_rol() <> 'operativo' or p_establecimiento = public.mi_establecimiento()),
    false)
$$;

-- Escritura: responsable de datos y administrador en cualquier establecimiento;
-- el operativo solo camas y stock de SU establecimiento.
create or replace function public.puede_escribir_datos(p_tabla text, p_establecimiento text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.mi_rol() in ('responsable_datos', 'administrador')
    or (
      public.mi_rol() = 'operativo'
      and p_tabla in ('camas_registro', 'stock_medicamentos')
      and p_establecimiento = public.mi_establecimiento()
    ),
    false)
$$;

-- 5.4 Cálculo de indicadores ------------------------------------------------
-- Calcula los indicadores del periodo (mes) desde las tablas de origen y
-- hace upsert en mediciones con origen 'calculado', por establecimiento y
-- para la Red consolidada (las mismas sumas con todos los establecimientos
-- que tienen datos). Sin datos de origen, la medición queda como estaba.
-- Uso interno: lo llaman los triggers y recalcular_mediciones().
create or replace function public.calcular_indicadores(p_periodo date, p_codigos text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  if p_periodo is null or extract(day from p_periodo) <> 1 then
    raise exception 'El periodo debe ser el primer día del mes.';
  end if;

  with
  citas as (
    select coalesce(establecimiento_id, 'red') as est,
           sum(suma_dias_espera) as dias, sum(citas_otorgadas) as otorgadas,
           sum(inasistencias) as inasistencias, sum(citas_programadas) as programadas
    from public.citas_agregadas where periodo = p_periodo
    group by grouping sets ((establecimiento_id), ())
  ),
  camas as (
    select coalesce(establecimiento_id, 'red') as est,
           sum(camas_ocupadas) as ocupadas, sum(camas_totales) as totales,
           sum(dias_estancia) as dias, sum(egresos) as egresos
    from public.camas_registro where periodo = p_periodo
    group by grouping sets ((establecimiento_id), ())
  ),
  -- Último registro del mes de cada medicamento esencial en cada establecimiento.
  ultimo_stock as (
    select distinct on (s.establecimiento_id, s.medicamento_id) s.establecimiento_id, s.stock_actual
    from public.stock_medicamentos s
    join public.medicamentos m on m.id = s.medicamento_id and m.esencial
    where s.periodo = p_periodo
    order by s.establecimiento_id, s.medicamento_id, s.fecha desc
  ),
  stock as (
    select coalesce(establecimiento_id, 'red') as est,
           count(*) filter (where stock_actual > 0) as con_stock, count(*) as items
    from ultimo_stock
    group by grouping sets ((establecimiento_id), ())
  ),
  personal as (
    select coalesce(establecimiento_id, 'red') as est,
           sum(requerido) as requerido, sum(actual) as actual
    from public.personal_dotacion where periodo = p_periodo
    group by grouping sets ((establecimiento_id), ())
  ),
  valores (codigo, est, valor) as (
              select 'dif-consulta', est, dias / nullif(otorgadas, 0) from citas
    union all select 'inasistencia', est, 100.0 * inasistencias / nullif(programadas, 0) from citas
    union all select 'ocupacion', est, 100.0 * ocupadas / nullif(totales, 0) from camas
    union all select 'estancia', est, dias::numeric / nullif(egresos, 0) from camas
    union all select 'medicamentos', est, 100.0 * con_stock / nullif(items, 0) from stock
    union all select 'brecha-personal', est, 100.0 * (requerido - actual) / nullif(requerido, 0) from personal
  )
  insert into public.mediciones (indicador_id, establecimiento_id, periodo, valor, origen, created_by)
  select i.id, v.est, p_periodo, round(v.valor, i.decimales), 'calculado', auth.uid()
  from valores v
  join public.indicadores i on i.codigo = v.codigo
  where v.valor is not null and v.codigo = any (p_codigos)
  on conflict (indicador_id, establecimiento_id, periodo) do update
    set valor = excluded.valor, origen = excluded.origen,
        created_by = excluded.created_by, created_at = now();

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.calcular_indicadores(date, text[]) from public, anon, authenticated;

-- Recalcular a pedido todos los indicadores de un periodo
-- (responsable de datos o administrador). Queda en auditoría.
create or replace function public.recalcular_mediciones(p_periodo date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  if coalesce(public.mi_rol() not in ('responsable_datos', 'administrador'), true) then
    raise exception 'Solo el responsable de datos o el administrador pueden recalcular indicadores.';
  end if;
  v_n := public.calcular_indicadores(
    date_trunc('month', p_periodo::timestamp)::date,
    array['dif-consulta', 'inasistencia', 'ocupacion', 'estancia', 'medicamentos', 'brecha-personal']);
  insert into public.auditoria (usuario_id, accion, tabla, detalle)
  values (auth.uid(), 'recalculo_indicadores', 'mediciones',
          jsonb_build_object('periodo', date_trunc('month', p_periodo::timestamp)::date, 'mediciones', v_n));
  return v_n;
end;
$$;
revoke all on function public.recalcular_mediciones(date) from public, anon;
grant execute on function public.recalcular_mediciones(date) to authenticated;

-- 5.5 Triggers de las tablas de datos ---------------------------------------

-- Antes de guardar: fechas no futuras (hora de Lima) y trazabilidad.
create or replace function public.validar_registro_datos()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_hoy date := (now() at time zone 'America/Lima')::date;
begin
  if tg_table_name in ('camas_registro', 'stock_medicamentos') then
    if new.fecha > v_hoy then
      raise exception 'La fecha % es futura: no se aceptan registros con fecha posterior a hoy.', new.fecha;
    end if;
  elsif new.periodo > date_trunc('month', v_hoy::timestamp)::date then
    raise exception 'El periodo % es futuro.', to_char(new.periodo, 'YYYY-MM');
  end if;
  new.actualizado_por := auth.uid();
  new.actualizado_en := now();
  return new;
end;
$$;

-- Después de cada sentencia: recalcula los indicadores de los periodos
-- afectados y audita los cambios hechos fuera de una carga (las cargas se
-- auditan en la tabla cargas). Usa tablas de transición: un solo cálculo
-- por periodo aunque la carga tenga miles de filas.
create or replace function public.datos_tras_cambio()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_codigos  text[];
  v_periodos date[];
  v_periodo  date;
  v_filas    integer;
begin
  v_codigos := case tg_table_name
    when 'citas_agregadas'    then array['dif-consulta', 'inasistencia']
    when 'camas_registro'     then array['ocupacion', 'estancia']
    when 'stock_medicamentos' then array['medicamentos']
    when 'personal_dotacion'  then array['brecha-personal']
  end;

  if tg_op = 'INSERT' then
    select array_agg(distinct periodo), count(*) into v_periodos, v_filas from nuevas;
  elsif tg_op = 'UPDATE' then
    select array_agg(distinct periodo), count(*) / 2 into v_periodos, v_filas
    from (select periodo from nuevas union all select periodo from viejas) t;
  else
    select array_agg(distinct periodo), count(*) into v_periodos, v_filas from viejas;
  end if;

  if coalesce(v_filas, 0) = 0 then
    return null;
  end if;

  foreach v_periodo in array v_periodos loop
    perform public.calcular_indicadores(v_periodo, v_codigos);
  end loop;

  -- Cambio directo (SQL Editor, API) fuera de procesar_carga(): auditar aquí.
  if coalesce(current_setting('sig.carga_id', true), '') = '' then
    insert into public.auditoria (usuario_id, accion, tabla, detalle)
    values (auth.uid(), 'cambio_datos', tg_table_name,
            jsonb_build_object('operacion', lower(tg_op), 'filas', v_filas, 'periodos', to_jsonb(v_periodos)));
  end if;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['citas_agregadas', 'camas_registro', 'stock_medicamentos', 'personal_dotacion'] loop
    execute format('drop trigger if exists validar_registro on public.%I', t);
    execute format('create trigger validar_registro before insert or update on public.%I
                    for each row execute function public.validar_registro_datos()', t);
    execute format('drop trigger if exists recalcular_al_insertar on public.%I', t);
    execute format('create trigger recalcular_al_insertar after insert on public.%I
                    referencing new table as nuevas
                    for each statement execute function public.datos_tras_cambio()', t);
    execute format('drop trigger if exists recalcular_al_actualizar on public.%I', t);
    execute format('create trigger recalcular_al_actualizar after update on public.%I
                    referencing old table as viejas new table as nuevas
                    for each statement execute function public.datos_tras_cambio()', t);
    execute format('drop trigger if exists recalcular_al_borrar on public.%I', t);
    execute format('create trigger recalcular_al_borrar after delete on public.%I
                    referencing old table as viejas
                    for each statement execute function public.datos_tras_cambio()', t);
  end loop;
end $$;

-- Auditoría de cada carga o registro manual.
create or replace function public.auditar_carga()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.auditoria (usuario_id, accion, tabla, detalle)
  values (
    new.usuario_id,
    case when new.fuente = 'MANUAL' then 'registro_manual' else 'carga_datos' end,
    'cargas',
    jsonb_build_object(
      'carga_id', new.id, 'fuente', new.fuente, 'destino', new.destino, 'archivo', new.archivo,
      'filas_total', new.filas_total, 'filas_ok', new.filas_ok,
      'filas_rechazadas', new.filas_rechazadas, 'estado', new.estado)
  );
  return null;
end;
$$;

drop trigger if exists auditar_carga on public.cargas;
create trigger auditar_carga
  after insert on public.cargas
  for each row execute function public.auditar_carga();

-- 5.6 Procesar una carga (CSV o registro manual) ----------------------------
-- SECURITY INVOKER: corre con los permisos del usuario, así RLS decide qué
-- puede escribir. Todo en una transacción: o se guarda la carga completa
-- (filas válidas + registro en cargas + auditoría + recálculo) o nada.
-- La aplicación valida antes cada fila (tipos, fechas, coherencia, permisos)
-- y envía solo las válidas; las rechazadas van en p_errores.
create or replace function public.procesar_carga(
  p_destino text, p_fuente text, p_archivo text,
  p_filas jsonb, p_filas_total integer, p_errores jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_ok     integer;
  v_carga  bigint;
  v_estado text;
  v_n      integer := 0;
  v_origen text := case when p_fuente = 'MANUAL' then 'manual' else 'carga' end;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión iniciada.';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' or jsonb_typeof(p_errores) is distinct from 'array' then
    raise exception 'Formato de carga no válido.';
  end if;
  if (p_destino, p_fuente) not in (
       ('citas', 'ESSI'), ('citas', 'SES'), ('camas', 'GESTOR_CAMAS'), ('camas', 'MANUAL'),
       ('stock', 'SAP'), ('stock', 'MANUAL'), ('personal', 'PERSONAL')) then
    raise exception 'Fuente % no válida para %.', p_fuente, p_destino;
  end if;
  v_ok := jsonb_array_length(p_filas);
  if v_ok > 5000 then
    raise exception 'La carga supera el límite de 5,000 filas.';
  end if;
  if p_filas_total is null or p_filas_total < v_ok then
    raise exception 'Total de filas no válido.';
  end if;

  v_estado := case when v_ok = 0 then 'rechazada' when v_ok < p_filas_total then 'parcial' else 'completada' end;

  insert into public.cargas (fuente, destino, archivo, usuario_id, filas_total, filas_ok,
                             filas_rechazadas, estado, detalle_errores)
  values (p_fuente, p_destino, left(p_archivo, 200), auth.uid(), p_filas_total, v_ok,
          p_filas_total - v_ok, v_estado, p_errores)
  returning id into v_carga;

  if v_ok = 0 then
    return jsonb_build_object('carga_id', v_carga, 'estado', v_estado, 'filas_ok', 0);
  end if;

  -- Marca la transacción: los triggers no duplican la auditoría.
  perform set_config('sig.carga_id', v_carga::text, true);

  if p_destino = 'citas' then
    insert into public.citas_agregadas as d (establecimiento_id, especialidad, periodo, citas_otorgadas,
      suma_dias_espera, citas_programadas, inasistencias, origen, carga_id)
    select f.establecimiento_id, f.especialidad, f.periodo, f.citas_otorgadas, f.suma_dias_espera,
           f.citas_programadas, f.inasistencias, v_origen, v_carga
    from jsonb_to_recordset(p_filas) as f(establecimiento_id text, especialidad text, periodo date,
      citas_otorgadas integer, suma_dias_espera numeric, citas_programadas integer, inasistencias integer)
    on conflict on constraint citas_clave do update set
      citas_otorgadas = excluded.citas_otorgadas, suma_dias_espera = excluded.suma_dias_espera,
      citas_programadas = excluded.citas_programadas, inasistencias = excluded.inasistencias,
      origen = excluded.origen, carga_id = excluded.carga_id;
    get diagnostics v_n = row_count;

  elsif p_destino = 'camas' then
    insert into public.camas_registro as d (establecimiento_id, servicio, fecha, camas_totales,
      camas_ocupadas, ingresos, egresos, dias_estancia, origen, carga_id)
    select f.establecimiento_id, f.servicio, f.fecha, f.camas_totales, f.camas_ocupadas,
           f.ingresos, f.egresos, f.dias_estancia, v_origen, v_carga
    from jsonb_to_recordset(p_filas) as f(establecimiento_id text, servicio text, fecha date,
      camas_totales integer, camas_ocupadas integer, ingresos integer, egresos integer, dias_estancia integer)
    on conflict on constraint camas_clave do update set
      camas_totales = excluded.camas_totales, camas_ocupadas = excluded.camas_ocupadas,
      ingresos = excluded.ingresos, egresos = excluded.egresos, dias_estancia = excluded.dias_estancia,
      origen = excluded.origen, carga_id = excluded.carga_id;
    get diagnostics v_n = row_count;

  elsif p_destino = 'stock' then
    insert into public.stock_medicamentos as d (establecimiento_id, medicamento_id, fecha, stock_actual,
      stock_minimo, consumo_mensual, origen, carga_id)
    select f.establecimiento_id, m.id, f.fecha, f.stock_actual, f.stock_minimo, f.consumo_mensual,
           v_origen, v_carga
    from jsonb_to_recordset(p_filas) as f(establecimiento_id text, codigo_medicamento text, fecha date,
      stock_actual integer, stock_minimo integer, consumo_mensual integer)
    join public.medicamentos m on m.codigo = f.codigo_medicamento
    on conflict on constraint stock_clave do update set
      stock_actual = excluded.stock_actual, stock_minimo = excluded.stock_minimo,
      consumo_mensual = excluded.consumo_mensual, origen = excluded.origen, carga_id = excluded.carga_id;
    get diagnostics v_n = row_count;

  elsif p_destino = 'personal' then
    insert into public.personal_dotacion as d (establecimiento_id, servicio, periodo, requerido, actual,
      origen, carga_id)
    select f.establecimiento_id, f.servicio, f.periodo, f.requerido, f.actual, v_origen, v_carga
    from jsonb_to_recordset(p_filas) as f(establecimiento_id text, servicio text, periodo date,
      requerido integer, actual integer)
    on conflict on constraint personal_clave do update set
      requerido = excluded.requerido, actual = excluded.actual,
      origen = excluded.origen, carga_id = excluded.carga_id;
    get diagnostics v_n = row_count;
  end if;

  if v_n <> v_ok then
    raise exception 'Se esperaban % filas y se guardaron %. Revise los códigos de medicamento.', v_ok, v_n;
  end if;

  perform set_config('sig.carga_id', '', true);
  return jsonb_build_object('carga_id', v_carga, 'estado', v_estado, 'filas_ok', v_n);
end;
$$;
revoke all on function public.procesar_carga(text, text, text, jsonb, integer, jsonb) from public, anon;
grant execute on function public.procesar_carga(text, text, text, jsonb, integer, jsonb) to authenticated;

-- 5.7 Row Level Security de las tablas nuevas ------------------------------

alter table public.cargas             enable row level security;
alter table public.medicamentos       enable row level security;
alter table public.citas_agregadas    enable row level security;
alter table public.camas_registro     enable row level security;
alter table public.stock_medicamentos enable row level security;
alter table public.personal_dotacion  enable row level security;

-- Cargas: las ve quien las hizo y el administrador. Se crean solo con el
-- usuario propio y el destino permitido para su rol. No se modifican ni borran.
drop policy if exists "cargas_lectura" on public.cargas;
create policy "cargas_lectura" on public.cargas
  for select to authenticated
  using (usuario_id = (select auth.uid()) or (select public.es_administrador()));

drop policy if exists "cargas_registro" on public.cargas;
create policy "cargas_registro" on public.cargas
  for insert to authenticated
  with check (
    usuario_id = (select auth.uid())
    and (
      (select public.mi_rol()) in ('responsable_datos', 'administrador')
      or ((select public.mi_rol()) = 'operativo' and destino in ('camas', 'stock'))
    )
  );

-- Catálogo de medicamentos: lo leen los usuarios activos; lo mantienen el
-- responsable de datos y el administrador.
drop policy if exists "medicamentos_lectura" on public.medicamentos;
create policy "medicamentos_lectura" on public.medicamentos
  for select to authenticated
  using ((select public.mi_perfil_activo()));

drop policy if exists "medicamentos_mantenimiento" on public.medicamentos;
create policy "medicamentos_mantenimiento" on public.medicamentos
  for all to authenticated
  using ((select public.mi_rol()) in ('responsable_datos', 'administrador'))
  with check ((select public.mi_rol()) in ('responsable_datos', 'administrador'));

-- Tablas de datos: lectura según rol; insertar/actualizar según rol y
-- establecimiento; borrar solo el administrador.
do $$
declare
  t text;
begin
  foreach t in array array['citas_agregadas', 'camas_registro', 'stock_medicamentos', 'personal_dotacion'] loop
    execute format('drop policy if exists "%s_lectura" on public.%I', t, t);
    execute format('create policy "%s_lectura" on public.%I for select to authenticated
                    using (public.puede_leer_datos(establecimiento_id))', t, t);
    execute format('drop policy if exists "%s_insercion" on public.%I', t, t);
    execute format('create policy "%s_insercion" on public.%I for insert to authenticated
                    with check (public.puede_escribir_datos(%L, establecimiento_id))', t, t, t);
    execute format('drop policy if exists "%s_actualizacion" on public.%I', t, t);
    execute format('create policy "%s_actualizacion" on public.%I for update to authenticated
                    using (public.puede_escribir_datos(%L, establecimiento_id))
                    with check (public.puede_escribir_datos(%L, establecimiento_id))', t, t, t, t);
    execute format('drop policy if exists "%s_borrado" on public.%I', t, t);
    execute format('create policy "%s_borrado" on public.%I for delete to authenticated
                    using ((select public.es_administrador()))', t, t);
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 6. DATOS SEMILLA (demostrativos)
-- ---------------------------------------------------------------------

-- <semilla>
-- Bloque generado por scripts/generar-semilla.mjs (fuentes en scripts/semilla/).
-- No editar a mano: volver a ejecutar el script.
-- ON CONFLICT DO NOTHING: re-ejecutar el esquema no pisa cambios hechos
-- desde la aplicación (metas, umbrales, mediciones cargadas).

insert into public.establecimientos (id, nombre, abreviatura, tipo, orden) values
  ('red', 'Red Asistencial Pasco (consolidado)', 'Red Pasco', 'red', 1),
  ('h2-pasco', 'Hospital II Pasco', 'H. II Pasco', 'hospital', 2),
  ('h1-oxapampa', 'Hospital I Oxapampa', 'H. I Oxapampa', 'hospital', 3),
  ('cap-postas', 'CAP / Postas médicas', 'CAP / Postas', 'primer_nivel', 4)
on conflict (id) do nothing;

insert into public.indicadores
  (codigo, nombre, formula, unidad, decimales, meta, umbral_alerta, sentido, frecuencia, nivel)
values
  ('dif-consulta', 'Diferimiento de consulta externa', 'Σ (fecha de cita otorgada − fecha de solicitud) / N.º de citas otorgadas', 'días', 2, 9.6, 10.56, 'mejor_bajo', 'Mensual', 'estrategico'),
  ('dif-procedimientos', 'Diferimiento de procedimientos', 'Σ (fecha de programación − fecha de solicitud del procedimiento) / N.º de procedimientos', 'días', 2, 5.02, 5.52, 'mejor_bajo', 'Mensual', 'tactico'),
  ('desembalse', 'Avance del desembalse quirúrgico', '(Cirugías embalsadas resueltas / Total de cirugías embalsadas) × 100', '%', 1, 100, 90, 'mejor_alto', 'Mensual', 'estrategico'),
  ('medicamentos', 'Disponibilidad de medicamentos vitales', '(N.º de medicamentos vitales con stock disponible / N.º de medicamentos vitales del petitorio) × 100', '%', 0, 90, 85, 'mejor_alto', 'Mensual', 'tactico'),
  ('ocupacion', 'Ocupación de camas', '(Pacientes-día / Camas-día disponibles) × 100', '%', 0, 85, 90, 'mejor_bajo', 'Mensual', 'operativo'),
  ('estancia', 'Estancia promedio', 'Total de días de estancia de egresos / N.º de egresos hospitalarios', 'días', 1, 5, 5.5, 'mejor_bajo', 'Mensual', 'operativo'),
  ('inasistencia', 'Inasistencia a citas', '(Citas no atendidas por inasistencia / Citas otorgadas) × 100', '%', 0, 10, 12, 'mejor_bajo', 'Mensual', 'operativo'),
  ('brecha-personal', 'Brecha de personal asistencial', '((Personal asistencial requerido − Personal disponible) / Personal requerido) × 100', '%', 0, 10, 12.5, 'mejor_bajo', 'Trimestral', 'estrategico')
on conflict (codigo) do nothing;

-- 348 mediciones: 8 indicadores × establecimientos × 12 meses
-- (2025-12-01 a 2026-11-01). Datos demostrativos.
insert into public.mediciones (indicador_id, establecimiento_id, periodo, valor, origen, created_by)
select i.id, v.establecimiento_id, v.periodo::date, v.valor, v.origen, null
from (values
  ('dif-consulta', 'red', '2025-12-01', 14.8, 'simulado'),
  ('dif-consulta', 'red', '2026-01-01', 14.5, 'simulado'),
  ('dif-consulta', 'red', '2026-02-01', 14.9, 'simulado'),
  ('dif-consulta', 'red', '2026-03-01', 14.1, 'simulado'),
  ('dif-consulta', 'red', '2026-04-01', 13.6, 'simulado'),
  ('dif-consulta', 'red', '2026-05-01', 13.8, 'simulado'),
  ('dif-consulta', 'red', '2026-06-01', 13.2, 'simulado'),
  ('dif-consulta', 'red', '2026-07-01', 12.9, 'simulado'),
  ('dif-consulta', 'red', '2026-08-01', 12.6, 'simulado'),
  ('dif-consulta', 'red', '2026-09-01', 12.4, 'simulado'),
  ('dif-consulta', 'red', '2026-10-01', 12.1, 'simulado'),
  ('dif-consulta', 'red', '2026-11-01', 11.97, 'trabajo'),
  ('dif-consulta', 'h2-pasco', '2025-12-01', 16.57, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-01-01', 16.23, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-02-01', 16.68, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-03-01', 15.78, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-04-01', 15.22, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-05-01', 15.45, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-06-01', 14.78, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-07-01', 14.44, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-08-01', 14.11, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-09-01', 13.88, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-10-01', 13.55, 'simulado'),
  ('dif-consulta', 'h2-pasco', '2026-11-01', 13.4, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2025-12-01', 13.85, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-01-01', 13.57, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-02-01', 13.94, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-03-01', 13.19, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-04-01', 12.73, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-05-01', 12.91, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-06-01', 12.35, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-07-01', 12.07, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-08-01', 11.79, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-09-01', 11.6, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-10-01', 11.32, 'simulado'),
  ('dif-consulta', 'h1-oxapampa', '2026-11-01', 11.2, 'simulado'),
  ('dif-consulta', 'cap-postas', '2025-12-01', 9.64, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-01-01', 9.45, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-02-01', 9.71, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-03-01', 9.19, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-04-01', 8.86, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-05-01', 8.99, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-06-01', 8.6, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-07-01', 8.41, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-08-01', 8.21, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-09-01', 8.08, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-10-01', 7.88, 'simulado'),
  ('dif-consulta', 'cap-postas', '2026-11-01', 7.8, 'simulado'),
  ('dif-procedimientos', 'red', '2025-12-01', 5.4, 'simulado'),
  ('dif-procedimientos', 'red', '2026-01-01', 5.3, 'simulado'),
  ('dif-procedimientos', 'red', '2026-02-01', 5.5, 'simulado'),
  ('dif-procedimientos', 'red', '2026-03-01', 5.2, 'simulado'),
  ('dif-procedimientos', 'red', '2026-04-01', 5.1, 'simulado'),
  ('dif-procedimientos', 'red', '2026-05-01', 5.2, 'simulado'),
  ('dif-procedimientos', 'red', '2026-06-01', 5, 'simulado'),
  ('dif-procedimientos', 'red', '2026-07-01', 4.9, 'simulado'),
  ('dif-procedimientos', 'red', '2026-08-01', 5.1, 'simulado'),
  ('dif-procedimientos', 'red', '2026-09-01', 5, 'simulado'),
  ('dif-procedimientos', 'red', '2026-10-01', 5.05, 'simulado'),
  ('dif-procedimientos', 'red', '2026-11-01', 5.02, 'trabajo'),
  ('dif-procedimientos', 'h2-pasco', '2025-12-01', 6.02, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-01-01', 5.91, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-02-01', 6.14, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-03-01', 5.8, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-04-01', 5.69, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-05-01', 5.8, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-06-01', 5.58, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-07-01', 5.47, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-08-01', 5.69, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-09-01', 5.58, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-10-01', 5.63, 'simulado'),
  ('dif-procedimientos', 'h2-pasco', '2026-11-01', 5.6, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2025-12-01', 5.06, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-01-01', 4.96, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-02-01', 5.15, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-03-01', 4.87, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-04-01', 4.77, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-05-01', 4.87, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-06-01', 4.68, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-07-01', 4.59, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-08-01', 4.77, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-09-01', 4.68, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-10-01', 4.73, 'simulado'),
  ('dif-procedimientos', 'h1-oxapampa', '2026-11-01', 4.7, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2025-12-01', 4.2, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-01-01', 4.12, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-02-01', 4.27, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-03-01', 4.04, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-04-01', 3.96, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-05-01', 4.04, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-06-01', 3.88, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-07-01', 3.81, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-08-01', 3.96, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-09-01', 3.88, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-10-01', 3.92, 'simulado'),
  ('dif-procedimientos', 'cap-postas', '2026-11-01', 3.9, 'simulado'),
  ('desembalse', 'red', '2025-12-01', 12.4, 'simulado'),
  ('desembalse', 'red', '2026-01-01', 18.9, 'simulado'),
  ('desembalse', 'red', '2026-02-01', 24.6, 'simulado'),
  ('desembalse', 'red', '2026-03-01', 31.2, 'simulado'),
  ('desembalse', 'red', '2026-04-01', 36.8, 'simulado'),
  ('desembalse', 'red', '2026-05-01', 42.5, 'simulado'),
  ('desembalse', 'red', '2026-06-01', 47.3, 'simulado'),
  ('desembalse', 'red', '2026-07-01', 52, 'simulado'),
  ('desembalse', 'red', '2026-08-01', 56.9, 'simulado'),
  ('desembalse', 'red', '2026-09-01', 61.4, 'simulado'),
  ('desembalse', 'red', '2026-10-01', 64.8, 'simulado'),
  ('desembalse', 'red', '2026-11-01', 68.1, 'trabajo'),
  ('desembalse', 'h2-pasco', '2025-12-01', 11.7, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-01-01', 17.8, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-02-01', 23.2, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-03-01', 29.4, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-04-01', 34.7, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-05-01', 40.1, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-06-01', 44.6, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-07-01', 49, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-08-01', 53.6, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-09-01', 57.9, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-10-01', 61.1, 'simulado'),
  ('desembalse', 'h2-pasco', '2026-11-01', 64.2, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2025-12-01', 14.5, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-01-01', 22.1, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-02-01', 28.7, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-03-01', 36.4, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-04-01', 43, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-05-01', 49.6, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-06-01', 55.2, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-07-01', 60.7, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-08-01', 66.4, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-09-01', 71.7, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-10-01', 75.6, 'simulado'),
  ('desembalse', 'h1-oxapampa', '2026-11-01', 79.5, 'simulado'),
  ('medicamentos', 'red', '2025-12-01', 83, 'simulado'),
  ('medicamentos', 'red', '2026-01-01', 84, 'simulado'),
  ('medicamentos', 'red', '2026-02-01', 82, 'simulado'),
  ('medicamentos', 'red', '2026-03-01', 85, 'simulado'),
  ('medicamentos', 'red', '2026-04-01', 86, 'simulado'),
  ('medicamentos', 'red', '2026-05-01', 84, 'simulado'),
  ('medicamentos', 'red', '2026-06-01', 85, 'simulado'),
  ('medicamentos', 'red', '2026-07-01', 87, 'simulado'),
  ('medicamentos', 'red', '2026-08-01', 88, 'simulado'),
  ('medicamentos', 'red', '2026-09-01', 86, 'simulado'),
  ('medicamentos', 'red', '2026-10-01', 86, 'simulado'),
  ('medicamentos', 'red', '2026-11-01', 87, 'simulado'),
  ('medicamentos', 'h2-pasco', '2025-12-01', 85, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-01-01', 86, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-02-01', 84, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-03-01', 87, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-04-01', 88, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-05-01', 86, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-06-01', 87, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-07-01', 89, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-08-01', 90, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-09-01', 88, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-10-01', 88, 'simulado'),
  ('medicamentos', 'h2-pasco', '2026-11-01', 89, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2025-12-01', 82, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-01-01', 83, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-02-01', 81, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-03-01', 84, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-04-01', 85, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-05-01', 83, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-06-01', 84, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-07-01', 86, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-08-01', 87, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-09-01', 85, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-10-01', 85, 'simulado'),
  ('medicamentos', 'h1-oxapampa', '2026-11-01', 86, 'simulado'),
  ('medicamentos', 'cap-postas', '2025-12-01', 77, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-01-01', 78, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-02-01', 76, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-03-01', 79, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-04-01', 80, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-05-01', 78, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-06-01', 79, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-07-01', 81, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-08-01', 82, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-09-01', 80, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-10-01', 80, 'simulado'),
  ('medicamentos', 'cap-postas', '2026-11-01', 81, 'simulado'),
  ('ocupacion', 'red', '2025-12-01', 74, 'simulado'),
  ('ocupacion', 'red', '2026-01-01', 76, 'simulado'),
  ('ocupacion', 'red', '2026-02-01', 79, 'simulado'),
  ('ocupacion', 'red', '2026-03-01', 81, 'simulado'),
  ('ocupacion', 'red', '2026-04-01', 83, 'simulado'),
  ('ocupacion', 'red', '2026-05-01', 82, 'simulado'),
  ('ocupacion', 'red', '2026-06-01', 80, 'simulado'),
  ('ocupacion', 'red', '2026-07-01', 77, 'simulado'),
  ('ocupacion', 'red', '2026-08-01', 76, 'simulado'),
  ('ocupacion', 'red', '2026-09-01', 78, 'simulado'),
  ('ocupacion', 'red', '2026-10-01', 79, 'simulado'),
  ('ocupacion', 'red', '2026-11-01', 78, 'simulado'),
  ('ocupacion', 'h2-pasco', '2025-12-01', 82, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-01-01', 84, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-02-01', 87, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-03-01', 89, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-04-01', 92, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-05-01', 90, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-06-01', 88, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-07-01', 85, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-08-01', 84, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-09-01', 86, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-10-01', 87, 'simulado'),
  ('ocupacion', 'h2-pasco', '2026-11-01', 86, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2025-12-01', 65, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-01-01', 67, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-02-01', 70, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-03-01', 72, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-04-01', 73, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-05-01', 73, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-06-01', 71, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-07-01', 68, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-08-01', 67, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-09-01', 69, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-10-01', 70, 'simulado'),
  ('ocupacion', 'h1-oxapampa', '2026-11-01', 69, 'simulado'),
  ('estancia', 'red', '2025-12-01', 6.1, 'simulado'),
  ('estancia', 'red', '2026-01-01', 5.9, 'simulado'),
  ('estancia', 'red', '2026-02-01', 6, 'simulado'),
  ('estancia', 'red', '2026-03-01', 5.8, 'simulado'),
  ('estancia', 'red', '2026-04-01', 5.7, 'simulado'),
  ('estancia', 'red', '2026-05-01', 5.9, 'simulado'),
  ('estancia', 'red', '2026-06-01', 5.6, 'simulado'),
  ('estancia', 'red', '2026-07-01', 5.5, 'simulado'),
  ('estancia', 'red', '2026-08-01', 5.6, 'simulado'),
  ('estancia', 'red', '2026-09-01', 5.4, 'simulado'),
  ('estancia', 'red', '2026-10-01', 5.5, 'simulado'),
  ('estancia', 'red', '2026-11-01', 5.4, 'simulado'),
  ('estancia', 'h2-pasco', '2025-12-01', 6.6, 'simulado'),
  ('estancia', 'h2-pasco', '2026-01-01', 6.3, 'simulado'),
  ('estancia', 'h2-pasco', '2026-02-01', 6.4, 'simulado'),
  ('estancia', 'h2-pasco', '2026-03-01', 6.2, 'simulado'),
  ('estancia', 'h2-pasco', '2026-04-01', 6.1, 'simulado'),
  ('estancia', 'h2-pasco', '2026-05-01', 6.3, 'simulado'),
  ('estancia', 'h2-pasco', '2026-06-01', 6, 'simulado'),
  ('estancia', 'h2-pasco', '2026-07-01', 5.9, 'simulado'),
  ('estancia', 'h2-pasco', '2026-08-01', 6, 'simulado'),
  ('estancia', 'h2-pasco', '2026-09-01', 5.8, 'simulado'),
  ('estancia', 'h2-pasco', '2026-10-01', 5.9, 'simulado'),
  ('estancia', 'h2-pasco', '2026-11-01', 5.8, 'simulado'),
  ('estancia', 'h1-oxapampa', '2025-12-01', 5.2, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-01-01', 5, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-02-01', 5.1, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-03-01', 4.9, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-04-01', 4.9, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-05-01', 5, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-06-01', 4.8, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-07-01', 4.7, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-08-01', 4.8, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-09-01', 4.6, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-10-01', 4.7, 'simulado'),
  ('estancia', 'h1-oxapampa', '2026-11-01', 4.6, 'simulado'),
  ('inasistencia', 'red', '2025-12-01', 17, 'simulado'),
  ('inasistencia', 'red', '2026-01-01', 16, 'simulado'),
  ('inasistencia', 'red', '2026-02-01', 18, 'simulado'),
  ('inasistencia', 'red', '2026-03-01', 16, 'simulado'),
  ('inasistencia', 'red', '2026-04-01', 15, 'simulado'),
  ('inasistencia', 'red', '2026-05-01', 16, 'simulado'),
  ('inasistencia', 'red', '2026-06-01', 15, 'simulado'),
  ('inasistencia', 'red', '2026-07-01', 14, 'simulado'),
  ('inasistencia', 'red', '2026-08-01', 15, 'simulado'),
  ('inasistencia', 'red', '2026-09-01', 14, 'simulado'),
  ('inasistencia', 'red', '2026-10-01', 13, 'simulado'),
  ('inasistencia', 'red', '2026-11-01', 14, 'simulado'),
  ('inasistencia', 'h2-pasco', '2025-12-01', 16, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-01-01', 15, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-02-01', 17, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-03-01', 15, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-04-01', 14, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-05-01', 15, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-06-01', 14, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-07-01', 13, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-08-01', 14, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-09-01', 13, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-10-01', 12, 'simulado'),
  ('inasistencia', 'h2-pasco', '2026-11-01', 13, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2025-12-01', 18, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-01-01', 17, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-02-01', 19, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-03-01', 17, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-04-01', 16, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-05-01', 17, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-06-01', 16, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-07-01', 15, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-08-01', 16, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-09-01', 15, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-10-01', 14, 'simulado'),
  ('inasistencia', 'h1-oxapampa', '2026-11-01', 15, 'simulado'),
  ('inasistencia', 'cap-postas', '2025-12-01', 21, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-01-01', 19, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-02-01', 22, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-03-01', 19, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-04-01', 18, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-05-01', 19, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-06-01', 18, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-07-01', 17, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-08-01', 18, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-09-01', 17, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-10-01', 16, 'simulado'),
  ('inasistencia', 'cap-postas', '2026-11-01', 17, 'simulado'),
  ('brecha-personal', 'red', '2025-12-01', 15, 'simulado'),
  ('brecha-personal', 'red', '2026-01-01', 15, 'simulado'),
  ('brecha-personal', 'red', '2026-02-01', 15, 'simulado'),
  ('brecha-personal', 'red', '2026-03-01', 14, 'simulado'),
  ('brecha-personal', 'red', '2026-04-01', 14, 'simulado'),
  ('brecha-personal', 'red', '2026-05-01', 14, 'simulado'),
  ('brecha-personal', 'red', '2026-06-01', 13, 'simulado'),
  ('brecha-personal', 'red', '2026-07-01', 13, 'simulado'),
  ('brecha-personal', 'red', '2026-08-01', 13, 'simulado'),
  ('brecha-personal', 'red', '2026-09-01', 12, 'simulado'),
  ('brecha-personal', 'red', '2026-10-01', 12, 'simulado'),
  ('brecha-personal', 'red', '2026-11-01', 12, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2025-12-01', 13, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-01-01', 13, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-02-01', 13, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-03-01', 12, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-04-01', 12, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-05-01', 12, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-06-01', 11, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-07-01', 11, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-08-01', 11, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-09-01', 10, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-10-01', 10, 'simulado'),
  ('brecha-personal', 'h2-pasco', '2026-11-01', 10, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2025-12-01', 18, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-01-01', 18, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-02-01', 18, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-03-01', 16, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-04-01', 16, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-05-01', 16, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-06-01', 15, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-07-01', 15, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-08-01', 15, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-09-01', 14, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-10-01', 14, 'simulado'),
  ('brecha-personal', 'h1-oxapampa', '2026-11-01', 14, 'simulado'),
  ('brecha-personal', 'cap-postas', '2025-12-01', 23, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-01-01', 23, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-02-01', 23, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-03-01', 21, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-04-01', 21, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-05-01', 21, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-06-01', 20, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-07-01', 20, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-08-01', 20, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-09-01', 18, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-10-01', 18, 'simulado'),
  ('brecha-personal', 'cap-postas', '2026-11-01', 18, 'simulado')
) as v (codigo, establecimiento_id, periodo, valor, origen)
join public.indicadores i on i.codigo = v.codigo
on conflict (indicador_id, establecimiento_id, periodo) do nothing;

-- Datos de origen demostrativos (origen 'simulado'). Al insertarlos, los
-- triggers recalculan los indicadores de noviembre 2026 que dependen de
-- ellos (origen 'calculado'). Re-ejecutar el esquema no los duplica ni
-- pisa datos cargados después (ON CONFLICT DO NOTHING).

insert into public.medicamentos (codigo, nombre, presentacion, esencial) values
  ('MED001', 'Paracetamol 500 mg', 'Tableta', true),
  ('MED002', 'Amoxicilina 500 mg', 'Cápsula', true),
  ('MED003', 'Metformina 850 mg', 'Tableta', true),
  ('MED004', 'Enalapril 10 mg', 'Tableta', true),
  ('MED005', 'Omeprazol 20 mg', 'Cápsula', true),
  ('MED006', 'Ceftriaxona 1 g', 'Ampolla', true),
  ('MED007', 'Insulina NPH 100 UI/mL', 'Frasco 10 mL', true),
  ('MED008', 'Oxitocina 10 UI', 'Ampolla', true),
  ('MED009', 'Cloruro de sodio 0.9 %', 'Frasco 1 L', true),
  ('MED010', 'Salbutamol 100 mcg', 'Inhalador', true)
on conflict (codigo) do nothing;

-- 270 registros de camas: censo diario por servicio de noviembre 2026.
insert into public.camas_registro
  (establecimiento_id, servicio, fecha, camas_totales, camas_ocupadas, ingresos, egresos, dias_estancia, origen)
select v.e, v.s, v.f::date, v.t, v.o, v.i, v.eg, v.d, 'simulado'
from (values
  ('h2-pasco', 'Medicina', '2026-11-01', 30, 29, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-02', 30, 29, 3, 3, 24),
  ('h2-pasco', 'Medicina', '2026-11-03', 30, 28, 4, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-04', 30, 26, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-05', 30, 25, 4, 4, 32),
  ('h2-pasco', 'Medicina', '2026-11-06', 30, 25, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-07', 30, 27, 4, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-08', 30, 29, 3, 3, 24),
  ('h2-pasco', 'Medicina', '2026-11-09', 30, 29, 3, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-10', 30, 28, 4, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-11', 30, 26, 3, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-12', 30, 25, 4, 3, 24),
  ('h2-pasco', 'Medicina', '2026-11-13', 30, 25, 3, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-14', 30, 27, 4, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-15', 30, 29, 3, 4, 32),
  ('h2-pasco', 'Medicina', '2026-11-16', 30, 29, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-17', 30, 28, 4, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-18', 30, 26, 3, 4, 32),
  ('h2-pasco', 'Medicina', '2026-11-19', 30, 25, 4, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-20', 30, 25, 3, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-21', 30, 27, 4, 3, 24),
  ('h2-pasco', 'Medicina', '2026-11-22', 30, 29, 3, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-23', 30, 29, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-24', 30, 28, 4, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-25', 30, 26, 3, 3, 24),
  ('h2-pasco', 'Medicina', '2026-11-26', 30, 25, 4, 4, 31),
  ('h2-pasco', 'Medicina', '2026-11-27', 30, 25, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-28', 30, 27, 4, 4, 32),
  ('h2-pasco', 'Medicina', '2026-11-29', 30, 29, 3, 3, 23),
  ('h2-pasco', 'Medicina', '2026-11-30', 30, 29, 4, 4, 31),
  ('h2-pasco', 'Cirugía', '2026-11-01', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-02', 24, 22, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-03', 24, 20, 3, 3, 19),
  ('h2-pasco', 'Cirugía', '2026-11-04', 24, 19, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-05', 24, 19, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-06', 24, 21, 4, 4, 26),
  ('h2-pasco', 'Cirugía', '2026-11-07', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-08', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-09', 24, 22, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-10', 24, 20, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-11', 24, 19, 3, 3, 19),
  ('h2-pasco', 'Cirugía', '2026-11-12', 24, 19, 4, 4, 27),
  ('h2-pasco', 'Cirugía', '2026-11-13', 24, 21, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-14', 24, 23, 3, 3, 19),
  ('h2-pasco', 'Cirugía', '2026-11-15', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-16', 24, 22, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-17', 24, 20, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-18', 24, 19, 4, 4, 26),
  ('h2-pasco', 'Cirugía', '2026-11-19', 24, 19, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-20', 24, 21, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-21', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-22', 24, 23, 3, 3, 19),
  ('h2-pasco', 'Cirugía', '2026-11-23', 24, 22, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-24', 24, 20, 4, 4, 27),
  ('h2-pasco', 'Cirugía', '2026-11-25', 24, 19, 3, 3, 19),
  ('h2-pasco', 'Cirugía', '2026-11-26', 24, 19, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-27', 24, 21, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-28', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-29', 24, 23, 3, 3, 20),
  ('h2-pasco', 'Cirugía', '2026-11-30', 24, 22, 4, 4, 26),
  ('h2-pasco', 'Pediatría', '2026-11-01', 14, 10, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-02', 14, 10, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-03', 14, 9, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-04', 14, 9, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-05', 14, 10, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-06', 14, 11, 3, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-07', 14, 11, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-08', 14, 10, 2, 3, 14),
  ('h2-pasco', 'Pediatría', '2026-11-09', 14, 10, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-10', 14, 9, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-11', 14, 9, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-12', 14, 10, 3, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-13', 14, 11, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-14', 14, 11, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-15', 14, 10, 2, 3, 14),
  ('h2-pasco', 'Pediatría', '2026-11-16', 14, 10, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-17', 14, 9, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-18', 14, 9, 3, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-19', 14, 10, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-20', 14, 11, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-21', 14, 11, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-22', 14, 10, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-23', 14, 10, 2, 3, 14),
  ('h2-pasco', 'Pediatría', '2026-11-24', 14, 9, 3, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-25', 14, 9, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-26', 14, 10, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-27', 14, 11, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-28', 14, 11, 2, 2, 9),
  ('h2-pasco', 'Pediatría', '2026-11-29', 14, 10, 2, 2, 10),
  ('h2-pasco', 'Pediatría', '2026-11-30', 14, 10, 3, 3, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-01', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-02', 18, 14, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-03', 18, 14, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-04', 18, 15, 5, 5, 18),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-05', 18, 16, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-06', 18, 16, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-07', 18, 15, 4, 5, 17),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-08', 18, 15, 5, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-09', 18, 14, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-10', 18, 14, 4, 5, 18),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-11', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-12', 18, 16, 5, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-13', 18, 16, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-14', 18, 15, 4, 5, 17),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-15', 18, 15, 5, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-16', 18, 14, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-17', 18, 14, 4, 5, 18),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-18', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-19', 18, 16, 5, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-20', 18, 16, 4, 5, 17),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-21', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-22', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-23', 18, 14, 5, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-24', 18, 14, 4, 5, 18),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-25', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-26', 18, 16, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-27', 18, 16, 5, 5, 17),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-28', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-29', 18, 15, 4, 4, 14),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-30', 18, 14, 5, 5, 18),
  ('h2-pasco', 'UCI', '2026-11-01', 6, 5, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-02', 6, 5, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-03', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-04', 6, 6, 1, 1, 10),
  ('h2-pasco', 'UCI', '2026-11-05', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-06', 6, 6, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-07', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-08', 6, 5, 1, 1, 10),
  ('h2-pasco', 'UCI', '2026-11-09', 6, 5, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-10', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-11', 6, 6, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-12', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-13', 6, 6, 1, 1, 10),
  ('h2-pasco', 'UCI', '2026-11-14', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-15', 6, 5, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-16', 6, 5, 1, 1, 10),
  ('h2-pasco', 'UCI', '2026-11-17', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-18', 6, 6, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-19', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-20', 6, 6, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-21', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-22', 6, 5, 1, 1, 10),
  ('h2-pasco', 'UCI', '2026-11-23', 6, 5, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-24', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-25', 6, 6, 1, 1, 10),
  ('h2-pasco', 'UCI', '2026-11-26', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-27', 6, 6, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-28', 6, 6, 0, 0, 0),
  ('h2-pasco', 'UCI', '2026-11-29', 6, 5, 1, 1, 11),
  ('h2-pasco', 'UCI', '2026-11-30', 6, 5, 1, 1, 10),
  ('h1-oxapampa', 'Medicina', '2026-11-01', 14, 12, 1, 1, 6),
  ('h1-oxapampa', 'Medicina', '2026-11-02', 14, 12, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-03', 14, 11, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-04', 14, 11, 1, 1, 6),
  ('h1-oxapampa', 'Medicina', '2026-11-05', 14, 10, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-06', 14, 10, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-07', 14, 11, 1, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-08', 14, 12, 2, 1, 6),
  ('h1-oxapampa', 'Medicina', '2026-11-09', 14, 12, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-10', 14, 11, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-11', 14, 11, 1, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-12', 14, 10, 2, 1, 6),
  ('h1-oxapampa', 'Medicina', '2026-11-13', 14, 10, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-14', 14, 11, 1, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-15', 14, 12, 2, 2, 12),
  ('h1-oxapampa', 'Medicina', '2026-11-16', 14, 12, 2, 1, 7),
  ('h1-oxapampa', 'Medicina', '2026-11-17', 14, 11, 1, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-18', 14, 11, 2, 2, 12),
  ('h1-oxapampa', 'Medicina', '2026-11-19', 14, 10, 2, 1, 7),
  ('h1-oxapampa', 'Medicina', '2026-11-20', 14, 10, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-21', 14, 11, 1, 2, 12),
  ('h1-oxapampa', 'Medicina', '2026-11-22', 14, 12, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-23', 14, 12, 2, 1, 7),
  ('h1-oxapampa', 'Medicina', '2026-11-24', 14, 11, 1, 2, 12),
  ('h1-oxapampa', 'Medicina', '2026-11-25', 14, 11, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-26', 14, 10, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-27', 14, 10, 1, 1, 6),
  ('h1-oxapampa', 'Medicina', '2026-11-28', 14, 11, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-29', 14, 12, 2, 2, 13),
  ('h1-oxapampa', 'Medicina', '2026-11-30', 14, 12, 2, 2, 13),
  ('h1-oxapampa', 'Cirugía', '2026-11-01', 10, 8, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-02', 10, 7, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-03', 10, 7, 2, 2, 11),
  ('h1-oxapampa', 'Cirugía', '2026-11-04', 10, 6, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-05', 10, 6, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-06', 10, 7, 2, 2, 11),
  ('h1-oxapampa', 'Cirugía', '2026-11-07', 10, 8, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-08', 10, 8, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-09', 10, 7, 2, 2, 10),
  ('h1-oxapampa', 'Cirugía', '2026-11-10', 10, 7, 1, 1, 6),
  ('h1-oxapampa', 'Cirugía', '2026-11-11', 10, 6, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-12', 10, 6, 2, 2, 10),
  ('h1-oxapampa', 'Cirugía', '2026-11-13', 10, 7, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-14', 10, 8, 1, 1, 6),
  ('h1-oxapampa', 'Cirugía', '2026-11-15', 10, 8, 2, 2, 10),
  ('h1-oxapampa', 'Cirugía', '2026-11-16', 10, 7, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-17', 10, 7, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-18', 10, 6, 2, 2, 11),
  ('h1-oxapampa', 'Cirugía', '2026-11-19', 10, 6, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-20', 10, 7, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-21', 10, 8, 2, 2, 11),
  ('h1-oxapampa', 'Cirugía', '2026-11-22', 10, 8, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-23', 10, 7, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-24', 10, 7, 2, 2, 10),
  ('h1-oxapampa', 'Cirugía', '2026-11-25', 10, 6, 1, 1, 6),
  ('h1-oxapampa', 'Cirugía', '2026-11-26', 10, 6, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-27', 10, 7, 2, 2, 10),
  ('h1-oxapampa', 'Cirugía', '2026-11-28', 10, 8, 1, 1, 5),
  ('h1-oxapampa', 'Cirugía', '2026-11-29', 10, 8, 1, 1, 6),
  ('h1-oxapampa', 'Cirugía', '2026-11-30', 10, 7, 2, 2, 10),
  ('h1-oxapampa', 'Pediatría', '2026-11-01', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-02', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-03', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-04', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-05', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-06', 8, 5, 1, 1, 3),
  ('h1-oxapampa', 'Pediatría', '2026-11-07', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-08', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-09', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-10', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-11', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-12', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-13', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-14', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-15', 8, 4, 2, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-16', 8, 4, 1, 1, 3),
  ('h1-oxapampa', 'Pediatría', '2026-11-17', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-18', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-19', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-20', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-21', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-22', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-23', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-24', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-25', 8, 3, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-26', 8, 4, 1, 1, 3),
  ('h1-oxapampa', 'Pediatría', '2026-11-27', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-28', 8, 5, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-29', 8, 4, 1, 1, 4),
  ('h1-oxapampa', 'Pediatría', '2026-11-30', 8, 4, 2, 2, 8),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-01', 10, 7, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-02', 10, 6, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-03', 10, 6, 2, 2, 7),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-04', 10, 7, 2, 3, 9),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-05', 10, 8, 3, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-06', 10, 8, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-07', 10, 7, 2, 2, 7),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-08', 10, 7, 2, 3, 9),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-09', 10, 6, 3, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-10', 10, 6, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-11', 10, 7, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-12', 10, 8, 2, 3, 10),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-13', 10, 8, 3, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-14', 10, 7, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-15', 10, 7, 2, 3, 9),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-16', 10, 6, 2, 2, 7),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-17', 10, 6, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-18', 10, 7, 3, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-19', 10, 8, 2, 3, 9),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-20', 10, 8, 2, 2, 7),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-21', 10, 7, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-22', 10, 7, 3, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-23', 10, 6, 2, 3, 9),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-24', 10, 6, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-25', 10, 7, 2, 2, 7),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-26', 10, 8, 3, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-27', 10, 8, 2, 3, 9),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-28', 10, 7, 2, 2, 6),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-29', 10, 7, 2, 2, 7),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-30', 10, 6, 3, 3, 9)
) as v (e, s, f, t, o, i, eg, d)
on conflict on constraint camas_clave do nothing;

-- 30 registros de stock al 2026-11-30 (mínimo = 2 meses de consumo).
insert into public.stock_medicamentos
  (establecimiento_id, medicamento_id, fecha, stock_actual, stock_minimo, consumo_mensual, origen)
select v.e, m.id, v.f::date, v.st, v.mi, v.co, 'simulado'
from (values
  ('h2-pasco', 'MED001', '2026-11-30', 41000, 36000, 18000),
  ('h1-oxapampa', 'MED001', '2026-11-30', 12000, 14000, 7000),
  ('cap-postas', 'MED001', '2026-11-30', 0, 18000, 9000),
  ('h2-pasco', 'MED002', '2026-11-30', 22000, 18000, 9000),
  ('h1-oxapampa', 'MED002', '2026-11-30', 9000, 7000, 3500),
  ('cap-postas', 'MED002', '2026-11-30', 13000, 12000, 6000),
  ('h2-pasco', 'MED003', '2026-11-30', 15000, 24000, 12000),
  ('h1-oxapampa', 'MED003', '2026-11-30', 9500, 8000, 4000),
  ('cap-postas', 'MED003', '2026-11-30', 11000, 10000, 5000),
  ('h2-pasco', 'MED004', '2026-11-30', 19000, 16000, 8000),
  ('h1-oxapampa', 'MED004', '2026-11-30', 0, 5000, 2500),
  ('cap-postas', 'MED004', '2026-11-30', 7000, 6000, 3000),
  ('h2-pasco', 'MED005', '2026-11-30', 26000, 20000, 10000),
  ('h1-oxapampa', 'MED005', '2026-11-30', 7000, 6000, 3000),
  ('cap-postas', 'MED005', '2026-11-30', 3000, 5000, 2500),
  ('h2-pasco', 'MED006', '2026-11-30', 4200, 3000, 1500),
  ('h1-oxapampa', 'MED006', '2026-11-30', 800, 1000, 500),
  ('cap-postas', 'MED006', '2026-11-30', 200, 160, 80),
  ('h2-pasco', 'MED007', '2026-11-30', 1500, 1200, 600),
  ('h1-oxapampa', 'MED007', '2026-11-30', 400, 300, 150),
  ('cap-postas', 'MED007', '2026-11-30', 0, 240, 120),
  ('h2-pasco', 'MED008', '2026-11-30', 0, 800, 400),
  ('h1-oxapampa', 'MED008', '2026-11-30', 380, 300, 150),
  ('cap-postas', 'MED008', '2026-11-30', 150, 120, 60),
  ('h2-pasco', 'MED009', '2026-11-30', 9200, 10000, 5000),
  ('h1-oxapampa', 'MED009', '2026-11-30', 4000, 3600, 1800),
  ('cap-postas', 'MED009', '2026-11-30', 1000, 800, 400),
  ('h2-pasco', 'MED010', '2026-11-30', 700, 600, 300),
  ('h1-oxapampa', 'MED010', '2026-11-30', 260, 240, 120),
  ('cap-postas', 'MED010', '2026-11-30', 310, 400, 200)
) as v (e, codigo, f, st, mi, co)
join public.medicamentos m on m.codigo = v.codigo
on conflict on constraint stock_clave do nothing;

-- 12 registros de dotación de personal (2026-11-01).
insert into public.personal_dotacion (establecimiento_id, servicio, periodo, requerido, actual, origen)
select v.e, v.s, v.p::date, v.r, v.a, 'simulado'
from (values
  ('h2-pasco', 'Medicina', '2026-11-01', 60, 54),
  ('h2-pasco', 'Cirugía', '2026-11-01', 50, 45),
  ('h2-pasco', 'Pediatría', '2026-11-01', 30, 27),
  ('h2-pasco', 'Gineco-obstetricia', '2026-11-01', 36, 33),
  ('h2-pasco', 'UCI', '2026-11-01', 24, 21),
  ('h1-oxapampa', 'Medicina', '2026-11-01', 34, 29),
  ('h1-oxapampa', 'Cirugía', '2026-11-01', 26, 22),
  ('h1-oxapampa', 'Pediatría', '2026-11-01', 18, 16),
  ('h1-oxapampa', 'Gineco-obstetricia', '2026-11-01', 22, 19),
  ('cap-postas', 'Medicina general', '2026-11-01', 24, 20),
  ('cap-postas', 'Obstetricia', '2026-11-01', 10, 8),
  ('cap-postas', 'Enfermería', '2026-11-01', 16, 13)
) as v (e, s, p, r, a)
on conflict on constraint personal_clave do nothing;
-- </semilla>


-- ---------------------------------------------------------------------
-- 7. FICHA: CÓMO CALCULA EL SISTEMA CADA INDICADOR
-- ---------------------------------------------------------------------
-- (Se actualiza en cada ejecución: estas columnas no se editan desde la app.)
update public.indicadores i
set formula = v.formula, calculo = v.calculo
from (values
  ('dif-consulta', 'Σ días de espera (de la solicitud a la cita) / N.º de citas otorgadas',
   'Calculado de citas_agregadas (ESSI/SES): Σ suma_dias_espera / Σ citas_otorgadas del mes.'),
  ('inasistencia', '(Citas no atendidas por inasistencia / Citas programadas) × 100',
   'Calculado de citas_agregadas (ESSI/SES): Σ inasistencias / Σ citas_programadas × 100 del mes.'),
  ('ocupacion', '(Pacientes-día / Camas-día disponibles) × 100',
   'Calculado de camas_registro (Gestor de Camas): Σ camas_ocupadas / Σ camas_totales × 100 de los registros del mes.'),
  ('estancia', 'Total de días de estancia de egresos / N.º de egresos hospitalarios',
   'Calculado de camas_registro (Gestor de Camas): Σ dias_estancia / Σ egresos del mes.'),
  ('medicamentos', '(N.º de medicamentos vitales con stock disponible / N.º de medicamentos vitales del petitorio) × 100',
   'Calculado de stock_medicamentos (SAP): % de ítems esenciales con stock_actual > 0, con el último registro del mes de cada ítem.'),
  ('brecha-personal', '((Personal asistencial requerido − Personal disponible) / Personal requerido) × 100',
   'Calculado de personal_dotacion: (Σ requerido − Σ actual) / Σ requerido × 100 del mes.'),
  ('dif-procedimientos', 'Σ (fecha de programación − fecha de solicitud del procedimiento) / N.º de procedimientos',
   'Sin fuente de datos en el sistema: el valor se registra directamente en mediciones.'),
  ('desembalse', '(Cirugías embalsadas resueltas / Total de cirugías embalsadas) × 100',
   'Sin fuente de datos en el sistema: el valor se registra directamente en mediciones.')
) as v (codigo, formula, calculo)
where i.codigo = v.codigo;
