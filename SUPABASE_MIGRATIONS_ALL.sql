-- NEVERO EXAMS | Combined database migrations
-- Run this file in Supabase SQL Editor as project owner.
-- It combines the personal cloud snapshot, account security, and secure shared-exam migrations.
-- Do NOT include CLEAN_TEST_DATA.sql here: cleanup is irreversible and must be reviewed/run separately.

-- 1/3: personal cloud snapshot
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

-- 2/3: account security and deletion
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

-- 3/3: secure shared exams and server-side grading
-- NEVERO EXAMS: secure cross-account exam sharing and server-side grading
-- Run after SUPABASE_FINAL_MIGRATION.sql in Supabase SQL Editor.
begin;

create table if not exists public.shared_exam_catalog (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_exam_id text,
  title text not null,
  subject text not null,
  lesson text not null default '',
  duration integer not null check (duration between 1 and 600),
  questions_public jsonb not null,
  answer_key jsonb not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shared_exam_catalog add column if not exists source_exam_id text;
drop index if exists public.shared_exam_catalog_owner_source_unique;
create unique index shared_exam_catalog_owner_source_unique
  on public.shared_exam_catalog (owner_id, source_exam_id)
  where source_exam_id is not null and is_published = true;

create table if not exists public.shared_exam_attempts (
  id uuid primary key default gen_random_uuid(),
  shared_exam_id uuid not null references public.shared_exam_catalog(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  details jsonb not null default '[]'::jsonb,
  score numeric not null default 0,
  total numeric not null default 0,
  pending boolean not null default false,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  unique(shared_exam_id, student_id, submitted_at)
);

create index if not exists shared_exam_catalog_published_created_idx
  on public.shared_exam_catalog (created_at desc) where is_published = true;
create index if not exists shared_exam_catalog_owner_idx
  on public.shared_exam_catalog (owner_id);
create index if not exists shared_exam_attempts_pending_idx
  on public.shared_exam_attempts (submitted_at) where pending = true;
create index if not exists shared_exam_attempts_student_idx
  on public.shared_exam_attempts (student_id, submitted_at desc);

alter table public.shared_exam_catalog enable row level security;
alter table public.shared_exam_attempts enable row level security;
-- No direct table access: all access goes through SECURITY DEFINER RPCs.
revoke all on public.shared_exam_catalog from public, anon, authenticated;
revoke all on public.shared_exam_attempts from public, anon, authenticated;

create or replace function public.publish_shared_exam(p_exam jsonb, p_questions jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_source_id text;
  v_q jsonb;
  v_public jsonb;
  v_list jsonb := '[]'::jsonb;
  v_options jsonb;
  v_pairs jsonb;
  v_match_options jsonb;
  v_items jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then raise exception 'Questions must be a JSON array'; end if;
  if jsonb_array_length(p_questions) = 0 then raise exception 'Exam must contain questions'; end if;
  if jsonb_array_length(p_questions) > 200 then raise exception 'An exam cannot contain more than 200 questions'; end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q where jsonb_typeof(q.value) <> 'object' or coalesce(q.value->>'id','') = '' or coalesce(q.value->>'type','') not in ('multiple-choice','multiple-select','true-false','short-answer','essay','numeric','matching','ordering','drawing')) then
    raise exception 'Exam contains an invalid question';
  end if;
  if exists (select value->>'id' from jsonb_array_elements(p_questions) group by value->>'id' having count(*) > 1) then
    raise exception 'Question IDs must be unique within an exam';
  end if;
  if length(trim(coalesce(p_exam->>'title',''))) = 0 then raise exception 'Exam title is required'; end if;
  if coalesce((p_exam->>'duration')::integer,0) not between 1 and 600 then raise exception 'Invalid exam duration'; end if;
  v_source_id := nullif(trim(coalesce(p_exam->>'sourceExamId','')), '');

  for v_q in select value from jsonb_array_elements(p_questions)
  loop
    if coalesce((v_q->>'marks')::numeric,0) <= 0 then raise exception 'Every question must have a positive mark value'; end if;
    v_public := v_q - 'answer' - 'tolerance' - 'grading' - 'correctAnswer' - 'correct' - 'expectedAnswer' - 'modelAnswer' - 'answerKey' - 'solution' - 'explanation' - 'rubric';
    if jsonb_typeof(v_q->'options') = 'array' then
      select coalesce(jsonb_agg(value - 'correct'), '[]'::jsonb) into v_options from jsonb_array_elements(v_q->'options');
      v_public := jsonb_set(v_public, '{options}', v_options, true);
    end if;
    if jsonb_typeof(v_q->'pairs') = 'array' then
      select coalesce(jsonb_agg(jsonb_build_object('left', value->'left')), '[]'::jsonb) into v_pairs from jsonb_array_elements(v_q->'pairs');
      select coalesce(jsonb_agg(value->'right' order by random()), '[]'::jsonb) into v_match_options from jsonb_array_elements(v_q->'pairs');
      v_public := jsonb_set(v_public, '{pairs}', v_pairs, true);
      v_public := jsonb_set(v_public, '{matchOptions}', v_match_options, true);
    end if;
    if jsonb_typeof(v_q->'items') = 'array' then
      select coalesce(jsonb_agg(value order by random()), '[]'::jsonb) into v_items from jsonb_array_elements(v_q->'items');
      v_public := jsonb_set(v_public, '{items}', v_items, true);
    end if;
    v_list := v_list || jsonb_build_array(v_public);
  end loop;

  if v_source_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || ':' || v_source_id, 0));
    select id into v_id from public.shared_exam_catalog
    where owner_id=auth.uid() and source_exam_id=v_source_id and is_published=true
    for update;
    if found then
      -- Published versions are immutable so previous attempts keep their original answer key.
      update public.shared_exam_catalog set is_published=false, updated_at=now() where id=v_id;
      v_id := null;
    end if;
  end if;

  insert into public.shared_exam_catalog(owner_id,source_exam_id,title,subject,lesson,duration,questions_public,answer_key)
  values(auth.uid(),v_source_id,trim(p_exam->>'title'),coalesce(p_exam->>'subject','arabic'),coalesce(p_exam->>'lesson',''),(p_exam->>'duration')::integer,v_list,p_questions)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.list_shared_exams()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'subject', c.subject, 'lesson', c.lesson,
    'duration', c.duration, 'questions', c.questions_public, 'sourceExamId', case when c.owner_id=auth.uid() then c.source_exam_id else null end,
    'ownerName', coalesce(p.display_name,'طالب'), 'isOwner', (c.owner_id=auth.uid()),
    'createdAt', c.created_at
  ) order by c.created_at desc), '[]'::jsonb)
  from public.shared_exam_catalog c
  left join public.profiles p on p.user_id = c.owner_id
  where c.is_published = true;
$$;

create or replace function public.unpublish_shared_exam(p_exam_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.shared_exam_catalog set is_published=false, updated_at=now()
  where id=p_exam_id and owner_id=auth.uid();
  if not found then raise exception 'Exam not found or not owned by you'; end if;
end;
$$;

create or replace function public.submit_shared_exam(p_exam_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_exam public.shared_exam_catalog%rowtype;
  v_q jsonb;
  v_a jsonb;
  v_opts jsonb;
  v_expected jsonb;
  v_hits integer;
  v_wrong integer;
  v_count integer;
  v_correct boolean;
  v_manual boolean;
  v_earned numeric;
  v_max numeric;
  v_score numeric := 0;
  v_total numeric := 0;
  v_pending boolean := false;
  v_details jsonb := '[]'::jsonb;
  v_attempt uuid;
  v_i integer;
  v_text text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_exam from public.shared_exam_catalog where id=p_exam_id;
  if not found then raise exception 'Shared exam not found'; end if;
  if v_exam.owner_id=auth.uid() then raise exception 'Owners cannot submit their own published exam'; end if;

  for v_q in select value from jsonb_array_elements(v_exam.answer_key)
  loop
    v_a := p_answers -> (v_q->>'id');
    v_max := coalesce((v_q->>'marks')::numeric,0);
    v_total := v_total + v_max;
    v_correct := false; v_manual := false; v_earned := 0;
    if v_q->>'type'='multiple-choice' then
      select value->>'text' into v_text from jsonb_array_elements(v_q->'options') where coalesce((value->>'correct')::boolean,false) limit 1;
      v_correct := coalesce(v_a#>>'{}','')=coalesce(v_text,'');
    elsif v_q->>'type'='multiple-select' then
      select coalesce(jsonb_agg(value->'text'),'[]'::jsonb) into v_expected from jsonb_array_elements(v_q->'options') where coalesce((value->>'correct')::boolean,false);
      v_opts := case when jsonb_typeof(v_a)='array' then v_a else '[]'::jsonb end;
      select count(distinct a.value) into v_hits from jsonb_array_elements(v_opts) a where exists(select 1 from jsonb_array_elements(v_expected) e where e=a.value);
      select count(distinct a.value) into v_wrong from jsonb_array_elements(v_opts) a where not exists(select 1 from jsonb_array_elements(v_expected) e where e=a.value);
      v_count := jsonb_array_length(v_expected);
      v_correct := v_count=jsonb_array_length(v_opts) and v_count=(select count(distinct value) from jsonb_array_elements(v_opts)) and v_hits=v_count and v_wrong=0;
      if coalesce((v_q->>'partial')::boolean,true) and v_count>0 then v_earned := greatest(0,(v_hits-v_wrong)::numeric/v_count*v_max); end if;
    elsif v_q->>'type'='true-false' then
      v_correct := coalesce(v_a#>>'{}','')=coalesce(v_q->>'answer','');
    elsif v_q->>'type'='numeric' then
      if coalesce(v_a#>>'{}','')='' then
        v_correct := false;
      else
        v_correct := abs((v_a#>>'{}')::numeric-(v_q->>'answer')::numeric)<=coalesce((v_q->>'tolerance')::numeric,0);
      end if;
    elsif v_q->>'type'='short-answer' then
      v_correct := lower(trim(coalesce(v_a#>>'{}','')))=lower(trim(coalesce(v_q->>'answer','')));
    elsif v_q->>'type'='matching' then
      select count(*) into v_hits from jsonb_array_elements(v_q->'pairs') with ordinality p(value,ord)
      where (v_a->>(p.ord-1)::text)=p.value->>'right';
      v_count := jsonb_array_length(v_q->'pairs'); v_correct := v_count=v_hits;
      if coalesce((v_q->>'partial')::boolean,true) and v_count>0 then v_earned := v_hits::numeric/v_count*v_max; end if;
    elsif v_q->>'type'='ordering' then
      v_count := jsonb_array_length(v_q->'items'); v_hits := 0;
      for v_i in 0..greatest(v_count-1,0) loop
        if v_a->>v_i = v_q->'items'->>v_i then v_hits:=v_hits+1; end if;
      end loop;
      v_correct := v_count>0 and v_hits=v_count;
      if coalesce((v_q->>'partial')::boolean,true) and v_count>0 then v_earned := v_hits::numeric/v_count*v_max; end if;
    elsif v_q->>'type' in ('essay','drawing') then
      v_manual := true; v_pending := true; v_earned := 0;
    end if;
    if v_correct then v_earned:=v_max; elsif not v_manual and not (v_q->>'type' in ('multiple-select','matching','ordering') and coalesce((v_q->>'partial')::boolean,true)) then v_earned:=0; end if;
    if not v_manual then v_score:=v_score+v_earned; end if;
    v_details:=v_details||jsonb_build_array(jsonb_build_object('questionId',v_q->>'id','answer',v_a,'correct',v_correct,'earned',case when v_manual then null else round(v_earned,2) end,'manual',v_manual));
  end loop;

  insert into public.shared_exam_attempts(shared_exam_id,student_id,answers,details,score,total,pending)
  values(p_exam_id,auth.uid(),coalesce(p_answers,'{}'::jsonb),v_details,v_score,v_total,v_pending)
  returning id into v_attempt;
  return jsonb_build_object('attemptId',v_attempt,'score',round(v_score,2),'total',round(v_total,2),'pending',v_pending,'details',v_details);
end;
$$;

create or replace function public.list_shared_pending_attempts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admin permission required'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'examId',a.shared_exam_id,'studentId',a.student_id,'studentName',p.display_name,'title',e.title,'subject',e.subject,'questions',e.questions_public,'answerKey',e.answer_key,'answers',a.answers,'details',a.details,'score',a.score,'total',a.total) order by a.submitted_at), '[]'::jsonb)
    from public.shared_exam_attempts a join public.shared_exam_catalog e on e.id=a.shared_exam_id left join public.profiles p on p.user_id=a.student_id where a.pending=true);
end;
$$;

create or replace function public.grade_shared_attempt(p_attempt_id uuid, p_scores jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_attempt public.shared_exam_attempts%rowtype;
  v_exam public.shared_exam_catalog%rowtype;
  v_detail jsonb;
  v_q jsonb;
  v_score numeric;
  v_max numeric;
  v_earned numeric;
  v_details jsonb := '[]'::jsonb;
  v_pending boolean := false;
begin
  if not public.is_admin() then raise exception 'Admin permission required'; end if;
  if p_scores is null or jsonb_typeof(p_scores) <> 'object' then raise exception 'Scores must be a JSON object'; end if;
  select * into v_attempt from public.shared_exam_attempts where id=p_attempt_id;
  if not found then raise exception 'Attempt not found'; end if;
  select * into v_exam from public.shared_exam_catalog where id=v_attempt.shared_exam_id;
  v_score:=v_attempt.score;
  for v_detail in select value from jsonb_array_elements(v_attempt.details) loop
    if coalesce((v_detail->>'manual')::boolean,false) then
      if not (p_scores ? (v_detail->>'questionId')) then raise exception 'A score is required for every manual question'; end if;
      select value into v_q from jsonb_array_elements(v_exam.answer_key) where value->>'id'=v_detail->>'questionId' limit 1;
      v_max:=coalesce((v_q->>'marks')::numeric,0);
      v_earned:=greatest(0,least(coalesce((p_scores->>(v_detail->>'questionId'))::numeric,0),v_max));
      if coalesce((v_q->>'partial')::boolean,true)=false then v_earned:=case when v_earned>=v_max then v_max else 0 end; end if;
      v_score:=v_score+v_earned;
      v_detail:=jsonb_set(jsonb_set(jsonb_set(v_detail,'{manual}','false'::jsonb),'{earned}',to_jsonb(round(v_earned,2))),'{graded}','true'::jsonb);
    end if;
    v_details:=v_details||jsonb_build_array(v_detail);
  end loop;
  update public.shared_exam_attempts set details=v_details,score=v_score,pending=false,graded_at=now() where id=p_attempt_id;
  return jsonb_build_object('attemptId',p_attempt_id,'score',round(v_score,2),'total',v_attempt.total,'pending',false,'details',v_details);
end;
$$;

create or replace function public.get_shared_attempt_result(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_attempt public.shared_exam_attempts%rowtype;
begin
  select * into v_attempt from public.shared_exam_attempts
  where id=p_attempt_id and (student_id=auth.uid() or public.is_admin());
  if not found then raise exception 'Attempt not found or access denied'; end if;
  return jsonb_build_object('attemptId',v_attempt.id,'score',v_attempt.score,'total',v_attempt.total,'pending',v_attempt.pending,'details',v_attempt.details);
end;
$$;

revoke all on function public.publish_shared_exam(jsonb,jsonb) from public;
revoke all on function public.list_shared_exams() from public;
revoke all on function public.unpublish_shared_exam(uuid) from public;
revoke all on function public.submit_shared_exam(uuid,jsonb) from public;
revoke all on function public.list_shared_pending_attempts() from public;
revoke all on function public.grade_shared_attempt(uuid,jsonb) from public;
revoke all on function public.get_shared_attempt_result(uuid) from public;
grant execute on function public.publish_shared_exam(jsonb,jsonb) to authenticated;
grant execute on function public.list_shared_exams() to authenticated;
grant execute on function public.unpublish_shared_exam(uuid) to authenticated;
grant execute on function public.submit_shared_exam(uuid,jsonb) to authenticated;
grant execute on function public.list_shared_pending_attempts() to authenticated;
grant execute on function public.grade_shared_attempt(uuid,jsonb) to authenticated;
grant execute on function public.get_shared_attempt_result(uuid) to authenticated;

commit;
