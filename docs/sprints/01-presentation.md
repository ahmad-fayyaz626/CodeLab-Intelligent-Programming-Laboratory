# Sprint 01 — CodeLab presentation build

**Status:** Owner approved implementation. Sprint acceptance follows verification.

## Goal and current state

Deliver a local presentation in which an admin approves a teacher, the teacher publishes a Python lab, a student joins and works through three exercise types, and the teacher sees progress and responds to a request for help. Demonstrate how a student can choose when to reveal the next hint. The user has requested that Judge0 Docker setup follow the application build.

The workspace contains architecture and API documents, with no application, tests, progress record, or usable Git metadata. The contract package is currently at the workspace root. OpenAPI 1.0.1 has 77 operations with unique IDs and resolving internal references. All 113 JSON Schemas and 113 fixture examples passed Draft 2020-12 checks with format validation. The fixtures illustrate individual shapes. A relational demo seed is required. Full OpenAPI validation and runtime tests have yet to run.

Node.js 22.22.1, npm 9.2.0, PostgreSQL 18.7 and Docker 29.1.3 are installed. The system PostgreSQL cluster is stopped. Use a separate local development database and isolated test database. A user-owned cluster bound to loopback can keep the demo independent of system service configuration, subject to a successful startup and connection check. Package downloads and browser availability still need verification.

## Scope and user flows

| Actor | Presentation flow |
| --- | --- |
| Admin | Sign in and approve or reject a pending teacher. Verify the teacher's access changes. |
| Teacher | Create a course and view its join code. Create a draft lab, configure Python exercises, tests, prediction answer and hints, then validate and publish. Include a seeded lab for a short presentation. |
| Student | Register or sign in, enroll with a course code, open the published lab, and switch between the problem, Monaco editor, results and guidance. |
| Student | Predict the result of a read-only Python example. Persist and grade the prediction against the PostgreSQL answer key and reveal the explanation after submission. |
| Student | Edit coding and debugging exercises, recover autosaved drafts, and queue Run or Submit. Show the simulated execution label on actions, results and teacher progress. |
| Student | Request guidance one level at a time within the policy, dismiss guidance, and request teacher help. |
| Teacher | See enrolled students' progress and acknowledge or resolve help requests with a response. Update the open dashboards via scoped SSE with polling fallback. |

Use a local-only demo seed for the login shortcuts. Use deterministic rules, teacher hints and isolated exact-state caching for assistance. The worker will return documented demonstration outcomes for selected samples without invoking Python or starting a subprocess. Coding/debugging results and any completion they generate are simulated. Comprehension scoring is real. If live updates disconnect, refresh the authoritative data and use the REST polling fallback.

Defer Judge0/Docker setup, real execution, C/C++/Java support, external OmniRoute calls, a standalone MSW frontend mode, expanded administration and lifecycle screens, advanced analytics, classroom deployment and the 60-client capacity test. Keep the worker behind an adapter so the Judge0 integration can be tested separately. The tradeoff is that the demo exercises the execution workflow, while arbitrary-code correctness requires the real runner. Use the actual API with seeded data for the presentation and browser tests.

## Design, contracts and data

- `frontend/` owns the React/Vite and Tailwind UI, Monaco, a shared `/api/v1` client, role navigation, draft recovery and live views. Provide light and dark themes, keyboard access, visible focus and clear loading, empty, success, validation, error and recovery states.
- `backend/` owns Express routes, Zod validation, Argon2id, PostgreSQL-backed sessions, CSRF and Origin checks, role and resource authorization, policies and job processing. Prisma migrations and seed data live with the backend. Browser and service communicate through the documented envelopes.
- Use the existing OpenAPI paths for auth, teacher approvals, courses, enrollment, labs, exercise authoring, drafts, runs, submissions, attempts, predictions, assistance, help, progress and events. Adopt OpenAPI 1.0.1 as the wire baseline, including `Attempt.kind: initial`. The older model reference omits that enum member, so synchronize the reference after approval. No new endpoint or breaking wire change is proposed.
- Persist users, sessions, courses, enrollments, labs, exercises, private tests and answer keys, drafts, attempt snapshots, jobs, submissions, hint/cache records and help requests. Keep enrollment uniqueness, draft revision checks, idempotency and job claims atomic. Use synthetic identities and secrets supplied through local configuration.
- Keep the contracts at their current paths for this sprint. For recovery, keep the existing source files intact and use disposable demo and test data. Keep Git initialization separate from the application build since `.git` is inaccessible for writes in this session.

## Acceptance and verification

| Area | Confirm with an isolated database and browser |
| --- | --- |
| Accounts and permissions | Register and sign in for each role. Pending/rejected access is restricted. Approval works. Logout revokes the session. Reject missing CSRF, invalid Origin, repeated invalid logins, cross-role and cross-course requests. |
| Courses and authoring | Create a course and lab. Reject invalid and duplicate joins, private draft access, incomplete publication and forbidden edits after publication. Open the published lab as an enrolled student. |
| Comprehension | Correct and wrong answers use persisted expected values. Verify response redaction before submission, response after submission, and idempotent retry. |
| Editor and queue | Save and reload, recover from revision conflict and handle failed saves. Verify immutable snapshots, UTF-8 size limits, queued and terminal states, duplicate protection, infrastructure failure and recovery, and hidden test redaction. Confirm that simulation labels remain visible. |
| Assistance | Step through permitted levels, block skipping and requests above the cap, replay an existing hint, invalidate stale snapshots, and verify dismissal and cooldown. |
| Monitoring | Open, acknowledge and resolve a help request. See updates in two browser contexts, including after reconnect or polling fallback. Reject access from other courses. |
| UI | Exercise both themes and keyboard flows, review rendered desktop and narrow layouts, check loading and recovery, and preserve code when services fail. |

Run `npm --prefix backend test`, `npm --prefix frontend test`, `npm --prefix frontend run build`, and `npm --prefix frontend run test:e2e` after the scripts exist. Validate runtime API samples against the OpenAPI schemas. Record actual results and blocked checks in the sprint review. Walk through the demo with separate admin, teacher and student browser contexts to confirm the experience.
