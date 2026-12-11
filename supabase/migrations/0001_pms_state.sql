-- pms_state: single source of truth for the room-board / PMS state.
-- One row (id = 1) holds the entire validated PmsState document as JSONB.
-- Optimistic concurrency: every write is a PATCH filtered on the expected
-- `version`; conflicting writers get 0 rows back and retry with fresh state.
-- RLS enabled with ZERO policies → anonymous/authenticated roles have no
-- access; only the service-role secret key (server-side) can read/write.

create table if not exists public.pms_state (
  id smallint primary key check (id = 1),
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.pms_state enable row level security;

-- No public policies on purpose: all access goes through the portal's
-- server-side routes using the secret key, which bypasses RLS.

-- Keep updated_at honest on every write.
create or replace function public.pms_state_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists pms_state_touch on public.pms_state;
create trigger pms_state_touch
  before update on public.pms_state
  for each row execute function public.pms_state_touch();
