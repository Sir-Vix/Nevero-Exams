-- Nevero Exams: per-account cloud snapshot sync
-- Run this once in Supabase SQL Editor. It does not alter profiles or existing tables.
begin;

create table if not exists public.user_app_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_app_state enable row level security;

drop policy if exists user_app_state_select_own on public.user_app_state;
create policy user_app_state_select_own
  on public.user_app_state for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_app_state_insert_own on public.user_app_state;
create policy user_app_state_insert_own
  on public.user_app_state for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists user_app_state_update_own on public.user_app_state;
create policy user_app_state_update_own
  on public.user_app_state for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.user_app_state from public, anon, authenticated;
grant select on public.user_app_state to authenticated;

-- Version-aware save: prevents one device from silently overwriting a newer snapshot.
create or replace function public.save_user_app_state(p_data jsonb, p_expected_updated_at timestamptz default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_updated_at timestamptz;
  v_saved_updated_at timestamptz;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Snapshot must be a JSON object'; end if;

  select updated_at into v_current_updated_at
  from public.user_app_state where user_id = v_user_id for update;

  if not found then
    if p_expected_updated_at is not null then raise exception 'SYNC_CONFLICT: snapshot was removed'; end if;
    insert into public.user_app_state(user_id, data, updated_at)
    values(v_user_id, p_data, clock_timestamp())
    returning updated_at into v_saved_updated_at;
  else
    if p_expected_updated_at is null or v_current_updated_at is distinct from p_expected_updated_at then
      raise exception 'SYNC_CONFLICT: a newer snapshot exists';
    end if;
    update public.user_app_state set data = p_data, updated_at = greatest(clock_timestamp(), v_current_updated_at + interval '1 microsecond')
    where user_id = v_user_id
    returning updated_at into v_saved_updated_at;
  end if;

  return v_saved_updated_at;
end;
$$;

revoke all on function public.save_user_app_state(jsonb, timestamptz) from public;
grant execute on function public.save_user_app_state(jsonb, timestamptz) to authenticated;

commit;
