# Voice AI Patient Registration Agent

A phone-based AI intake agent that conversationally registers patients, persists them to a
database, and exposes the data via a REST API.

**Phone number:** +1 (959) 998 7427
**API base URL:** https://web-production-6f0a.up.railway.app

## Architecture

```
Caller ↔ Vapi (telephony + STT/TTS + LLM conversation)
             │  tool calls (save_patient, find_patient_by_phone)
             ▼
        Node.js/Express backend  ──►  SQLite (patients.db)
             ▲
             │  same service layer
        REST API (/patients)
```

- **Telephony/voice**: Vapi handles the phone number, speech-to-text, text-to-speech, and runs
  the conversational LLM. We never touch that layer directly.
- **Backend** (`server.js`): Express app exposing two things:
  - `routes/patients.js` — the REST API required by the spec.
  - `routes/webhook.js` — the endpoint Vapi calls mid-conversation as a "tool" to save/look up data.
- **Shared logic** (`services/patientService.js`): both the REST routes and the Vapi webhook call
  into the same service functions, so there's exactly one code path for creating/updating/reading
  patients — no drift between what the voice agent does and what the API does.
- **Validation** (`middleware/validators.js`): runs server-side on every write regardless of
  entry point, per the spec's explicit requirement not to rely solely on the voice agent.
- **Database**: SQLite via `better-sqlite3`, single file (`patients.db`), WAL mode. Survives
  restarts. Soft-delete only (`deleted_at`), never hard-delete.
- **System prompt & tool schema**: see `VAPI_ASSISTANT_CONFIG.md` — this is the actual
  "personality and rules" layer and is the highest-leverage piece of the whole system.

## Tech stack & why

| Choice | Why |
|---|---|
| Vapi | Spec explicitly recommends it as the fastest path; abstracts STT/TTS/telephony so effort goes into prompt + integration quality. |
| Node.js + Express | Fast to stand up, huge ecosystem, easy to deploy free. |
| SQLite (better-sqlite3) | Zero setup, single file, synchronous API (simpler error handling than async drivers), survives restarts, plenty for this scale. Trade-off: not suited for high concurrent write load — would move to Postgres for production/multi-instance deploys. |
| Shared service layer | Avoids validation/business-logic drift between the REST API and the voice webhook — both are just callers of the same functions. |

## Setup

```bash
npm install
cp .env.example .env
npm start   # listens on :3000
```

Health check: `GET /health`

## REST API

All responses use `{ "data": ..., "error": ... }`.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/patients` | optional `?last_name=`, `?date_of_birth=`, `?phone_number=` |
| GET | `/patients/:id` | 404 if not found |
| POST | `/patients` | 201 on success, 422 on validation error, 500 on DB failure |
| PUT | `/patients/:id` | partial updates allowed |
| DELETE | `/patients/:id` | soft-delete (`deleted_at` set) |

## Voice agent

See `VAPI_ASSISTANT_CONFIG.md` for the full system prompt and tool JSON schemas, and
`VAPI_SETUP.md` for step-by-step Vapi dashboard setup. Two tools:

- `find_patient_by_phone` — called early in the call to detect returning callers.
- `save_patient` — called only after the caller confirms the read-back; handles both create
  and update (when `patient_id` + `confirm_update: true` are included).

## Edge cases handled

- **Invalid input** (bad DOB, short phone number, bad state/zip): backend validators reject
  with a specific, human-readable reason; the webhook passes that reason back to the agent so
  it can ask only for the broken field(s), not restart the whole intake.
- **DB write failure**: webhook never returns a bare 500 to Vapi (that produces an awkward
  silent/garbled response to the caller) — it always returns a `results` array with a
  caller-friendly message, and logs the real error server-side for debugging.
- **Duplicate caller** (bonus): if `save_patient` is called with a phone number that already
  has a non-deleted record, the backend returns `duplicate_found` instead of silently creating
  a second record; the agent is instructed to offer an update instead.
- **Caller wants to restart**: handled entirely in the system prompt — nothing is persisted
  until `save_patient` is explicitly called after confirmation, so a caller can back out at any
  point with zero DB impact.
- **Call drops mid-conversation**: also a natural no-op — no partial writes happen because we
  only ever write once, after confirmation.

## Known limitations / trade-offs

- SQLite is single-file/single-writer — fine here, would swap to Postgres for real concurrent load.
- No auth on the REST API (spec doesn't require it for this assessment); the webhook supports an
  optional shared-secret header (`VAPI_WEBHOOK_SECRET`) but it's off by default for fast testing.
- Dashboard UI (bonus) and automated tests (bonus) — see "Next steps" below if not completed in
  the 3-hour window.
- Multi-language support and appointment scheduling (bonus) not implemented — out of scope given
  the time budget; the core required system was prioritized first.

## Next steps (if more time were available)

- Simple dashboard page to browse/search patients in a browser.
- Automated integration tests for the API layer.
- Call transcript storage linked to patient_id.
- Multi-language support (prompt-level: detect "hablo español" and switch).
