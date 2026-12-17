-- NEVERO EXAMS | Admin read-only account viewing + notifications
-- Run once in Supabase SQL Editor as project owner.
-- Safe for existing accounts and existing user_app_state snapshots.
begin;

drop function if exists public.admin_list_accounts();
create function public.admin_list_accounts()
returns table (
  user_id uuid,
  email text,
  display_name text,
  specialty text,
  role text,
  created_at timestamptz,
  question_count integer,
  exam_count integer,
  attempt_count integer,
  completed_attempt_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;
  return query
  select u.id, u.email::text, p.display_name, p.specialty, p.role, u.created_at,
         case when jsonb_typeof(s.data->'questions')='array' then jsonb_array_length(s.data->'questions') else 0 end,
         case when jsonb_typeof(s.data->'exams')='array' then jsonb_array_length(s.data->'exams') else 0 end,
         case when jsonb_typeof(s.data->'attempts')='array' then jsonb_array_length(s.data->'attempts') else 0 end,
         case when jsonb_typeof(s.data->'attempts')='array' then (select count(*)::integer from jsonb_array_elements(s.data->'attempts') as attempt(value) where coalesce((attempt.value->>'pending')::boolean,false)=false) else 0 end
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  left join public.user_app_state s on s.user_id = u.id
  where coalesce(p.role, 'student') <> 'admin'
  order by u.created_at desc;
end;
$$;

create or replace function public.admin_get_account_snapshot(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_data jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;
  if not exists (select 1 from auth.users u left join public.profiles p on p.user_id=u.id where u.id=p_user_id and coalesce(p.role,'student')='student') then
    raise exception 'Student account not found';
  end if;
  select coalesce(s.data, '{}'::jsonb) into v_data
  from public.user_app_state s where s.user_id=p_user_id;
  return coalesce(v_data, '{}'::jsonb);
end;
$$;

revoke all on function public.admin_list_accounts() from public;
revoke all on function public.admin_get_account_snapshot(uuid) from public;
grant execute on function public.admin_list_accounts() to authenticated;
grant execute on function public.admin_get_account_snapshot(uuid) to authenticated;

create table if not exists public.app_curriculum (
  id integer primary key check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.app_curriculum(id,data) values(1,'{}'::jsonb) on conflict (id) do nothing;
alter table public.app_curriculum enable row level security;
drop policy if exists app_curriculum_read_authenticated on public.app_curriculum;
create policy app_curriculum_read_authenticated on public.app_curriculum
  for select to authenticated using (true);
revoke all on public.app_curriculum from public, anon, authenticated;
grant select on public.app_curriculum to authenticated;

create or replace function public.admin_save_curriculum(p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admin permission required'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Curriculum must be a JSON object'; end if;
  insert into public.app_curriculum(id,data,updated_at,updated_by)
  values(1,p_data,now(),auth.uid())
  on conflict (id) do update set data=excluded.data,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
end;
$$;
revoke all on function public.admin_save_curriculum(jsonb) from public;
grant execute on function public.admin_save_curriculum(jsonb) to authenticated;

create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists app_notifications_recipient_created_idx
  on public.app_notifications(recipient_user_id, created_at desc);

alter table public.app_notifications enable row level security;
drop policy if exists app_notifications_read_own on public.app_notifications;
create policy app_notifications_read_own on public.app_notifications
  for select to authenticated using (recipient_user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists app_notifications_update_own on public.app_notifications;
create policy app_notifications_update_own on public.app_notifications
  for update to authenticated using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));
revoke all on public.app_notifications from public, anon, authenticated;
grant select on public.app_notifications to authenticated;
grant update (read_at) on public.app_notifications to authenticated;

create or replace function public.get_my_notifications()
returns setof public.app_notifications
language sql
stable
security invoker
set search_path = ''
as $$
  select n.* from public.app_notifications n
  where n.recipient_user_id = (select auth.uid())
  order by n.created_at desc
  limit 100;
$$;

create or replace function public.admin_send_notification(
  p_title text,
  p_body text,
  p_user_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer := 0;
begin
  if not public.is_admin() then raise exception 'Admin permission required'; end if;
  if nullif(btrim(p_title), '') is null or nullif(btrim(p_body), '') is null then
    raise exception 'Title and message are required';
  end if;
  if p_user_id is not null then
    if not exists (select 1 from public.profiles p where p.user_id=p_user_id and p.role='student') then
      raise exception 'Student account not found';
    end if;
    insert into public.app_notifications(recipient_user_id,title,body,created_by)
    values(p_user_id,btrim(p_title),btrim(p_body),auth.uid());
    v_count := 1;
  else
    insert into public.app_notifications(recipient_user_id,title,body,created_by)
    select p.user_id,btrim(p_title),btrim(p_body),auth.uid()
    from public.profiles p where p.role='student';
    get diagnostics v_count = row_count;
  end if;
  return v_count;
end;
$$;

revoke all on function public.get_my_notifications() from public;
revoke all on function public.admin_send_notification(text,text,uuid) from public;
grant execute on function public.get_my_notifications() to authenticated;
grant execute on function public.admin_send_notification(text,text,uuid) to authenticated;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated using (user_id=(select auth.uid()));
grant select,insert,update,delete on public.push_subscriptions to authenticated;

-- Notify all admins when a new student profile is created.
create or replace function public.notify_admin_new_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'student' then
    insert into public.app_notifications(recipient_user_id,title,body,created_by)
    select p.user_id, 'حساب طالب جديد',
           'تم إنشاء حساب طالب جديد: ' || coalesce(new.display_name, 'بدون اسم'),
           new.user_id
    from public.profiles p where p.role = 'admin';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_notify_admin_new_student on public.profiles;
create trigger profiles_notify_admin_new_student
  after insert on public.profiles
  for each row execute function public.notify_admin_new_student();

-- Admin alerts when a student publishes an exam or submits a shared attempt.
create or replace function public.notify_admin_shared_exam()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_name text;
begin
  select display_name into v_name from public.profiles where user_id=new.owner_id;
  insert into public.app_notifications(recipient_user_id,title,body,created_by)
  select p.user_id, 'امتحان جديد من طالب',
         coalesce(v_name,'طالب') || ' نشر امتحانًا: ' || coalesce(new.title,'بدون عنوان'),
         new.owner_id
  from public.profiles p where p.role='admin';
  return new;
end;
$$;

create or replace function public.notify_admin_shared_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_title text; v_name text;
begin
  select e.title into v_title from public.shared_exam_catalog e where e.id=new.shared_exam_id;
  select display_name into v_name from public.profiles where user_id=new.student_id;
  insert into public.app_notifications(recipient_user_id,title,body,created_by)
  select p.user_id, 'محاولة امتحان جديدة',
         coalesce(v_name,'طالب') || ' أرسل محاولة في: ' || coalesce(v_title,'امتحان'),
         new.student_id
  from public.profiles p where p.role='admin';
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.shared_exam_catalog') is not null then
    execute 'drop trigger if exists shared_exam_catalog_notify_admin on public.shared_exam_catalog';
    execute 'create trigger shared_exam_catalog_notify_admin after insert on public.shared_exam_catalog for each row execute function public.notify_admin_shared_exam()';
  end if;
  if to_regclass('public.shared_exam_attempts') is not null then
    execute 'drop trigger if exists shared_exam_attempts_notify_admin on public.shared_exam_attempts';
    execute 'create trigger shared_exam_attempts_notify_admin after insert on public.shared_exam_attempts for each row execute function public.notify_admin_shared_attempt()';
  end if;
end $$;

-- Enable realtime inserts for foreground device notifications when the publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='app_notifications') then
      alter publication supabase_realtime add table public.app_notifications;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='app_curriculum') then
      alter publication supabase_realtime add table public.app_curriculum;
    end if;
  end if;
end $$;

commit;
