# DONFEDREP

Independent public representation and constituency accountability platform.

## Current delivery
- Responsive public-facing website with accessible navigation and light/dark themes.
- Public sections for representation, project register, updates, accountability standards and contact channels.
- Clear empty states: no representative identity, constituency, project, KPI score or official contact information is invented.
- Static front-end only at this stage. Citizen submissions, authentication, database persistence, social monitoring and administrator tools are **not yet connected**.

## Architecture direction
DONFEDREP is a separate product and must keep its own repository, database, credentials and deployment. The Sharafadeen Alli/CampTech repository is a technical reference only. Reusable ideas include source monitoring, evidence records, configurable KPI rules and automated browser checks; do not copy subject-specific records, credentials or branding.

## Local preview
Open `index.html` in a browser, or run a local static server:
```bash
python -m http.server 8080
```
Then visit http://localhost:8080.

## GitHub Pages
The workflow in `.github/workflows/pages.yml` builds and publishes this static site from `main`. In repository Settings → Pages, choose **GitHub Actions** as the build and deployment source if it is not already enabled.

Expected project URL: https://demtaiwo1-eng.github.io/donfedrep/

## Before public launch
1. Confirm the full subject name, official title, constituency and jurisdiction.
2. Confirm official logo, brand colours, verified biography and contact channels.
3. Provision an independent backend/database and role-based access controls.
4. Implement evidence-backed project and legislative records with source URLs and audit history.
5. Implement deterministic KPI rules: PASS only when valid evidence meets the configured rule; FAIL when the required condition is unmet; NOT ASSESSED when configuration/data is missing. Never convert missing evidence into a pass.
6. Add privacy notice, retention policy, abuse controls and secure citizen-request handling.
7. Run Chromium/Selenium tests against desktop and mobile layouts before release.

## Data integrity
All sample or unverified information must be labelled. Performance claims must link to evidence. Public-facing scores must disclose their criteria, time period, source records and calculation version.
