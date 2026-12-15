# CodeLab — Data Contracts

> **Version 1.0 | Developer reference**  
> Companion to `openapi.yaml`. OpenAPI defines the exact request and response shapes; this document explains their meaning and behaviour.

## Quick navigation

| Section | Use it when working on |
|---|---|
| [1. Common conventions](#1-common-conventions) | Any API integration |
| [2. Security and errors](#2-security-and-errors) | Login, permissions, error UI |
| [3. Academic lifecycle](#3-academic-lifecycle) | Courses, labs, exercises |
| [4. Drafts, executions and submissions](#4-drafts-executions-and-submissions) | Monaco workspace and Judge0 |
| [5. Assistance](#5-assistance) | Progressive hints |
| [6. Help and events](#6-help-and-events) | Teacher dashboard and live updates |
| [7. Evolution and frontend integration](#7-evolution-and-frontend-integration) | MSW and compatibility |
| [8. Data model reference](data-model-reference.md) | Field names, types and required fields |

## 1. Common conventions

| Item | Rule |
|---|---|
| Base URL | `/api/v1` |
| Identifiers | Opaque UUID strings |
| Timestamps | UTC |
| Null | Explicit absence; omitted optional fields are not null |
| Requests | Reject unknown fields |
| Responses | Clients ignore unknown fields and handle unknown enum values gracefully |
| Database | Never serialize database rows directly |

## 2. Security and errors

### Session and access rules

- Session cookie codelab.sid is HttpOnly, Secure in HTTPS deployment, SameSite=Lax.
- Login rotates session; logout and suspension revoke it.
- Register does not log in automatically.
- Pending/rejected teachers can log in and access only auth endpoints; approved teachers can access owned resources.
- Students must be approved/active and enrolled.
- Admin cannot implicitly read student code.
- All unsafe requests require CSRF token obtained from /auth/csrf, except login/register which require strict Origin validation and rate limiting.
- Refresh CSRF after login.
- Use same-origin production deployment and explicit development origin allowlist.
- Return 404 for inaccessible private resource IDs, 403 for forbidden role or account state.
- Never trust client-supplied identity.

### HTTP error reference

| HTTP | Stable error codes (examples) |
|---|---|
| 400 | INVALID_REQUEST, INVALID_JSON |
| 401 | AUTH_REQUIRED, INVALID_CREDENTIALS |
| 403 | ROLE_FORBIDDEN, ACCOUNT_PENDING, ACCOUNT_REJECTED, ACCOUNT_SUSPENDED, CSRF_INVALID, ASSISTANCE_FORBIDDEN |
| 404 | RESOURCE_NOT_FOUND, DRAFT_NOT_FOUND |
| 409 | ALREADY_ENROLLED, EMAIL_EXISTS, LAB_LOCKED, LAB_NOT_OPEN, EXECUTION_ALREADY_ACTIVE, DRAFT_CONFLICT, STALE_ATTEMPT, INVALID_TRANSITION, IDEMPOTENCY_CONFLICT |
| 422 | VALIDATION_FAILED, INVALID_JOIN_CODE, INVALID_LANGUAGE, INVALID_EXERCISE, INVALID_HINT_LEVEL |
| 429 | RATE_LIMITED, AI_BUDGET_EXHAUSTED |
| 500 | INTERNAL_ERROR |
| 503 | EXECUTION_UNAVAILABLE, AI_UNAVAILABLE, QUEUE_FULL |

### Pagination and idempotency

- Return requestId for debugging, no stack traces. 429/503 may include Retry-After.
- Pagination defaults page=1/pageSize=20, max 100; total is scoped filtered count; deterministic ordering by createdAt descending then id, exercises by position then id.
- Idempotency keys scoped to user + operation; same key/body returns original result, different body returns 409.
- Retain at least 24h.
- POST actions without keys must enforce valid transitions.

## 3. Academic lifecycle

### Ownership and lifecycle

- Teacher owns courses, labs, exercises and private tests.
- Student sees only enrolled non-archived courses and published/closed labs; before opensAt, lab metadata only, exercise access denied.
- Closed labs allow history and read-only review, not new work.
- Archive closes active labs and prevents new joins.
- Rotate join code without removing enrollments.
- Removing enrollment revokes live access.
- Only draft labs/exercises can be deleted or materially edited; duplicate creates independent draft with copied tests, hints and answer keys, no attempts.
- Publish validates all exercises, languages, dates, tests, marks, comprehension answer keys and policy.
- No reopening in P0.
- Effective policy is exercise override or lab default, never exceeding lab maximum.
- Disabled mode implies maxLevel=0.
- Teacher approval is pending -> approved/rejected; suspension revokes sessions; reinstatement only for previously approved accounts.
- Admin cannot suspend last active admin.

### Exercise validation and scoring

- Coding/debugging require at least one allowed language and test, debugging requires faulty starter code for each language.
- Comprehension requires question and matching answer key, no execution before prediction; choices must have unique IDs and valid correctChoiceId.
- Student exercise response never includes answer key, hidden tests or teacher hints.
- Teacher accesses those through separate endpoints.
- Test weights positive; score = marks * passed weight / total weight, rounded to two decimals.
- Normalize CRLF and trailing whitespace consistently.
- Prediction exact normalized output or selected choice; return explanation after submission.
- P0 one evaluated prediction per student/exercise; repeat returns conflict except idempotent replay.

## 4. Drafts, executions and submissions

```mermaid
flowchart LR
 A[Queued] --> B[Processing]
 B --> C[Completed: evaluation outcome]
 B --> D[Failed: infrastructure]
 B --> E[Timed out: infrastructure]
```

### Draft recovery and execution rules

- Draft revision starts at 0 for nonexistent draft; GET returns 404, PUT with revision 0 creates revision 1.
- Subsequent PUT must match current revision and increments atomically.
- On conflict fetch current draft and offer recovery; never silently overwrite.
- Source/input byte limits enforced in UTF-8 even when schema character limits pass.
- Run accepts exactly one customInput or publicTestId; custom input has no correctness judgment (use accepted for successful execution, counts zero).
- Submit runs all tests; creates pending submission and immutable attempt atomically.
- Poll submission and attempt for results.
- Execution job status completed includes program failures; failed/timed_out indicate infrastructure failures.
- Submission status evaluated includes incorrect answers.
- Hidden test results expose only aggregate counts and generic diagnostic; stdout and publicResults never include hidden output or identifiers.
- Submit response does not include source; attempt endpoint provides authorized snapshot.
- Student can retrieve own attempts, teacher only enrolled students in owned course.
- One active run/submit per student; bounded queue, atomic claims, recover abandoned jobs, no duplicate final submissions.
- Results tied to attempt ID; UI must not overwrite changed drafts.

## 5. Assistance

```mermaid
flowchart LR
 A[Policy check] --> B[Rules]
 B -->|Insufficient| C[Teacher hint]
 C -->|Insufficient| D[Exact-state cache]
 D -->|Insufficient| E[Bounded AI]
```

### Eligibility, generation and safety

- GET assistance requires attemptId query parameter.
- Attempt must belong to student and exercise; only latest eligible evaluated snapshot is accepted.
- For unable-to-start or comprehension, backend may create an initial attempt via the endpoint described in OpenAPI (see initial attempt).
- Requested level must be next permitted level; immediate mode permits configured maximum on first request.
- Repeated same level returns existing hint, not another generation.
- Student dismissal sets cooldown; suggestions after three failures by default.
- Rule -> teacher hint -> exact-state cache -> bounded AI.
- Store only authorized hint in response; never return bundle or hidden reasoning.
- Cache isolated per student and keyed by revision, code/evidence, policy and generator version.
- Invalidate on relevant code change; frontend compares draft to snapshot before displaying.
- Server cannot observe unsaved local edits.
- AI jobs use same async pattern even for immediate rule hits (completed response allowed).
- Failure falls back to safe guidance or teacher help.
- Max 2000 input/400 output tokens, five generations per exercise by default, one retry within budget, 30s timeout.
- No secrets, identifiers or hidden tests in prompts.
- Output checks reduce but cannot eliminate semantic errors or solution leakage.
- Report hint by own revealed hint ID.

## 6. Help and events

### Help requests and live updates

- Help request belongs to student, lab and exercise; one open/acknowledged request per student/exercise.
- Teacher transitions open -> acknowledged -> resolved, or open -> resolved; optional response visible only to requesting student.
- Progress counts distinct correctly completed exercises; latestAttemptId may be null.
- SSE GET /events accepts optional labId; authenticated scope only.
- Wire format `id: <opaque>` then `event: <type>` then `data: <Event JSON>` then blank line.
- Event is an invalidation signal, not authoritative state.
- Fetch corresponding resource after event; progress events refresh lab progress.
- Reconnect refresh snapshots; no replay guarantee.
- Heartbeat comment every 15s; polling fallback every 3s while jobs active, slower otherwise.
- Access revocation closes stream; reauthorize every event.
- Never broadcast code, hints or private answers.

## 7. Evolution and frontend integration

### Compatibility and developer workflow

- OpenAPI is source of truth.
- Add optional fields and new endpoints within v1; do not rename/remove fields, change nullability or semantics, or add required request fields.
- New enum values require consumer fallback and coordinated release.
- Breaking changes go to v2 with migration window.
- Both developers review contract changes, update fixtures and tests in same commit.
- Generate client types if desired even though application uses JavaScript.
- Zod request validators must match OpenAPI; response conformance tests use JSON Schema 2020-12.
- API service layer handles credentials, CSRF, errors, pagination and SSE; pages never import fixtures directly.
- MSW intercepts same paths in mock mode; production must disable it.
- No fake success when real backend fails.

## 8. Data model reference

See [data-model-reference.md](data-model-reference.md) for all 61 schema field tables. Keep `openapi.yaml` as the authoritative machine-readable contract.
