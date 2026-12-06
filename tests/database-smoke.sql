\set ON_ERROR_STOP on
-- Create the first staff account; the auth trigger should create a least-privilege profile.
insert into auth.users(id, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000001', '{"full_name":"CI Administrator"}');
update public.staff_profiles set role='admin' where user_id='00000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
set role authenticated;

-- Admin can create a project and its supporting source.
insert into public.projects(title,description,location,status,created_by)
values ('CI test project','A synthetic test record, not a real constituency project.','CI test location','under_verification','00000000-0000-0000-0000-000000000001')
returning id \gset project_
insert into public.project_evidence(project_id,title,source_url,submitted_by)
values (:'project_id','CI synthetic evidence','https://example.com/test-evidence','00000000-0000-0000-0000-000000000001')
returning id \gset evidence_
update public.project_evidence
set verified=true,is_public=true,verified_by='00000000-0000-0000-0000-000000000001',verified_at=now()
where id=:'evidence_id';
update public.projects set status='published',published_at=now() where id=:'project_id';

-- A public visitor can submit a request but cannot read private case records.
reset role;
set role anon;
do $assert$
begin
  if has_table_privilege('anon','public.citizen_requests','SELECT') then
    raise exception 'Security regression: anon must not have SELECT on public.citizen_requests';
  end if;
end;
$assert$;
insert into public.citizen_requests(full_name,contact,category,title,message)
values ('CI Test Visitor','test@example.com','Other','CI test request','This is a synthetic request used only to test database permissions.')
returning id \gset request_
select set_config('donfedrep.request_id', :'request_id', true);

-- The authorised service team can update the request; resolution is timestamped.
reset role;
set role authenticated;
update public.citizen_requests set status='resolved'
where id=:'request_id';
do $assert$
begin
  if not exists (
    select 1 from public.citizen_requests
    where id = current_setting('donfedrep.request_id')::uuid and resolved_at is not null
  ) then
    raise exception 'Resolved request must have resolved_at timestamp';
  end if;
end;
$assert$;

-- Configured, date-bounded KPI rules return automatic PASS results from stored records.
insert into public.kpi_rules(name,metric_key,operator,target_value,period_label,period_start,period_end,is_active,is_public,created_by)
values ('CI evidence check','projects_with_evidence','>=',1,'CI current-day test',current_date,current_date,true,true,'00000000-0000-0000-0000-000000000001')
returning id \gset evidence_rule_
select set_config('donfedrep.evidence_rule_id', :'evidence_rule_id', true);
do $assert$
declare assessment_result text;
begin
  select result into assessment_result
  from public.assess_kpi_rule(current_setting('donfedrep.evidence_rule_id')::uuid);
  if assessment_result is distinct from 'PASS' then
    raise exception 'Evidence KPI expected PASS, got %', assessment_result;
  end if;
end;
$assert$;

insert into public.kpi_rules(name,metric_key,operator,target_value,period_label,period_start,period_end,is_active,is_public,created_by)
values ('CI resolved requests check','resolved_requests','>=',1,'CI current-day test',current_date,current_date,true,true,'00000000-0000-0000-0000-000000000001')
returning id \gset request_rule_
select set_config('donfedrep.request_rule_id', :'request_rule_id', true);
do $assert$
declare assessment_result text;
begin
  select result into assessment_result
  from public.assess_kpi_rule(current_setting('donfedrep.request_rule_id')::uuid);
  if assessment_result is distinct from 'PASS' then
    raise exception 'Resolved-request KPI expected PASS, got %', assessment_result;
  end if;
end;
$assert$;

-- The audit trail records staff changes.
do $assert$
begin
  if (select count(*) from public.audit_logs) < 3 then
    raise exception 'Expected at least three audit log records';
  end if;
end;
$assert$;
