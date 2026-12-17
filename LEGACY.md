# HaqEngine · EN2-53

Independent ENIGMA 2.0 software demo for welfare screening. **Use fictional people and files only.** This is a prototype with two dated examples. It is neither a government service nor a determination of entitlement.

## Start here

Requires Node 24, Python 3.12, curl and internet during installation. No API key is required.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt pytest
npm ci
npm run build
python setup_demo.py
python -m uvicorn server:app --env-file .env --no-access-log --port 8201
```

Open http://127.0.0.1:8201. On Windows activate the virtual environment with `.venv\Scripts\Activate.ps1`. The setup script writes secrets once and refuses to overwrite them. Run from the repo root. Rebuild after frontend edits. Never commit .env, private files, local database or subscriber details.

Build downloads the [official KYC PDF](https://www.pmuy.gov.in/documents/Ujjwala-KYC_englishnew.pdf) and checks a pinned digest. If the source changes, inspect the layout and update the mapping and hash together. If offline, place the matching previously reviewed file at public/kyc.pdf before building. The service worker caches public assets including the form, OCR worker, WASM and English/Hindi data (~20 MB). Wait for installation before going offline.

## Rehearsal

1. Select English, Hindi, Marathi or Gujarati. Try “I am 65 years old, pension 2000”. Confirm parsed values. Dictation requires browser support for on-device recognition and a local language pack. The app refuses remote recognition. Typed input always works. Read-aloud needs matching local system voices. Parsing covers selected labels and numbers only.
2. Open Ujjwala. Load the fictional example. Change KCC from 50000 to 50001 and back. Follow the original source link. Confirm all conditions yourself before relying on any calculation.
3. Open Documents. Select a fictional first-page text PDF with “Name: DEMO TEST” or use Example. Compare a supplied birth date against age, correct the extracted Latin names, confirm and download. The watermark is intentional. Only first name and surname are overlaid. No signatures, submission or identity authentication.
4. Open Haryana, load the sample and switch between snapshots. The income condition changes after April 2023. The November 2025 example shows ₹1200 potential difference on a qualifying pension of ₹2000. Earlier existing pension cases go to manual review. Enter age for the selected date.
5. Save answers with a unique throwaway passphrase on Discover. Reload offline, unlock, review and delete. Clear session resets memory separately. No documents are stored in the vault. Downloaded drafts remain on your device.
6. Open /admin with ADMIN_TOKEN from .env. Check sources to establish baselines. Subsequent HTML changes appear for review. Approve a short public note to notify followers. This does not change policy code. A staff member must review authoritative documents and submit a tested change to src/rules.ts.

## Optional integrations

- Set GEMINI_API_KEY only on the server for staff summaries of pending public HTML changes. Gemini Flash-Lite is the sole generative model. No citizen text, audio or documents enter this endpoint. Use a free, unbilled account, check [limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [terms](https://ai.google.dev/gemini-api/terms). No other LLM fallback.
- For Web Push set VAPID_CONTACT to a valid mailto: address, keep generated VAPID_PRIVATE and VAPID_PUBLIC stable, restart, then use Alerts on HTTPS or localhost. One topic per browser. Push subscriptions are sensitive and stored in the local demo DB. Use only controlled test devices. Restricted to listed browser gateways. Delivery is best effort.
- MONITOR=1 checks the two public HTML pages every six hours while a single API instance runs. Blocked sources and changes to linked PDFs alone can be missed. Review changes manually. No unattended publication.
- render.yaml defines a Render free web service. Import the Blueprint, set secrets in Render, disable automatic deploys and put the Render deploy hook in the repository Actions secret RENDER_DEPLOY_HOOK. Without it CI still runs. Render Free sleeps and loses local SQLite on redeploy or restart. Keep a local fallback. Do not promise persistent alerts or 24/7 monitoring on this tier.

## Verification and delivery

```sh
npm test
python -m pytest -q
pip install playwright
python -m playwright install chromium
# With server running on 8201
python tests/smoke.py
```

The workflow checks PRs and main, then triggers the configured release on main only. Check the deployed /api/news and verify the commit in Render. If health checks fail, roll back to the previous successful deployment. Keep the same VAPID keys and origin. Never send app secrets to PR jobs.

## Code map and limits

- src/rules.ts owns bilingual and regional labels, dated rules and sources. [PMUY](https://www.pmuy.gov.in/ujjwala2.html) and [Haryana](https://socialjusticehry.gov.in/old-age-samman-allowance-scheme/) remain the authorities.
- src/voice.ts handles browser dictation, local number normalization and speech. src/Vault.tsx stores a passphrase-encrypted profile with PBKDF2 and AES-GCM. The UI does not infer legal identity from language.
- src/documents.ts runs PDF.js, Tesseract.js and pdf-lib in the browser. OCR is imperfect. First page only, no cross-file authentication. Avoid untrusted files.
- server.py exposes a FastAPI factory, review endpoints, subscriptions and content checks. Use a dedicated disposable DB_PATH. The admin bearer token is for one operator. No public production deployment with real users before durable encrypted storage, rate limiting, access control, privacy and legal review.
- No India-wide coverage, automatic portal upload, family accounts, personalized background scoring or government status integration. Regional translations and speech require native-speaker review on target phones.

## Privacy and verification

Use fictional inputs only. Active screens reset after five minutes of inactivity. Saved encrypted profiles and downloaded drafts survive the reset. Delete both on shared devices. Local storage and browser extensions remain part of the trust boundary.

Run `python verify_gemini.py` after installing requirements and building. This optional live test sends a fictional notice to Gemini and can use API quota. It reads GEMINI_API_KEY from the environment or .env, or prompts privately in a terminal. Never put secrets in chat, frontend variables, commits or screenshots. Verify that the English and Hindi drafts preserve age 65. This test publishes nothing.

For the separate static demo run `npm run pages` then `python tests/pages.py` with Playwright Chromium installed. This replaces dist. Restore the full local app with `npm run build`. The static build has no admin API, monitoring, push subscriptions or Gemini. It links to the official sites for updates. The browser test simulates Pages headers and tests offline OCR, PDF generation, profile encryption and network destinations. It cannot certify all browser behavior.
