# Blatant Engagement — Claude Code Instructions

## Project
Ready-made websites for northern Alberta oilfield service outfits. $700 one page, $1,200 four pages, paid in full online. blatantengagement.com.

## How a sale runs (Dec 2026)
1. `prospects` row -> mailed piece (`lib/letter.mjs`, sent by `lib/daily.mjs` on Tuesdays through PostGrid) or the self-serve form (`/start/`).
2. `/p/<code>` shows a picture (`lib/preview.mjs`) and two pay buttons -> Stripe Checkout.
3. `lib/fulfil.mjs` builds the live site. Called by `/thanks`, the Stripe webhook and the hourly sweep. Every step is safe to repeat.
4. Client edits at `/edit/<token>`; site served at `/s/<slug>` or on their own domain (`netlify/edge-functions/custom-domain.js`).
5. Daily job: follow-ups, domain checks, Tuesday mail, Monday report.
- Mail only goes out when every item in `mailBlockers()` is clear. Never raise the cap or switch mail on without Brad.
- Checkout stays shut while the Stripe key is a test key.
- This repo is PUBLIC. Prospect names, addresses and seed files never go in it.
- `npm test` runs the whole flow against a local Postgres and fake services. `node test/serve.mjs` serves it on port 8098.
- Only the entries listed in `scripts/build.mjs` are published.
- The older quote, deposit and portal pipeline below still works but is not part of this flow.

## Stack
Static HTML/CSS/JS · Netlify (hosting + functions) · Supabase (leads/clients/portal) · Stripe (deposits/invoices) · Resend (email) · Telegram (notifications)

## Key Files
- `index.html` — landing page
- `template/index.html` — reusable client site template
- `admin/index.html` — Brad login (magic link)
- `admin/pipeline/index.html` — kanban board (11 cols, drag+drop, Approve Lead modal)
- `onboarding/index.html` — public intake form
- `client/index.html` — client portal (agreement → Stripe → collateral → status)
- `netlify/functions/` — all backend logic (13 functions)
- `_claude/client-checklist.md` — build workflow
- `_claude/frontend-design-guide.md` — design system (Plus Jakarta Sans, warm browns, orange)
- `CLAUDE.md.archive` — full historical context (read if you need schema/DNS/sprint detail)

## Rules
- NEVER deploy without Brad saying "deploy" or "push it live"
- NEVER use service_role key in frontend — anon key only
- Read `CLAUDE.md.archive` if you need schema, DNS records, env vars, or sprint history
- Check TODO below before starting any work

## Environment
- Netlify team: `specificbrad` · Site ID: `03ef082f-f63c-4065-a81e-5fdda08f805e`
- Supabase project: `tnytkvmfswpupxtlnaad`
- GA4: `G-4P2YQ68SXT`

## AI Consulting Site (ai.blatantengagement.com)
- **Working file:** `C:/Users/brad/Downloads/ai-blatant-stability-style_11.html`
- **Deploy folder:** `C:/Users/brad/Downloads/ai-deploy/`
- **Netlify site ID:** `93450cc9-25d1-4d20-8f75-bfeb6ad8b458`
- **GA4:** `G-VYHD7L5CX9` · **GTM:** `GTM-T7N9MF6F`
- **TODO:** Test contact form → confirm Telegram ping live on ai.blatantengagement.com
- **TODO:** Create `terms.html` (have Termly T&C template at `C:/Users/brad/Downloads/terms_and_conditions.txt`)
- **TODO:** Wire footer "Consent Preferences" Termly link
- **TODO:** Contact form popup modals for tools section (next iteration)
- **TODO:** Add GA4 property for ai.blatant in GTM container (property created, tag `G-VYHD7L5CX9` in head)

## Commands
/plan · /code-review · /learn · /learn-eval

## Skills
frontend-patterns (auto-loads for HTML/CSS/JS work)

## Google Ads (Dec 24, 2026)
- `public/start.js` keeps `utm_campaign` / `utm_term` / `utm_content` from our own ads (utm_medium=cpc) for the tab; `/api/start` saves them on the `web_preview` event. No click IDs.
- `/api/ads-results/:token` returns counts by phrase. The token is `ads_token` in `be_settings`. Never commit it.
- `ads/monitor.js` is pasted into the ad account (Scripts, hourly). It stops ads at the cap or when the site is down, and applies Claude's decision files from one Drive folder inside hard limits. It cannot raise a budget. Real values live only in the ad account.
