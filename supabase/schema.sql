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
--   5. Datos semilla (generados desde data/kpis.ts)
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
-- 5. DATOS SEMILLA (demostrativos)
-- ---------------------------------------------------------------------

-- <semilla>
-- Bloque generado por scripts/generar-semilla.mjs a partir de data/kpis.ts.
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
-- </semilla>
