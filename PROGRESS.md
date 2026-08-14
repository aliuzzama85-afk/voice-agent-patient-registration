# Progress Log — Voice AI Patient Registration Agent

Purpose: if this session gets cut off, hand this file to another Claude (or read it
yourself) to know exactly what's done, what's left, and why decisions were made.

## Plan (in order)
1. [x] DB schema + migrations (SQLite) — `db/database.js`
2. [x] Server-side validators (independent of the voice agent) — `middleware/validators.js`
3. [x] Shared service layer — `services/patientService.js`
4. [x] REST API routes (`/patients` CRUD, per spec) — `routes/patients.js`
5. [x] Vapi webhook handler — `routes/webhook.js` (verified payload shape via web search: `message.type==="tool-calls"`, `message.toolCallList[]`, respond `{results:[{toolCallId, result}]}`)
6. [x] Server wiring + logging — `server.js`. Dashboard (bonus) SKIPPED to save time — see Next steps.
7. [x] System prompt + Vapi tool schema — `VAPI_ASSISTANT_CONFIG.md`
8. [x] README — `README.md`
9. [x] Local smoke test — passed: create (valid+invalid), webhook save_patient, duplicate detection, restart-persistence all verified via curl.
10. [ ] Deploy (Railway/Render) — **requires user's hosting account, Claude cannot do this**. `Procfile` ready.
11. [x] Vapi assistant configuration instructions — `VAPI_ASSISTANT_CONFIG.md` + `VAPI_SETUP.md`

## Key decisions & why
- **Stack**: Node.js + Express + better-sqlite3. SQLite chosen per spec's own suggestion
  ("simplicity") — zero setup, single file, survives restarts, fine for assessment scale.
- **Shared service layer** (`services/patientService.js`): both `routes/patients.js` (REST)
  and `routes/webhook.js` (Vapi tool calls) call into this same module. No duplicate DB logic,
  no drift between what the API validates and what the voice agent's tool call validates.
- **Validation** (`middleware/validators.js`): runs server-side on every write, regardless of
  whether the request came from the REST API or the Vapi webhook. Spec explicitly requires this
  ("do not rely solely on the voice agent for validation").
- **Soft delete**: `deleted_at` column, never hard-delete, per spec.
- **UUIDs** for patient_id, generated server-side.
- **Duplicate detection (bonus)**: implemented in the webhook handler — before creating, check
  for an existing non-deleted patient by phone_number; if found, tool returns a flag telling the
  agent to ask "would you like to update instead?" rather than silently creating a duplicate.
- **Logging**: every webhook tool call and every final save payload logged to stdout with
  timestamps (Railway/Render both capture stdout logs automatically — no extra log infra needed).

## What's NOT done by Claude (needs the human)
- Creating the actual Vapi account / phone number (user must do this — see VAPI_SETUP.md)
- Creating a hosting account (Railway/Render) and connecting the GitHub repo
- Pasting the system prompt + tool schema into the Vapi assistant config once the backend has a
  public URL (webhook needs to exist and be *live* before Vapi can call it)

## Status
Core system (steps 1-9, 11) is DONE and locally verified. Only remaining step is deploying to
a hosting provider (step 10) — needs the human to create a Railway/Render account, connect the
repo, set env vars from `.env.example`, and get the public URL. Then paste that URL into the
two Vapi tool configs (VAPI_ASSISTANT_CONFIG.md) and test with a real call.

Skipped due to time budget (all listed under README "Next steps"): dashboard UI, automated
tests, call transcript storage, multi-language, appointment scheduling.
