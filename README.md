# HaqEngine · ENIGMA 2.0 · EN2-53

HaqEngine is a multilingual eligibility screening PWA in limited preview. Use synthetic profiles and files during evaluation. A family answers questions once, reviews possible welfare matches, prepares a partial Ujjwala draft and can opt into background monitoring. The app has no authority to determine entitlement, verify identity or submit government applications.

## Run the complete Worker app

Use Node 24, Git and curl. From an existing clone in PowerShell, save local edits before switching branches.

```powershell
git fetch origin
git switch main
git pull --ff-only origin main
npm ci
node scripts/local.mjs
notepad .env
npm test
npm run worker
npx wrangler@4.175.0 dev --local
```

The setup command creates the ignored .env in the project root and fills missing PROFILE_KEY and ADMIN_TOKEN values with independent random keys. Keep them private. Leave Gemini and push blank for the offline-style guided demo. For local integration tests, add GEMINI_API_KEY and VAPID_CONTACT as described below and restart Wrangler. Open the localhost URL Wrangler prints. Browser profiles and local Worker data are separate from production. A local server must stay running and local development does not fire production Cron schedules.

## Release through GitHub Actions

Use **Workers** for the complete app. The static Pages build cannot run this account service. Keep the existing Cloudflare Worker named **haqengine**. Disable the Cloudflare Git integration's automatic deployments for this Worker to prevent competing deployments. The Cloudflare build token in its dashboard does not grant GitHub Actions access.

Open [GitHub Actions secrets](https://github.com/anantsharrma/HaqEngine/settings/secrets/actions) and choose **New repository secret** for each name. Paste only the value, without quotes or the variable name. Do not use the Variables tab. A local .env is never uploaded by Git.

| Secret | Value |
| --- | --- |
| CLOUDFLARE_ACCOUNT_ID | The account ID for the account that owns haqengine |
| CLOUDFLARE_API_TOKEN | Create an account-scoped token using [Edit Cloudflare Workers](https://dash.cloudflare.com/profile/api-tokens). Restrict it to the intended account. Avoid global keys. |
| PROFILE_KEY | The 32-byte base64url value from the generated .env. Keep a secure backup. Replacing it without migrating data will lock accounts and subscriptions. |
| ADMIN_TOKEN | The other generated random value. Keep it separate from PROFILE_KEY. Used at /#staff. |
| GEMINI_API_KEY | A fresh [Google AI Studio](https://aistudio.google.com/apikey) key with access to gemini-3.1-flash-lite. Restrict usage and quota. |
| SARVAM_API_KEY | Optional Sarvam key for recorded voice and public question playback |
| RESEND_API_KEY | Optional Resend sending key for email codes and sign-in notices |
| EMAIL_FROM | Bare address on a verified Resend domain. Display name is HaqEngine |
| NOTIFY_EMAIL | Operator address for crash alerts and CI/CD failure emails. Falls back to EMAIL_FROM when unset |
| VAPID_CONTACT | A monitored contact such as mailto:you@example.com, including mailto: |

GitHub passes the first two credentials to Wrangler. The other configured secrets go only to the Worker runtime. The Worker creates its Web Push key pair automatically. No VITE_ secrets, D1 ID, Render hook, or database password are needed. Check account limits and AI usage before public demonstrations.

Use the same names in local .env. Email appears only when the sender and key are configured. Verifying an address creates a separate account, with no automatic linking to usernames. The sign-in code is bound to its browser challenge, expires after ten minutes and allows five attempts. The app stores a keyed address identifier and challenge proof. Resend receives the recipient address. It sends an HTML and plain-text overview after a successful email sign-in. Username accounts have no associated mailbox. Push permission is always granted inside the app.

### Automated delivery

CI and CD are separate workflows. [HaqEngine CI](https://github.com/anantsharrma/HaqEngine/actions/workflows/ci.yml) runs on every push, pull request and manual run; [HaqEngine CD](https://github.com/anantsharrma/HaqEngine/actions/workflows/cd.yml) runs only after a successful main CI run or a manual run on main.

1. **CI** runs two parallel jobs. The compatibility job checks Node tests, TypeScript, FastAPI, Chromium layouts, offline OCR and PDF download. The worker job runs the Node suite, bundles the Worker, runs the HTTP, conversation, upgrade and read-aloud checks plus the full browser feature suite (`tests/features.py`, wired into `scripts/verify-worker.sh`), then uploads the verified archive with its SHA-256 digest. Gemini and push provider responses are simulated. Any CI failure sends an email to NOTIFY_EMAIL through `scripts/notify.mjs` and writes a job summary.
2. **CD release** downloads the CI archive for the triggering commit, verifies its digest, checks the packaged files and commit ID, dry-runs Wrangler and retains the versioned release archive for 14 days.
3. **CD deploy** runs only on main and skips superseded commits. It records the currently serving Worker version, passes runtime bindings via a temporary file, deploys, then runs `tests/live_smoke.py`: HTTP `/api/health` revision match, home page and service worker, plus a real browser pass at 390px and 1280px. If live verification fails, it rolls back to the recorded version with `wrangler rollback`, confirms the restored revision on `/api/health`, marks the commit status failed, and sends an email to NOTIFY_EMAIL. A successful deploy marks the commit status successful. Provider checks run on manual main runs and commits marked `[provider-check]`.

After changing secrets, use **Run workflow** on main. Protect main and restrict edits to workflows. Disable competing Cloudflare Git builds. The old deploy-haq branch trigger and Render hook are retired. Crash alerts (browser errors sent to `/api/client-error` and unexpected Worker errors) are rate-limited and emailed to NOTIFY_EMAIL when Resend is configured. For new features add automated cases under worker/tests or tests, extend tests/http/worker_api.mjs for HTTP changes, tests/worker_smoke.py for user journeys and tests/features.py for UI surfaces. A green run only covers the assertions included in the suite.

Manual runs on main and commits marked `[provider-check]` run small billable synthetic provider checks after deployment. Provider warnings do not block local fallback. Check the workflow log for the workers.dev address. Visit it in a fresh browser profile. The first screen should offer **Create account** and **Continue as guest**. Confirm the Worker has the STORE Durable Object and the ten-minute Cron trigger. If the build stops, share the first failing step and redacted error only. Never share environment files, tokens, cookies or push endpoints.

## Three-minute judge walkthrough

1. Create a disposable account with a fictional alias and a unique password. Choose English, Hindi, Marathi or Gujarati. Select **Read aloud** to play the current question and follow later questions. Tap Replay if the device blocks autoplay. Only predefined prompt IDs and language codes go to the audio endpoint.
2. Type a situation and select **Send**, or open voice mode. Audio is transcribed in the cloud in segments of up to 25 seconds. One empty transcript triggers one retry. Confirm the profile at the end, then select a suggested scheme to fill in missing criteria.
3. Open the account menu and select **Use sample answers** for a deterministic example. Expect three preliminary matches out of ten built-in screens. Open **Schemes** and choose Ujjwala. Change KCC from 50000 to 50001 and restore it to demonstrate an exclusion. Haryana offers dated rule snapshots. The insurance screens link to official enrolment forms.
4. In Documents select **Example** or a fictional PNG with “Name: DEMO TEST”. Check the names, test a mismatched date of birth, then clear or correct the date. Confirm the names, download the watermarked two-field draft and review the distributor checklist. If the official template cannot be downloaded during build, a visibly labeled practice sheet is substituted. No personal information is placed in outbound URLs.
5. Go to Alerts. Enable push before the first save, accept notifications and select **Save & monitor**. Review the matching history and next scan time. **Rescan saved profile** uses the saved facts, so save again after editing. Unchanged matches do not create duplicate notices. **Test notification** queues a generic message for the next scheduled run. Close the app and allow at least ten minutes. Delivery depends on HTTPS, browser permissions, OS support and a running schedule.
6. Open /#staff in a separate private window with the admin token. Select **Check public sources**. Review the status of each source and summaries. The Haryana directory supplies unreviewed links. Verify a scheme against its official source before adding a filter. Rules are inclusive numeric ranges using the displayed field names. Only publish a scheme whose conditions can be represented. Approved changes queue saved accounts for a rescan. Keep this window private.
7. Sign out and sign in again to show restored answers. Under **Alerts → Account settings**, delete the demo account afterwards and remove downloaded drafts. Session clearing and logout do not erase saved profiles.

## Implementation and boundaries

| Area | Behavior and limits |
| --- | --- |
| Login | A single applicant per username or email, one active token, one-hour server expiry and five-minute idle UI reset. No password recovery or identity proof. Preview capped at 100 accounts. |
| Privacy | Browser PBKDF2, keyed server verifier, encrypted saved profiles and subscriptions. The Worker decrypts for matching. This is not end-to-end encryption. Timestamps, session metadata and public source data remain readable to the service. |
| Conversation | Local guided answers and optional Gemini extraction. Cloud interpretation uses the current message, previous question, language, a short needs summary, asked and answered field names, available fields and catalogue context. Voice sends audio to Sarvam. Generated questions can also be sent for speech synthesis. Never type real names, identifiers or medical details. Filters are limited. |
| Matching | Ujjwala, Haryana old-age allowance, PMSBY, PMJJBY, APY, PMJDY PM-SYM, PM Surya Ghar and two post-matric scholarship screens (SC and ST) plus approved listings. Insurance screens only consider age, account and debit willingness. Existing cover, health and other conditions require official review. Household count alone does not qualify anyone. |
| Monitoring | A scheduled Worker wakes every ten minutes and processes up to ten due profiles and ten pending pushes per tick. Profiles become due 72 hours after a scan. Every ten minutes up to eight due official sources are checked, including myScheme search and sitemap where accessible, Haryana listings, built-in and approved pages, and linked PDFs on allowed hosts. Success schedules the next check in 72 hours. Failures are retried after an hour. Checks compare HTML text, PDF links and PDF bytes. Blocked sites, JavaScript-only pages, unlinked amendments, unsupported hosts and files over 6 MB can be missed. The first successful check establishes a baseline. A changed source queues review and a rescan, with no automatic change to legal rules. Staff must revise filters or update built-in code and increment its revision. No comprehensive India-wide feed. Ages and income are user-supplied snapshots. |
| Alerts | A new or revised possible match creates a history item. On save or scan, previous nonmatches disappear from the encrypted profile. Shared reviewed rules remain. The dashboard shows unread matches until Alerts is opened. Each scheduled check queues a generic push when subscribed. Generic Web Push uses one subscription per account. Check current answers after opening an alert. |
| Documents | In-memory first-page OCR in English and Hindi, document-type keyword checks for the ten built-ins, name format, optional age consistency and manual checklist. Extra schemes require official review. No forgery detection, Aadhaar authentication, government portal autofill or submission. Only the Ujjwala draft has mapped fields. |
| Offline | Once the service worker has cached assets, guest screening, local OCR and the PDF are available. Server accounts, live AI and saving for background checks need a connection. |

## Review and release limits

Only approved rules participate in decisions. Excluded schemes are discarded and missing facts block the results list. Choose **Update saved answers** to replace a monitored profile after edits. A completed screen can still require official review. Document checklists are preparation aids. Files are processed in the tab and are never submitted to a model. Downloaded PDFs remain on the device.

Before expanding access, rotate any previously shared credentials, verify sender delivery, review vendor retention and consent, test microphone and push on physical devices, validate each rule with its issuing department and obtain independent security testing. Account and message caps are deliberate. Shared quotas can be exhausted and the single registry limits throughput.

## Code map

- worker/index.js and worker/config.js hold the Cloudflare entry point, Cron handler and constants.
- worker/routes/accounts.js handles account, profile, staff, assistant and push requests.
- worker/services contains encryption, model calls, policy discovery, screening and Web Push.
- worker/db.js and worker/errors.js hold the SQLite-backed Durable Object schema and error handling.
- src/features contains the interview, account, tracking and staff UI. src/components holds the checklist. src/services contains the API client and shared catalog. src/rules.ts supplies the dated local rules.
- worker/tests and tests cover input validation, account isolation, simulated model and push calls, scheduled rescans, offline behavior and browser flows.
- [Legacy FastAPI demo](LEGACY.md) is a separate two-scheme reference. Its commands, keys and SQLite database do not configure the Worker.

## Official references

[Ujjwala](https://www.pmuy.gov.in/ujjwala2.html) · [Haryana](https://socialjusticehry.gov.in/old-age-samman-allowance-scheme/) · [Haryana directory](https://socialjusticehry.gov.in/social-security-pension-schemes/) · [PMSBY](https://jansuraksha.gov.in/Forms-PMSBY.aspx) · [PMJJBY](https://jansuraksha.gov.in/Forms-PMJJBY.aspx) · [Cloudflare GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

### Alternate official source checks

The source retry workflow runs after a main deployment and every six hours. It retries up to 30 failed public URLs on a GitHub runner using HTTPS and the same approved host list. Only the configured Worker can receive the derived upload credential. The Worker accepts only previously failed URLs, checks the content with the primary parser and retains the existing baseline when recovery fails. External site availability, certificate failures and access policies can still limit coverage. A pending change means the source changed, not necessarily that eligibility changed.

## Profile and scheme checks

The interview collects a situation and a small set of relevant screening answers. The final review allows correction and includes these optional fields.

- Current state or UT, district, rural or urban area, hometown, domicile, work or study status.
- Age, woman applicant, bank access, informal employment, personal earnings, household size, dependent children, annual family income, education after class 10 and interest in rooftop solar.
- Self-declared social category, religion and ethnic identity. Religion and ethnicity have no active matching rule. Avoid collecting unnecessary information. The model cannot set these optional identity fields. Free speech may include information users volunteer.

Save & monitor encrypts confirmed fields including optional profile entries. Use Edit profile and update saved answers to clear optional values. The focus of a conversation narrows suggestions. Monitoring also checks other reviewed matches with sufficient facts. More details needed is distinct from a potential match. Eligibility remains a departmental decision.

Opening the detail view or completing missing criteria requests a check by public scheme URL only. Up to three due documents or pages are refreshed per request with a 15-minute freshness window and failure backoff. Changed or stale sources require manual review. A successful fetch cannot establish that every amendment was published, interpreted and implemented.

## Reliability

Expected API failures return status codes. Browser failures send categories, an optional reference and an allowlisted page name. No raw exception text, URL parameters or stack traces are sent by the browser reporter. Error reports are limited to five per page, six per minute per IP for the reporting endpoint and eight alert attempts per ten minutes per category. Edge throttling is per isolate. Email requires Resend configuration. A failed email does not guarantee notification.

CD records the serving Cloudflare version ID and the Git revision separately. Automatic rollback selects the version ID, then validates the restored Git revision. Synthetic provider probes are warnings so a temporary provider outage alone does not undo an application release. Test rollback on a staging Worker before relying on it in an incident.

## Accuracy evaluation

Report suggestion recall, precision of fully screened matches, field extraction accuracy, and detection of published amendments separately. Use a held-out set reviewed against dated official material, including threshold values, missing evidence, multiple family members, unsupported requests and mixed-language speech. Count errors, abstentions and unavailable sources separately. A passing build gives no population accuracy estimate.
