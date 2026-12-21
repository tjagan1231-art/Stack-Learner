-- Stack squads: friends see each other's progress live.
-- Run once in the Supabase SQL editor, then enable
-- Authentication > Sign In / Providers > "Allow anonymous sign-ins".
-- Safe to re-run.

create table if not exists public.squads (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table if not exists public.squad_members (
  squad_id uuid not null references public.squads (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  sharing boolean not null default true,
  stats jsonb not null default '{}'::jsonb check (pg_column_size(stats) < 4000),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (squad_id, user_id)
);

create table if not exists public.squad_events (
  id bigint generated always as identity primary key,
  squad_id uuid not null,
  user_id uuid not null default auth.uid(),
  ref text not null check (char_length(ref) <= 120),
  kind text not null check (kind in ('unit', 'problem', 'task', 'plan', 'streak')),
  title text not null check (char_length(title) between 1 and 160),
  created_at timestamptz not null default now(),
  unique (squad_id, user_id, ref),
  foreign key (squad_id, user_id) references public.squad_members (squad_id, user_id) on delete cascade
);
create index if not exists squad_events_feed on public.squad_events (squad_id, created_at desc);

-- Helpers run as owner so policies on squad_members do not recurse.
create or replace function public.is_squad_member(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.squad_members where squad_id = sid and user_id = auth.uid());
$$;

create or replace function public.is_sharing(sid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select m.sharing from public.squad_members m
    where m.squad_id = sid and m.user_id = uid
      and exists (select 1 from public.squad_members c where c.squad_id = sid and c.user_id = auth.uid())), false);
$$;

revoke all on function public.is_squad_member(uuid) from public, anon;
revoke all on function public.is_sharing(uuid, uuid) from public, anon;
grant execute on function public.is_squad_member(uuid) to authenticated;
grant execute on function public.is_sharing(uuid, uuid) to authenticated;

-- Watch-only members never store stats, whatever the client sends.
create or replace function public.squad_member_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.squad_id <> old.squad_id or new.user_id <> old.user_id or new.joined_at <> old.joined_at) then
    raise exception 'Membership keys cannot change';
  end if;
  if not new.sharing then
    new.stats := '{}'::jsonb;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists squad_member_guard on public.squad_members;
create trigger squad_member_guard before insert or update on public.squad_members
  for each row execute function public.squad_member_guard();

-- Server sets the time, and a member cannot flood friends' phones (an offline backlog is at most 100).
create or replace function public.squad_event_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.squad_events
      where user_id = new.user_id and created_at > now() - interval '1 hour') >= 150 then
    raise exception 'Too many squad updates in the last hour. Try again later.';
  end if;
  new.created_at := now();
  return new;
end $$;

drop trigger if exists squad_event_guard on public.squad_events;
create trigger squad_event_guard before insert on public.squad_events
  for each row execute function public.squad_event_guard();

alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.squad_events enable row level security;

drop policy if exists "members read squad" on public.squads;
create policy "members read squad" on public.squads
  for select to authenticated using (public.is_squad_member(id));

drop policy if exists "members read members" on public.squad_members;
create policy "members read members" on public.squad_members
  for select to authenticated using (public.is_squad_member(squad_id));

drop policy if exists "update own membership" on public.squad_members;
create policy "update own membership" on public.squad_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "leave squad" on public.squad_members;
create policy "leave squad" on public.squad_members
  for delete to authenticated using (user_id = auth.uid());

-- A watch-only member's updates (including older ones) are hidden from everyone else.
drop policy if exists "read shared events" on public.squad_events;
create policy "read shared events" on public.squad_events
  for select to authenticated
  using (public.is_squad_member(squad_id) and (user_id = auth.uid() or public.is_sharing(squad_id, user_id)));

drop policy if exists "post own events while sharing" on public.squad_events;
create policy "post own events while sharing" on public.squad_events
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_sharing(squad_id, auth.uid()));

drop policy if exists "delete own events" on public.squad_events;
create policy "delete own events" on public.squad_events
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.create_squad(squad_name text, member_name text, share boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  new_code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.squads (code, name) values (new_code, trim(squad_name)) returning id into new_id;
  insert into public.squad_members (squad_id, user_id, display_name, sharing)
    values (new_id, auth.uid(), trim(member_name), share);
  return json_build_object('id', new_id, 'code', new_code, 'name', trim(squad_name));
end $$;

create or replace function public.join_squad(invite text, member_name text, share boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare
  target public.squads;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into target from public.squads
    where code = upper(regexp_replace(invite, '[^A-Za-z0-9]', '', 'g'));
  if not found then
    raise exception 'Invite code not found';
  end if;
  if (select count(*) from public.squad_members where squad_id = target.id and user_id <> auth.uid()) >= 10 then
    raise exception 'This squad is full (10 members)';
  end if;
  insert into public.squad_members (squad_id, user_id, display_name, sharing)
    values (target.id, auth.uid(), trim(member_name), share)
    on conflict (squad_id, user_id) do update set display_name = excluded.display_name, sharing = excluded.sharing;
  return json_build_object('id', target.id, 'code', target.code, 'name', target.name);
end $$;

revoke all on function public.create_squad(text, text, boolean) from public, anon;
revoke all on function public.join_squad(text, text, boolean) from public, anon;
grant execute on function public.create_squad(text, text, boolean) to authenticated;
grant execute on function public.join_squad(text, text, boolean) to authenticated;

-- Closed-app alerts: one Web Push subscription per device. Only the save_push function
-- and the squad-push Edge Function (service role) touch this table; nobody can read it.
create table if not exists public.squad_push (
  endpoint text primary key check (
    char_length(endpoint) <= 1000 and
    endpoint ~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth_key text not null check (char_length(auth_key) between 16 and 30),
  updated_at timestamptz not null default now()
);
alter table public.squad_push enable row level security;

create or replace function public.save_push(push_endpoint text, push_p256dh text, push_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.squad_push (endpoint, user_id, p256dh, auth_key)
    values (push_endpoint, auth.uid(), push_p256dh, push_auth)
    on conflict (endpoint) do update
      set user_id = excluded.user_id, p256dh = excluded.p256dh, auth_key = excluded.auth_key, updated_at = now();
end $$;

revoke all on function public.save_push(text, text, text) from public, anon;
grant execute on function public.save_push(text, text, text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'squad_events') then
    alter publication supabase_realtime add table public.squad_events;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'squad_members') then
    alter publication supabase_realtime add table public.squad_members;
  end if;
end $$;
