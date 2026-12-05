# DONFEDREP administration setup

## Confirmed public identity
- Representative: Hon. Folajimi Oyekunle (DON)
- Constituency: Ibadan North Federal Constituency
- State: Oyo State, Nigeria

These details were supplied by the project owner. Official biography, contact details, legislative claims and project claims still require source verification before publication.

## 1. Create a dedicated Supabase project
Create a new project named `donfedrep-production` in the approved organization. Do not reuse the Sharafadeen Alli/CampTech project or the Masses Coalition project. Select a region close to Nigeria if available and keep database credentials private.

## 2. Apply the database migration
Run the SQL in `supabase/migrations/202612050001_donfedrep_core.sql` in the new project's SQL editor. It creates staff roles, projects, evidence, legislative activities, citizen requests, KPI rules, KPI assessments and audit logs, with Row Level Security and explicit Data API grants.

## 3. Configure the website
Copy `config.example.js` to `config.js`. Fill in the Supabase Project URL and the browser-safe publishable/anon key. Never put a service-role or secret API key in `config.js`. The file is ignored by Git.

## 4. Create the first administrator
1. In Supabase Authentication, create the first staff user with the administrator's email.
2. After the user is created, open SQL Editor and run the following, replacing the email with the exact account email:
```sql
update public.staff_profiles
set role = 'admin', full_name = 'DONFEDREP Administrator'
where user_id = (
  select id from auth.users where email = 'ADMIN_EMAIL_HERE'
);
```
3. Sign in at `/admin.html`.
4. Add the rest of the team through Supabase Auth and assign one of the restricted roles: `researcher`, `publisher`, or `service_officer`. Only an admin can manage roles.

New users default to `service_officer`; they do not receive admin access automatically.

## 5. Project evidence and publishing
A project begins in `under_verification`. Include at least one source URL. A researcher or administrator must inspect the source and then explicitly choose **Verify & publish**. This marks the project's submitted evidence verified and public, then publishes the project. Do not publish a record if the source does not support the claim.

## 6. Citizen requests
The public website writes requests to `citizen_requests`. The public can submit but cannot read requests or see another person's contact details. Administrators and service officers can update request status. Keep internal case notes factual and minimal.

## 7. Automatic KPI assessment
The first rules support four measurable database metrics:
- Verified projects
- Published legislative records
- Resolved citizen requests
- Verified projects with public evidence

The assessment engine compares each measured count against the configured target and operator, then stores PASS or FAIL with the actual value, threshold, explanation and timestamp. Inactive rules are NOT_ASSESSED and never counted as passes. These are operational indicators, not a complete judgement of an elected official's performance; publish the methodology and period alongside results.

## 8. Deployment
GitHub Pages serves the public website and admin shell. Enable GitHub Actions under repository Settings → Pages. A live database-backed service also requires the `config.js` file to be present in the deployed artifact; because it is intentionally git-ignored, configure a deployment secret/injection step before public release. Do not commit the key to the repository.

## Important remaining safeguards
- Configure CAPTCHA or equivalent abuse controls before opening public request intake widely.
- Add privacy notice, retention and deletion workflow before collecting sensitive case details.
- Add rate limits and request acknowledgement/reference numbers.
- Do not upload sensitive identity documents or medical details in the current form.
- Run Supabase Security Advisors and test anon/authenticated RLS policies before public launch.