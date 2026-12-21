-- Stack accounts: optional email sign-in that backs up and syncs one study state per learner.
-- Run once in the Supabase SQL editor (after or without squad.sql), then follow "Accounts and sync" in README.md.
-- Safe to re-run.

create table if not exists public.user_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and pg_column_size(state) < 10000000),
  updated_at timestamptz not null default now(),
  version int not null default 1
);

-- The server owns updated_at and version, so a client cannot fake a newer copy.
-- version is what clients compare to detect another device's write.
create or replace function public.user_state_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'user_id cannot change';
    end if;
    new.version := old.version + 1;
  else
    new.version := 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_state_stamp on public.user_state;
create trigger user_state_stamp before insert or update on public.user_state
  for each row execute function public.user_state_stamp();

alter table public.user_state enable row level security;

-- Only signed-in email accounts (not anonymous Squad sessions) and only their own row.
drop policy if exists "own state: read" on public.user_state;
drop policy if exists "own state: insert" on public.user_state;
drop policy if exists "own state: update" on public.user_state;
drop policy if exists "own state: delete" on public.user_state;
create policy "own state: read" on public.user_state for select to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "own state: insert" on public.user_state for insert to authenticated
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "own state: update" on public.user_state for update to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false)
  with check (user_id = (select auth.uid()));
create policy "own state: delete" on public.user_state for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.user_state from anon, public;
grant select, insert, update, delete on public.user_state to authenticated;

-- "Delete my account and cloud data". The browser only holds the anon key, which cannot delete users, so this
-- runs as owner and deletes exactly the caller. user_state, squad memberships and push subscriptions cascade.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from public.user_state where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
