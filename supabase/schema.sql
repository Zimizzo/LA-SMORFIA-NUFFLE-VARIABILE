-- Schema per la nuova Smorfia di Nuffle con 6-12 eventi per cartella.
create extension if not exists pgcrypto;

create or replace function public.nuffle_valid_events(p_events integer[])
returns boolean language sql immutable set search_path = public as $$
  select coalesce(
    cardinality(p_events) between 6 and 12
    and count(distinct x) = cardinality(p_events)
    and bool_and(x between 1 and 30), false
  )
  from unnest(p_events) as t(x);
$$;

create table if not exists public.nuffle_cards (
  id uuid primary key default gen_random_uuid(),
  card_number integer not null unique check (card_number between 1 and 100),
  events integer[] not null check (public.nuffle_valid_events(events)),
  created_at timestamptz not null default now()
);
create table if not exists public.nuffle_event_marks (
  event_id integer primary key check (event_id between 1 and 30),
  marked boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.nuffle_reservations (
  card_id uuid primary key references public.nuffle_cards(id) on delete cascade,
  player_name text not null,
  created_at timestamptz not null default now(),
  constraint player_name_length check (char_length(trim(player_name)) between 2 and 30)
);
create unique index if not exists nuffle_reservations_player_name_unique
  on public.nuffle_reservations (lower(trim(player_name)));

alter table public.nuffle_cards enable row level security;
alter table public.nuffle_event_marks enable row level security;
alter table public.nuffle_reservations enable row level security;
drop policy if exists "Public can read nuffle cards" on public.nuffle_cards;
create policy "Public can read nuffle cards" on public.nuffle_cards for select to anon, authenticated using (true);
drop policy if exists "Public can read nuffle marks" on public.nuffle_event_marks;
create policy "Public can read nuffle marks" on public.nuffle_event_marks for select to anon, authenticated using (true);
drop policy if exists "Reservations visible to everyone" on public.nuffle_reservations;
create policy "Reservations visible to everyone" on public.nuffle_reservations for select to anon, authenticated using (true);
revoke insert, update, delete on public.nuffle_cards from anon, authenticated;
revoke insert, update, delete on public.nuffle_event_marks from anon, authenticated;
revoke insert, update, delete on public.nuffle_reservations from anon, authenticated;
grant select on public.nuffle_cards, public.nuffle_event_marks, public.nuffle_reservations to anon, authenticated;
grant all privileges on public.nuffle_cards, public.nuffle_event_marks, public.nuffle_reservations to service_role;

create or replace function public.toggle_nuffle_event(p_event_id integer)
returns table(event_id integer, marked boolean, updated_at timestamptz)
language plpgsql security definer set search_path = public as $function$
#variable_conflict use_column
begin
  if p_event_id < 1 or p_event_id > 30 then raise exception 'Evento non valido'; end if;
  return query
  insert into public.nuffle_event_marks as m (event_id, marked, updated_at)
  values (p_event_id, true, now())
  on conflict (event_id) do update set marked = not m.marked, updated_at = now()
  returning m.event_id, m.marked, m.updated_at;
end;
$function$;
revoke all on function public.toggle_nuffle_event(integer) from public;
grant execute on function public.toggle_nuffle_event(integer) to anon, authenticated;

create or replace function public.reserve_nuffle_card(p_card_id uuid, p_player_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare reserved_id uuid;
begin
  if p_player_name is null or char_length(trim(p_player_name)) not between 2 and 30 then
    raise exception 'Inserisci un nome da 2 a 30 caratteri.';
  end if;
  insert into public.nuffle_reservations(card_id, player_name)
  values (p_card_id, trim(p_player_name)) returning card_id into reserved_id;
  return reserved_id;
exception when unique_violation then
  raise exception 'Cartella già prenotata oppure nome già utilizzato.';
end;
$$;
revoke all on function public.reserve_nuffle_card(uuid,text) from public;
grant execute on function public.reserve_nuffle_card(uuid,text) to anon, authenticated;

-- Abilita Realtime per cartelle, eventi e prenotazioni.
do $$ begin alter publication supabase_realtime add table public.nuffle_event_marks; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nuffle_cards; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nuffle_reservations; exception when duplicate_object then null; when undefined_object then null; end $$;
