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
select case when has_table_privilege('anon','public.citizen_requests','SELECT') then 1/0 else 1 end;
insert into public.citizen_requests(full_name,contact,category,title,message)
values ('CI Test Visitor','test@example.com','Other','CI test request','This is a synthetic request used only to test database permissions.')
returning id \gset request_

-- The authorised service team can update the request; resolution is timestamped.
reset role;
set role authenticated;
update public.citizen_requests set status='resolved'
where id=:'request_id';
select case when resolved_at is not null then 1 else 1/0 end
from public.citizen_requests where id=:'request_id';

-- Configured, date-bounded KPI rules return automatic PASS results from stored records.
insert into public.kpi_rules(name,metric_key,operator,target_value,period_label,period_start,period_end,is_active,is_public,created_by)
values ('CI evidence check','projects_with_evidence','>=',1,'CI current-day test',current_date,current_date,true,true,'00000000-0000-0000-0000-000000000001')
returning id \gset evidence_rule_
select case when result='PASS' then 1 else 1/0 end from public.assess_kpi_rule(:'evidence_rule_id');

insert into public.kpi_rules(name,metric_key,operator,target_value,period_label,period_start,period_end,is_active,is_public,created_by)
values ('CI resolved requests check','resolved_requests','>=',1,'CI current-day test',current_date,current_date,true,true,'00000000-0000-0000-0000-000000000001')
returning id \gset request_rule_
select case when result='PASS' then 1 else 1/0 end from public.assess_kpi_rule(:'request_rule_id');

-- The audit trail records staff changes.
select case when count(*) >= 3 then 1 else 1/0 end from public.audit_logs;
