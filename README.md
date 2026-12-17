# HaqEngine · ENIGMA 2.0 · EN2-53

This is a fictional-data hackathon demo. A family answers questions once, reviews possible welfare matches, prepares a partial Ujjwala draft and can opt into background monitoring. The app has no authority to determine entitlement, verify identity or submit government applications.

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
| VAPID_CONTACT | A monitored contact such as mailto:you@example.com, including mailto: |

GitHub passes the first two credentials to Wrangler. It binds only the final four to the Worker at release. The Worker creates its Web Push key pair automatically. No VITE_ secrets, D1 ID, Render hook, database password or paid messaging service are needed. Check account limits and AI usage before public demonstrations.

### Automated delivery

Open [HaqEngine CI](https://github.com/anantsharrma/HaqEngine/actions/workflows/check.yml) to view all three stages together. The last two workflows are reusable and have no independent deploy trigger.

1. **CI** runs on every push, pull request and manual run. Two parallel jobs check the Worker, HTTP endpoints, account isolation, Node tests, TypeScript, FastAPI, Chromium layouts, offline OCR and PDF download. The local Worker uses disposable credentials. Gemini and push provider responses are simulated.
2. **CD** runs after both jobs succeed on a push or manual run. It validates the SHA-256 digest, checks the packaged files and commit ID, dry-runs Wrangler and retains the versioned release archive for 14 days. Branch pushes stop here unless the branch is main.
3. **Cloudflare** deploys successful main builds only. It checks that the commit is still current, verifies the archive and passes runtime bindings via a temporary file. It then checks the public workers.dev home page and the revision reported by /api/health. A failed live check after publication does not roll back a deployment automatically.

After changing secrets, use **Run workflow** on main. Protect main and restrict edits to workflows. Disable competing Cloudflare Git builds. The old deploy-haq branch trigger and Render hook are retired. For new features add automated cases under worker/tests or tests, extend tests/http/worker_api.mjs for HTTP changes and tests/worker_smoke.py for user journeys. A green run only covers the assertions included in the suite.

Check the workflow log for the workers.dev address. Visit it in a fresh browser profile. The first screen should offer **Create account** and **Continue as guest**. Confirm the Worker has the STORE Durable Object and the ten-minute Cron trigger. If the build stops, share the first failing step and redacted error only. Never share environment files, tokens, cookies or push endpoints.

## Three-minute judge walkthrough

1. Create a disposable account with a fictional alias and a unique password. Choose English, Hindi, Marathi or Gujarati. Use **Read aloud** and the microphone if a local language pack is available. Otherwise type. The app refuses cloud dictation.
2. Enter “I am 65 years old and receive a pension of 2000”. Select **Review** for local parsing or **Interpret with Gemini** for an explicit one-message cloud request. Verify extracted values before confirming. Gemini can clarify ambiguous answers. It does not set eligibility. Test the live response with a fictional message that needs interpretation, such as “I live with three other people including one child under eighteen.” Check that family size is 4 and children is 1 before accepting.
3. Open the account menu and select **Use sample answers** for a deterministic example. Expect three preliminary matches out of four built-in screens. Open **Schemes** and choose Ujjwala. Change KCC from 50000 to 50001 and restore it to demonstrate an exclusion. Haryana offers dated rule snapshots. The insurance screens link to official enrolment forms.
4. In Documents select **Example** or a fictional PNG with “Name: DEMO TEST”. Check the names, test a mismatched date of birth, then clear or correct the date. Confirm the names, download the watermarked two-field draft and review the distributor checklist. If the official template cannot be downloaded during build, a visibly labeled practice sheet is substituted. No personal information is placed in outbound URLs.
5. Go to Alerts. Enable push before the first save, accept notifications and select **Save & monitor**. Review the matching history and next scan time. **Rescan saved profile** uses the saved facts, so save again after editing. Unchanged matches do not create duplicate notices. **Test notification** queues a generic message for the next scheduled run. Close the app and allow at least ten minutes. Delivery depends on HTTPS, browser permissions, OS support and a running schedule.
6. Open /#staff in a separate private window with the admin token. Select **Check public sources**. Review the status of each source and summaries. The Haryana directory supplies unreviewed links. Verify a scheme against its official source before adding a filter. Rules are inclusive numeric ranges using the displayed field names. Only publish a scheme whose conditions can be represented. Approved changes queue saved accounts for a rescan. Keep this window private.
7. Sign out and sign in again to show restored answers. Under **Alerts → Account settings**, delete the demo account afterwards and remove downloaded drafts. Session clearing and logout do not erase saved profiles.

## Implementation and boundaries

| Area | Behavior and limits |
| --- | --- |
| Login | A single applicant per alias, one active token, one-hour server expiry and five-minute idle UI reset. No password recovery or identity proof. Demo capped at 100 accounts. |
| Privacy | Browser PBKDF2, keyed server verifier, encrypted saved profiles and subscriptions. The Worker decrypts for matching. This is not end-to-end encryption. Timestamps, session metadata and public source data remain readable to the service. |
| Conversation | Local guided answers and optional Gemini extraction. Only the selected message, question identifier, language and public field descriptions enter the model request. Never type real names, identifiers or medical details. Filters are limited. |
| Matching | Ujjwala, Haryana old-age allowance, PMSBY and PMJJBY plus up to 50 staff-reviewed listings. Insurance screens only consider age, account and debit willingness. Existing cover, health and other conditions require official review. Household count alone does not qualify anyone. |
| Monitoring | A scheduled Worker wakes every ten minutes and processes up to ten due profiles and ten pending pushes per tick. Profiles become due 72 hours after a scan. Source discovery checks a Haryana directory and four built-in public pages plus up to ten approved pages every 72 hours. Blocked sources, layout changes and PDF-only changes can be missed. Changed HTML flags review. Staff must revise filters or update built-in code and increment its revision. No comprehensive India-wide feed. Ages and income are user-supplied snapshots. |
| Alerts | A new or revised possible match creates a history item. History includes past matches, not an assertion of current eligibility. Generic Web Push uses one subscription per account. Check current answers after opening an alert. |
| Documents | First-page OCR in English and Hindi, name format, optional age consistency and manual checklist. No forgery detection, Aadhaar authentication, government portal autofill or submission. Only the Ujjwala draft has mapped fields. |
| Offline | Once the service worker has cached assets, guest screening, local OCR and the PDF are available. Server accounts, live AI and saving for background checks need a connection. |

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
