# Demo recording script

Target length: **5–7 minutes**. Record at 1440×900 or 1920×1080, with the browser at 100% zoom and notifications muted.

Use the admin account for the main walkthrough and switch to the viewer at the end.

| # | Time | Screen / action | What to say |
| --- | --- | --- | --- |
| 1 | 0:00–0:20 | Dashboard | "Cadence is an AI social content, approval and publishing platform. This workspace, Nordwave Studio, is fully seeded so every status and job state is visible immediately." |
| 2 | 0:20–0:50 | Dashboard metric cards, recent activity, posts table | Point out total, scheduled, published and failed counts; mention that the same numbers come from `/api/stats` and refresh by polling. |
| 3 | 0:50–1:10 | Jobs page | "Postgres is the source of truth for every delivery. Each row is one platform job with attempts, idempotency key and retry state." Show a failed job and its attempt history. |
| 4 | 1:10–2:00 | Compose | Enter a topic, audience and tone; generate. "The AI graph loads workspace guardrails, generates, validates, repairs if needed, normalises and persists an `AiRun`." |
| 5 | 2:00–2:20 | Generated result / AI trace | Show caption, hashtags, CTA, compliance score and step timings. "With no API key this is the deterministic offline copywriter, labelled in the UI. Adding a Gemini, Groq or OpenRouter key switches to a live model." |
| 6 | 2:20–2:50 | Compliance panel | Add "we guarantee 100% results" to the caption. Show the blocking findings. "Approval is impossible while a block finding exists. The same findings are fed into the repair pass." |
| 7 | 2:50–3:20 | Save + submit + approve | Remove the claim or regenerate, save, submit for review, then approve. Show the approval timeline and audit entries. "Publishing requires an explicit approval tied to this exact content version." |
| 8 | 3:20–4:10 | Publish with injected failure | Publish immediately with 1–2 simulated failures. Show the job move from queued to scheduled/processing with backoff, then published. Open the permalink and note it is a labelled mock URL. |
| 9 | 4:10–4:40 | Jobs monitor | Show the attempt history: 429 rate limit, retry scheduled, success. Point out the idempotency key. Optionally show a terminal failure and manual retry. |
| 10 | 4:40–5:10 | Calendar / schedule | Schedule a post two hours ahead. Show it on the calendar and in the scheduled list. "The same durable job row handles delayed delivery; QStash or BullMQ wakes it up." |
| 11 | 5:10–5:35 | Settings / Docs | Show workspace guardrails, team roles, runtime configuration and demo reset. Then the in-app architecture guide. |
| 12 | 5:35–6:00 | Viewer role | Sign in as `reviewer@cadence.app` / `Demo1234!`. "The viewer can read everything but cannot approve, publish or change settings." Close on the dashboard. |

## Pre-recording checklist

- [ ] Run `npm run db:seed` so the demo dataset is clean (13 posts across all statuses).
- [ ] Use the production build (`npm run build && npm start`) or a stable `npm run dev`; close other tabs.
- [ ] Confirm `http://localhost:3000/api/health` returns `status: ok`.
- [ ] Ensure the browser has no stale session; sign in as `demo@cadence.app` / `Demo1234!`.
- [ ] Keep `MOCK_FAILURE_RATE=0` and use the per-publish "simulate failures" control instead.
- [ ] Have the jobs page open in a second tab for the retry segment.
- [ ] Record the live deployed URL, not localhost, if the assignment requires it.
