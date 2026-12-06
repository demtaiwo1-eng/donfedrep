-- DONFEDREP independent Supabase schema. Apply only to its dedicated project.
create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'service_officer' check (role in ('admin','researcher','publisher','service_officer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function private.is_donfedrep_staff(allowed_roles text[] default array['admin','researcher','publisher','service_officer'])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles p
    where p.user_id = (select auth.uid())
      and p.role = any(allowed_roles)
  );
$$;
revoke all on function private.is_donfedrep_staff(text[]) from public, anon;
grant execute on function private.is_donfedrep_staff(text[]) to authenticated;

create or replace function public.touch_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 180),
  description text not null,
  location text not null,
  budget numeric(18,2) check (budget is null or budget >= 0),
  stage text not null default 'planned' check (stage in ('planned','ongoing','completed','suspended')),
  status text not null default 'draft' check (status in ('draft','under_verification','verified','published','rejected')),
  start_date date,
  expected_end_date date,
  responsible_body text,
  created_by uuid references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_evidence (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  source_url text not null,
  source_type text not null default 'official_record' check (source_type in ('official_record','independent_report','community_submission','photo','document','other')),
  notes text,
  verified boolean not null default false,
  is_public boolean not null default false,
  submitted_by uuid references auth.users(id),
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.legislative_activities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  activity_type text not null check (activity_type in ('bill','motion','committee','question','debate','statement','constituency_engagement','other')),
  description text not null,
  activity_date date,
  source_url text,
  status text not null default 'draft' check (status in ('draft','verified','published','rejected')),
  created_by uuid references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.citizen_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  contact text not null check (length(trim(contact)) between 4 and 160),
  category text not null,
  title text not null check (length(trim(title)) between 3 and 180),
  message text not null check (length(trim(message)) between 20 and 4000),
  status text not null default 'new' check (status in ('new','acknowledged','in_progress','resolved','closed','referred')),
  assigned_to uuid references auth.users(id),
  staff_notes text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.kpi_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  metric_key text not null check (metric_key in ('verified_projects','published_legislative_records','resolved_requests','projects_with_evidence')),
  operator text not null default '>=' check (operator in ('>=','=','<=')),
  target_value numeric(14,2) not null check (target_value >= 0),
  weight numeric(8,2) not null default 1 check (weight > 0),
  period_label text not null,
  period_start date,
  period_end date,
  check (period_start is null or period_end is null or period_end >= period_start),
  is_active boolean not null default true,
  is_public boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.kpi_assessments (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.kpi_rules(id) on delete cascade,
  actual_value numeric(14,2) not null,
  target_value numeric(14,2) not null,
  result text not null check (result in ('PASS','FAIL','NOT_ASSESSED')),
  explanation text not null,
  assessed_by uuid references auth.users(id),
  assessed_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  table_name text not null,
  record_id text,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists projects_status_idx on public.projects(status, created_at desc);
create index if not exists evidence_project_idx on public.project_evidence(project_id, created_at desc);
create index if not exists requests_status_idx on public.citizen_requests(status, created_at desc);
create index if not exists legislative_status_idx on public.legislative_activities(status, activity_date desc);
create index if not exists assessments_rule_idx on public.kpi_assessments(rule_id, assessed_at desc);

create trigger projects_touch_updated before update on public.projects for each row execute function public.touch_updated_at();
create trigger requests_touch_updated before update on public.citizen_requests for each row execute function public.touch_updated_at();

create or replace function public.set_request_resolved_at()
returns trigger language plpgsql set search_path = ''
as $request_trigger$
begin
  if new.status = 'resolved' and old.status is distinct from 'resolved' then
    new.resolved_at = now();
  elsif new.status <> 'resolved' then
    new.resolved_at = null;
  end if;
  return new;
end;
$request_trigger$;
create trigger requests_set_resolved_at before update on public.citizen_requests for each row execute function public.set_request_resolved_at();
create trigger rules_touch_updated before update on public.kpi_rules for each row execute function public.touch_updated_at();
create trigger legislative_touch_updated before update on public.legislative_activities for each row execute function public.touch_updated_at();

create or replace function public.write_donfedrep_audit()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare
  rid text;
begin
  if tg_op = 'DELETE' then
    rid := old.id::text;
  else
    rid := new.id::text;
  end if;
  insert into public.audit_logs(actor_id, table_name, record_id, action, metadata)
  values ((select auth.uid()), tg_table_name, rid, tg_op, pg_catalog.jsonb_build_object('logged_at', pg_catalog.now()));
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function public.write_donfedrep_audit() from public, anon, authenticated;

create trigger projects_audit after insert or update or delete on public.projects for each row execute function public.write_donfedrep_audit();
create trigger evidence_audit after insert or update or delete on public.project_evidence for each row execute function public.write_donfedrep_audit();
create trigger requests_audit after update on public.citizen_requests for each row execute function public.write_donfedrep_audit();
create trigger legislative_audit after insert or update or delete on public.legislative_activities for each row execute function public.write_donfedrep_audit();
create trigger kpi_rules_audit after insert or update or delete on public.kpi_rules for each row execute function public.write_donfedrep_audit();

create or replace function public.assess_kpi_rule(p_rule_id uuid)
returns public.kpi_assessments
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.kpi_rules%rowtype;
  actual numeric(14,2);
  verdict text;
  explanation text;
  result_row public.kpi_assessments%rowtype;
begin
  if not private.is_donfedrep_staff(array['admin','researcher']) then
    raise exception 'Not authorised to run KPI assessments' using errcode = '42501';
  end if;
  select * into r from public.kpi_rules where id = p_rule_id;
  if not found then raise exception 'KPI rule not found'; end if;

  if not r.is_active then
    actual := 0;
    verdict := 'NOT_ASSESSED';
    explanation := 'Rule is inactive; no pass or fail decision was made.';
  else
    case r.metric_key
      when 'verified_projects' then
        select count(*) into actual from public.projects p where p.status in ('verified','published') and (r.period_start is null or coalesce(p.published_at,p.created_at)::date >= r.period_start) and (r.period_end is null or coalesce(p.published_at,p.created_at)::date <= r.period_end);
      when 'published_legislative_records' then
        select count(*) into actual from public.legislative_activities l where l.status = 'published' and (r.period_start is null or coalesce(l.published_at,l.created_at)::date >= r.period_start) and (r.period_end is null or coalesce(l.published_at,l.created_at)::date <= r.period_end);
      when 'resolved_requests' then
        select count(*) into actual from public.citizen_requests q where q.status = 'resolved' and q.resolved_at is not null and (r.period_start is null or q.resolved_at::date >= r.period_start) and (r.period_end is null or q.resolved_at::date <= r.period_end);
      when 'projects_with_evidence' then
        select count(distinct p.id) into actual
        from public.projects p
        join public.project_evidence e on e.project_id = p.id
        where p.status in ('verified','published') and e.verified = true and e.is_public = true and (r.period_start is null or coalesce(e.verified_at,e.created_at)::date >= r.period_start) and (r.period_end is null or coalesce(e.verified_at,e.created_at)::date <= r.period_end);
      else
        actual := 0;
    end case;

    if r.operator = '>=' then
      verdict := case when actual >= r.target_value then 'PASS' else 'FAIL' end;
    elsif r.operator = '<=' then
      verdict := case when actual <= r.target_value then 'PASS' else 'FAIL' end;
    else
      verdict := case when actual = r.target_value then 'PASS' else 'FAIL' end;
    end if;
    explanation := pg_catalog.format('Measured %s=%s; required %s %s for period "%s" (%s to %s).', r.metric_key, actual, r.operator, r.target_value, r.period_label, coalesce(r.period_start::text,'all-time start'), coalesce(r.period_end::text,'to date'));
  end if;

  insert into public.kpi_assessments(rule_id, actual_value, target_value, result, explanation, assessed_by)
  values (r.id, actual, r.target_value, verdict, explanation, (select auth.uid()))
  returning * into result_row;
  return result_row;
end;
$$;

create or replace function public.assess_all_kpi_rules()
returns setof public.kpi_assessments
language plpgsql security definer
set search_path = ''
as $$
declare
  r record;
begin
  if not private.is_donfedrep_staff(array['admin','researcher']) then
    raise exception 'Not authorised to run KPI assessments' using errcode = '42501';
  end if;
  for r in select id from public.kpi_rules loop
    return next public.assess_kpi_rule(r.id);
  end loop;
  return;
end;
$$;
revoke all on function public.assess_kpi_rule(uuid) from public, anon;
revoke all on function public.assess_all_kpi_rules() from public, anon;
grant execute on function public.assess_kpi_rule(uuid) to authenticated;
grant execute on function public.assess_all_kpi_rules() to authenticated;

alter table public.staff_profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_evidence enable row level security;
alter table public.legislative_activities enable row level security;
alter table public.citizen_requests enable row level security;
alter table public.kpi_rules enable row level security;
alter table public.kpi_assessments enable row level security;
alter table public.audit_logs enable row level security;

create policy "staff can read own profile or admin can read all"
on public.staff_profiles for select to authenticated
using (user_id = (select auth.uid()) or (select private.is_donfedrep_staff(array['admin'])));
create policy "admins manage staff profiles"
on public.staff_profiles for all to authenticated
using ((select private.is_donfedrep_staff(array['admin'])))
with check ((select private.is_donfedrep_staff(array['admin'])));

create policy "public reads published projects"
on public.projects for select to anon, authenticated using (status = 'published');
create policy "staff reads projects"
on public.projects for select to authenticated using ((select private.is_donfedrep_staff()));
create policy "research team inserts projects"
on public.projects for insert to authenticated with check ((select private.is_donfedrep_staff(array['admin','researcher'])));
create policy "research team updates projects"
on public.projects for update to authenticated
using ((select private.is_donfedrep_staff(array['admin','researcher'])))
with check ((select private.is_donfedrep_staff(array['admin','researcher'])));
create policy "admins delete projects"
on public.projects for delete to authenticated using ((select private.is_donfedrep_staff(array['admin'])));

create policy "public reads public verified evidence"
on public.project_evidence for select to anon, authenticated using (is_public = true and verified = true);
create policy "staff reads evidence"
on public.project_evidence for select to authenticated using ((select private.is_donfedrep_staff()));
create policy "staff manages evidence"
on public.project_evidence for all to authenticated
using ((select private.is_donfedrep_staff(array['admin','researcher'])))
with check ((select private.is_donfedrep_staff(array['admin','researcher'])));

create policy "public reads published legislative activities"
on public.legislative_activities for select to anon, authenticated using (status = 'published');
create policy "staff reads legislative activities"
on public.legislative_activities for select to authenticated using ((select private.is_donfedrep_staff()));
create policy "staff manages legislative activities"
on public.legislative_activities for all to authenticated
using ((select private.is_donfedrep_staff(array['admin','researcher','publisher'])))
with check ((select private.is_donfedrep_staff(array['admin','researcher','publisher'])));

create policy "public submits citizen requests"
on public.citizen_requests for insert to anon, authenticated
with check (status = 'new' and assigned_to is null and staff_notes is null);
create policy "service team reads citizen requests"
on public.citizen_requests for select to authenticated
using ((select private.is_donfedrep_staff(array['admin','service_officer'])));
create policy "service staff updates requests"
on public.citizen_requests for update to authenticated
using ((select private.is_donfedrep_staff(array['admin','service_officer'])))
with check ((select private.is_donfedrep_staff(array['admin','service_officer'])));
create policy "admins delete requests"
on public.citizen_requests for delete to authenticated
using ((select private.is_donfedrep_staff(array['admin'])));

create policy "staff reads KPI rules"
on public.kpi_rules for select to authenticated using ((select private.is_donfedrep_staff()));
create policy "public reads published KPI rules"
on public.kpi_rules for select to anon, authenticated using (is_public = true and is_active = true);
create policy "admins manage KPI rules"
on public.kpi_rules for all to authenticated
using ((select private.is_donfedrep_staff(array['admin'])))
with check ((select private.is_donfedrep_staff(array['admin'])));
create policy "staff reads assessments"
on public.kpi_assessments for select to authenticated using ((select private.is_donfedrep_staff()));
create policy "public reads assessments for public rules"
on public.kpi_assessments for select to anon, authenticated
using (exists(select 1 from public.kpi_rules r where r.id = rule_id and r.is_public = true and r.is_active = true));

create policy "admins read audit log"
on public.audit_logs for select to authenticated using ((select private.is_donfedrep_staff(array['admin'])));

-- Explicit grants are required for the Supabase Data API on newer projects.
grant usage on schema public to anon, authenticated;
grant select on public.projects, public.project_evidence, public.legislative_activities, public.kpi_rules, public.kpi_assessments to anon, authenticated;
revoke all on public.citizen_requests from public, anon;
grant insert on public.citizen_requests to anon, authenticated;
grant select, insert, update, delete on public.staff_profiles, public.projects, public.project_evidence, public.legislative_activities, public.citizen_requests, public.kpi_rules, public.kpi_assessments, public.audit_logs to authenticated;
grant usage, select on sequence public.audit_logs_id_seq to authenticated;

-- Defence in depth: keep private request records unreadable to anonymous callers.
-- Place this after all table grants so later privilege changes cannot accidentally
-- re-introduce anonymous SELECT access.
revoke select on table public.citizen_requests from anon, public;


create or replace function private.create_donfedrep_staff_profile()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.staff_profiles(user_id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), 'service_officer')
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.create_donfedrep_staff_profile() from public, anon, authenticated;
create trigger on_auth_user_created_donfedrep
after insert on auth.users
for each row execute function private.create_donfedrep_staff_profile();
