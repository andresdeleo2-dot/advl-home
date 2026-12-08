-- Conexión de advl-home con tu Google Calendar (Mi día › Semana: ver, crear, mover y borrar eventos).
-- Una sola fila (id = 'advl-home'). La app guarda el refresh token y el secreto del cliente CIFRADOS
-- (AES-256-GCM, src/lib/gcal.ts): quien lea esta tabla por SQL no obtiene acceso a tu calendario.
create table if not exists google_conexion (
  id               text primary key,
  email            text,            -- cuenta de Google conectada
  refresh_token    text,            -- cifrado; null = sin conectar
  scope            text,            -- permisos que diste
  client_id        text,            -- cliente OAuth de Google Cloud (si no está en Vercel)
  client_secret    text,            -- cifrado
  calendarios      text[],          -- los que se ven en Mi día (null = los de siempre)
  calendario_nuevo text,            -- dónde se guardan los eventos nuevos
  actualizado      timestamptz not null default now()
);

-- RLS activado y SIN políticas: solo el servidor (service key) la lee o escribe; la anon key del navegador no.
alter table google_conexion enable row level security;
