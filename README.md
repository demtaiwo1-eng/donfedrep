# DONFEDREP

Independent public representation and constituency accountability platform for **Hon. Folajimi Oyekunle (DON)**, Ibadan North Federal Constituency, Oyo State, Nigeria.

## Implemented in this repository
- Responsive public-facing website with mobile navigation and light/dark themes.
- Representative identity and constituency profile.
- Public project register and verified-update sections with explicit empty states.
- Public citizen-request form wired to Supabase once configuration is supplied.
- Administrator dashboard with email/password sign-in, role checks, project entry, evidence review/publishing, citizen-request status management and KPI rules/assessments.
- Dedicated PostgreSQL schema migration with RLS policies, role profiles, evidence records, audit events and deterministic KPI assessment functions.
- No subject-specific facts, project examples, public performance figures or contact information are fabricated.

## Independent infrastructure
DONFEDREP must use its own Supabase project, credentials and deployment configuration. The Sharafadeen Alli/CampTech repository is a technical reference only. Do not reuse its data, credentials or subject-specific records.

## Configure the database
Follow [docs/ADMIN_SETUP.md](docs/ADMIN_SETUP.md). Apply `supabase/migrations/202612050001_donfedrep_core.sql` to a dedicated DONFEDREP Supabase project, create the first administrator and configure `config.js` from `config.example.js`.

**Security:** `config.js` is git-ignored. Only the browser-safe Supabase publishable/anon key belongs there. Never expose a service-role key or database password.

## Preview
Open `index.html` directly or run:
```bash
python -m http.server 8080
```
Visit http://localhost:8080 and http://localhost:8080/admin.html.

## Hosting
The Pages workflow is configured to publish from GitHub Actions. Enable GitHub Pages in repository Settings → Pages. The deployment must inject the private, git-ignored `config.js` from a GitHub Actions secret or other secure configuration step before the admin and citizen request features can connect.

Expected URL: https://demtaiwo1-eng.github.io/donfedrep/

## KPI decision rules
PASS is returned only when the live database count meets the configured threshold. FAIL is returned when the configured condition is not met. Inactive rules are NOT_ASSESSED. Every assessment stores the actual value, target, rule, explanation and timestamp. A KPI score is not a substitute for transparent methodology and source records.

## Current limitations
- Supabase project creation and migration application are pending approval of the dedicated project destination.
- `config.js` is not configured, so sign-in and request submission will remain disabled until the project URL and public key are supplied.
- CAPTCHA, privacy notice, rate limiting, request reference IDs, evidence file storage, social-source monitoring and expanded legislative entry workflows remain future work.