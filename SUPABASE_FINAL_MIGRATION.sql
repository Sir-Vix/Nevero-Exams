-- NEVERO EXAMS | Final account-security migration
-- Run in Supabase SQL Editor as project owner. Non-destructive and idempotent.
begin;

-- Current deployed profile schema uses user_id (not id).
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  );
$$;

-- A signed-in user can never promote themselves by changing a profile row.
create or replace function public.prevent_client_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' and coalesce(new.role, 'student') <> 'student' then
      raise exception 'New profiles must start as student';
    end if;
    if tg_op = 'UPDATE' then
      if new.role is distinct from old.role then
        raise exception 'Profile role can only be changed by the database owner';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Keep profile creation aligned with the deployed profiles.user_id schema.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name, specialty, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'طالب'),
    case when new.raw_user_meta_data ->> 'specialty' in ('programming','psychology')
      then new.raw_user_meta_data ->> 'specialty' else 'programming' end,
    'student'
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Replace legacy policies that referenced profiles.id with policies for profiles.user_id.
alter table public.profiles enable row level security;
drop policy if exists profiles_select_self_or_admin on public.profiles;
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_select_self_or_admin on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_self on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, specialty, updated_at) on public.profiles to authenticated;

drop trigger if exists profiles_prevent_client_role_change on public.profiles;
create trigger profiles_prevent_client_role_change
before insert or update of role on public.profiles
for each row execute function public.prevent_client_role_change();

-- Ensure new profiles default to student; do not change existing admin assignments.
alter table public.profiles alter column role set default 'student';

-- Ensure deleting an Auth user also removes the matching profile row.
do $$
declare
  v_user_id_attnum smallint;
  v_constraint record;
begin
  select attnum into v_user_id_attnum
  from pg_attribute
  where attrelid = 'public.profiles'::regclass and attname = 'user_id' and not attisdropped;
  if v_user_id_attnum is null then raise exception 'profiles.user_id column was not found'; end if;
  for v_constraint in
    select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and confrelid = 'auth.users'::regclass
      and contype = 'f'
      and conkey @> array[v_user_id_attnum]::smallint[]
  loop
    execute format('alter table public.profiles drop constraint %I', v_constraint.conname);
  end loop;
  alter table public.profiles
    add constraint profiles_user_id_auth_users_fkey
    foreign key (user_id) references auth.users(id) on delete cascade;
end;
$$;

-- Enforce at most one administrator account. If this fails, inspect existing admin rows
-- in profiles first; do not arbitrarily remove the intended owner.
create unique index if not exists profiles_single_admin_only
  on public.profiles ((role)) where role = 'admin';

-- Make account deletion cascade through exam-owned attempts and manual grades.
-- This prevents a foreign-key RESTRICT from leaving an account undeletable.
alter table public.exam_attempts drop constraint if exists exam_attempts_exam_id_fkey;
alter table public.exam_attempts add constraint exam_attempts_exam_id_fkey
  foreign key (exam_id) references public.exams(id) on delete cascade;
alter table public.attempt_answers drop constraint if exists attempt_answers_exam_question_id_fkey;
alter table public.attempt_answers add constraint attempt_answers_exam_question_id_fkey
  foreign key (exam_question_id) references public.exam_questions(id) on delete cascade;
alter table public.manual_grades drop constraint if exists manual_grades_grader_id_fkey;
alter table public.manual_grades add constraint manual_grades_grader_id_fkey
  foreign key (grader_id) references auth.users(id) on delete cascade;

-- Account deletion is performed inside the database so auth.users and all
-- rows referencing it are removed together through ON DELETE CASCADE.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  delete from auth.users where id = current_user_id;
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.is_admin() to authenticated;

commit;
