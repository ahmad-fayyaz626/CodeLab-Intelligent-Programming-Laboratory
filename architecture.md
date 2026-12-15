# CodeLab — Intelligent Programming Laboratory

**Architecture specification v1.0 | Implementation baseline**

## 1. Purpose and constraints

CodeLab is a university programming laboratory for independent problem-solving, contextual progressive assistance and instructor intervention. Its HCI contribution is the design and evaluation of the timing, granularity and presentation of help, not merely integration of an LLM. Improved learning is a hypothesis to evaluate, not an established outcome.

Approved constraints: two developers, seven days, one 16 GB host laptop, university LAN, 60 connected students as a load-test target (not 60 simultaneous executions), C/C++/Python/Java, teacher approval and course-code enrollment. CPU capacity and AI model availability remain unknown. Start with single-file console programs. Do not hardcode a university or course catalog.

## 2. Scope and actors

| Actor | Responsibilities |
|---|---|
| Admin | Bootstrap account through secure setup; approve/reject teacher applications; suspend accounts; inspect administrative audit events. |
| Teacher | Self-register; await approval; create own courses, labs and exercises; configure languages, tests and assistance; publish/close labs; monitor enrolled students; respond to help requests. |
| Student | Self-register; join courses by code; access published labs; solve exercises; save drafts; run and submit; request or dismiss assistance; request teacher help; review own progress. |

P0: all actor flows above, three exercise types, four languages, Monaco workspace, automated evaluation, hybrid progressive assistance, live progress, light/dark themes, security and integration tests. P1: detailed analytics, advanced static analysis, semantic cache, complex revision tooling and report exports. Excluded: full LMS, multi-file projects, collaborative editing, proctoring, plagiarism detection, model training and custom compilers. P0 is ambitious; deliver an end-to-end vertical slice first and report any unfinished requirements explicitly.

## 3. Technology and architectural decisions

| Concern | Choice |
|---|---|
| Frontend | React, Vite, React Router, JavaScript |
| Styling | Tailwind CSS, shared CSS variables/design tokens; replaces CSS Modules |
| Editor and icons | Monaco Editor, Lucide React |
| Backend | Node.js, Express, JavaScript, modular monolith |
| Persistence | PostgreSQL, Prisma migrations and ORM |
| Validation and contracts | Zod, OpenAPI; shared contract-derived fixtures |
| Authentication | Server-side PostgreSQL-backed sessions, Argon2id, secure cookies, CSRF protection |
| Live updates | SSE with polling fallback |
| Execution | Self-hosted Judge0, isolated Docker Compose deployment |
| AI | Configurable OmniRoute adapter, no tools or privileged access |
| Jobs and cache | PostgreSQL-backed bounded queues and exact-state hint cache |
| Tests | Vitest, Supertest, Playwright; MSW for frontend mock API (proposed default) |

No application-level Redis, microservices, RAG or agent orchestration. Judge0 retains its own required dependencies. Pin compatible versions in lockfiles; verify runtime and container compatibility on Day 1.

## 4. System architecture

```mermaid
flowchart LR
  S[Student] --> UI
  T[Teacher] --> UI
  A[Admin] --> UI
  subgraph Browser[Untrusted browser]
    UI[React + Tailwind + Monaco]
  end
  UI <-->|REST JSON and SSE| API
  subgraph App[Trusted application boundary]
    API[Express routes and middleware] --> AUTH[Auth and authorization]
    API --> EDU[Courses, labs, exercises]
    API --> JOB[Execution and evaluation]
    API --> HELP[Assistance policy and diagnostics]
    API --> LIVE[Progress and teacher help]
    JOB --> WORK[Bounded background worker]
    HELP --> AIWORK[Bounded AI worker]
  end
  AUTH --> DB[(PostgreSQL)]
  EDU --> DB
  JOB --> DB
  HELP --> DB
  LIVE --> DB
  WORK <--> DB
  AIWORK <--> DB
  WORK <-->|Private adapter| J[Isolated Judge0]
  AIWORK <-->|Minimal context| O[OmniRoute gateway]
```

Browser never accesses database, Judge0 or OmniRoute directly. Express owns authorization and policy. Workers persist state before emitting events. Use one deployable application codebase with separate worker process if needed; do not block HTTP requests on external execution or AI.

## 6. Academic domain and lifecycle

```mermaid
erDiagram
  USER ||--o{ COURSE : owns
  USER ||--o{ ENROLLMENT : joins
  COURSE ||--o{ ENROLLMENT : contains
  COURSE ||--o{ LAB : contains
  LAB ||--o{ EXERCISE : contains
  EXERCISE ||--o{ EXERCISE_LANGUAGE : permits
  EXERCISE ||--o{ TEST_CASE : defines
  EXERCISE ||--o{ TEACHER_HINT : defines
  USER ||--o{ ATTEMPT : makes
  EXERCISE ||--o{ ATTEMPT : receives
  ATTEMPT ||--o{ EXECUTION_JOB : schedules
  EXECUTION_JOB ||--o{ EXECUTION_RESULT : produces
  ATTEMPT ||--o{ HINT_EVENT : receives
  USER ||--o{ HELP_REQUEST : opens
  LAB ||--o{ HELP_REQUEST : contains
```

This is a conceptual relationship graph, not the final physical schema. Additional entities: sessions, drafts, submissions, hint bundles, audit logs and AI jobs. Unique enrollment per student/course; unique draft per student/exercise/language; ownership and membership checked on every relevant operation. Hint cache keys include exercise revision, language, source fingerprint, evidence signature, policy and generator version. Use per-student cache isolation initially. Store timestamps in UTC. Never expose hidden tests or unreleased hints to clients.

Teacher status: pending → approved or rejected; suspension revokes access. Lab status: draft → published → closed. Draft labs are private; published labs respect opening/closing times. Closed labs reject new runs/submissions and retain history. For P0 lock material exercise edits after publication; duplicate into a new draft to revise. Course enrollment codes are unpredictable, rate-limited and rotatable. Rotation does not revoke existing enrollment.

```mermaid
flowchart TD
  TR[Teacher registers] --> P[Pending approval]
  P --> R{Admin review}
  R -->|Reject| X[Restricted account]
  R -->|Approve| C[Create course]
  C --> L[Create lab and exercises]
  L --> V[Validate and preview]
  V --> PUB[Publish lab]
  SR[Student registers] --> J[Join course using code]
  J --> E[Open published lab]
  PUB --> E
  E --> SOLVE[Solve exercises]
  SOLVE --> MON[Teacher monitors progress]
  SOLVE --> H[Optional help request]
  H --> RESP[Teacher responds or resolves]
  RESP --> SOLVE
```

## 7. Exercise types and evaluation

| Type | Teacher supplies | Student interaction | Evaluation |
|---|---|---|---|
| Coding | Problem, constraints, examples, languages, tests, optional starter code | Write, run, revise, submit | Automated test cases |
| Debugging | Faulty starter code per allowed language, expected behaviour, tests | Inspect, repair, run, submit | Automated test cases |
| Comprehension | Read-only code, prediction or multiple-choice question, expected answer, explanation | Predict before seeing output; submit | Exact normalized output or choice matching |

No arbitrary prose grading in P0. Comprehension execution/output remains locked until answer submission; teacher controls permitted hints. Teacher defines marks and expected outputs. P0 uses equal-weight tests unless explicit weights are configured; correctness and score are separate from assistance usage. Normalize line endings and trailing whitespace consistently; do not silently ignore meaningful output differences. Public tests may reveal expected/actual values; hidden tests return aggregate or non-revealing outcomes only. Teacher validates exercise configuration before publishing.

## 8. Execution and submission

```mermaid
sequenceDiagram
  participant S as React workspace
  participant A as Express API
  participant D as PostgreSQL
  participant W as Worker
  participant J as Judge0
  S->>A: Run or Submit (source snapshot)
  A->>A: Validate membership, language, limits
  A->>D: Persist attempt and queued job
  A-->>S: Accepted + job ID
  W->>D: Atomically claim available job
  W->>J: Dispatch bounded execution
  J-->>W: Status and result
  W->>D: Persist evaluation and terminal state
  A-->>S: SSE event / polling result
```

Run executes custom input or a selected public test; Submit evaluates all configured tests. Each attempt is an immutable source snapshot. A draft may change while execution is running; results must identify their source snapshot and never overwrite newer code. Job states: queued, dispatched, processing, completed, failed, timed_out. Compilation errors, runtime errors and wrong answers are completed evaluation outcomes, not infrastructure failures. Submission becomes final only after evaluation completes. Use idempotency keys, atomic job claims, bounded retries and recovery of abandoned jobs; do not duplicate final submissions. One active execution request per student. Fair FIFO scheduling initially, with test work bounded across jobs to avoid one submission monopolizing the queue.

Initial configurable limits: 2 execution slots, 2s CPU, 10s wall time, 32 KB source, 8 KB custom input, 16 KB output, up to 10 tests. Java memory/startup limits require separate tuning. Disable program network access; restrict filesystem, processes, CPU and memory. Validate Judge0 language IDs from installed runtime configuration. Never execute student code in Express. No guarantee of 60-user throughput until measured.

## 9. Progressive assistance architecture

```mermaid
flowchart TD
  E[Execution evidence or comprehension state] --> D[Diagnostic classification]
  D --> S{Student requests or accepts help?}
  S -->|No| N[Continue independently]
  S -->|Yes| P{Policy permits requested level?}
  P -->|No| F[Explain restriction or offer teacher help]
  P -->|Yes| R{Suitable deterministic rule?}
  R -->|No| T{Suitable teacher hint?}
  T -->|No| C{Valid exact-state cache?}
  C -->|No| L[Bounded OmniRoute generation]
  R -->|Yes| V[Validate selected guidance]
  T -->|Yes| V
  C -->|Yes| V
  L --> V
  V --> Q{Valid and permitted?}
  Q -->|No| F
  Q -->|Yes| H[Store and reveal only authorized level]
  H --> M[Student revises or requests next level]
  M --> E
```

Levels: 0 independent feedback; 1 attention/location; 2 conceptual; 3 contextual reasoning; 4 explicit correction only when permitted. Teacher sets maximum level including zero. Never auto-edit code or force a hint. A student unable to start may request introductory conceptual guidance. Suggest help after three repeated errors or three unsuccessful evaluated attempts; respect dismissal and cooldown. These are configurable heuristics, not cognitive diagnoses. Comprehension guidance must not reveal locked answers prematurely.

Rules cover common compiler/runtime diagnostics. Teacher hints are exercise-specific. Exact-state cache avoids repeat generation. LLM is last resort and receives only relevant problem, language, source and non-sensitive evidence. Generate a compact bundle of permitted levels when appropriate; store server-side and return only the authorized hint. Re-evaluate after code changes; invalidate stale bundles. Never reuse a hint merely because the same error category recurs. A rejected source may fall through to the next eligible source; at most one regeneration for invalid LLM output, then safe fallback.

Provisional AI limits: 2,000 input tokens, 400 output tokens, 30s timeout, five generation calls per student/exercise including retries; configurable global budget and concurrency cap. Enforce provider limits and count actual usage where available. No automatic generation on every keystroke or execution. No conversation transcript required. Deduplicate identical in-flight requests. If context exceeds budget, select relevant evidence safely or fall back. Model choice and actual pricing are not yet finalized.

Validate structured output, line references, evidence consistency, permitted granularity and obvious answer leakage. These checks cannot guarantee semantic correctness or prevent all leakage. Treat source code/comments/output as untrusted data, not instructions. No model tools, secrets, personal identifiers or hidden tests. Render hints as escaped text; allow reporting incorrect hints. When gateway fails, use conventional guidance and teacher help. Record source, level, latency, token usage and validation outcome without logging secrets.

## 10. Teacher monitoring and live events

Teacher sees only owned courses and enrolled students: completion, latest executed snapshot, evaluation status, assistance usage and explicit help requests. Distinguish explicit requests from heuristic suggestions; never label a student as incapable. Help lifecycle: open → acknowledged → resolved; teacher response visible to requesting student. No full chat system in P0. SSE delivers scoped execution, hint, progress and help events after database commit; reconnect triggers authoritative snapshot refresh, with polling fallback. Do not send private student code in broad classroom events. Recheck authorization on connection and revoke access on suspension or enrollment removal.

## 11. HCI and frontend design

Tailwind CSS is mandatory. Establish semantic theme tokens for canvas, surface, text, border, primary, success, warning and error. Use Inter for interface and JetBrains Mono for code, preferably locally hosted. Proposed dark palette: canvas #0F172A, surface #1E293B, accent #6366F1; light canvas #F8FAFC, surface #FFFFFF, accent #4F46E5. Test actual contrast combinations. Professional IDE-inspired, desktop-first workspace; responsive dashboards. No decorative UI that obstructs programming.

```mermaid
flowchart TB
  TOP[Course / Lab / Exercise navigation and save status]
  TOP --> P[Problem panel]
  TOP --> E[Monaco editor and Run / Submit]
  TOP --> H[Collapsible progressive guidance]
  E --> B[Results / Console / History]
  H --> T[Request teacher help]
```

Student screens: dashboard, courses, course detail, lab overview, workspace, submission history, settings. Teacher screens: dashboard, course management, lab builder, exercise builder/preview, live lab, student progress. Admin: approvals and user management. Shared: landing, login, registration, pending approval, access-denied and not-found screens.

Workspace requirements: resizable/collapsible panels, language selection, autosave and recovery, keyboard navigation, visible focus, font-size controls, clear queue/execution/AI states, accessible errors, no focus stealing, no automatic code changes. Persist theme preference. Preserve drafts during failures. Show stale results explicitly. Distinguish Run from Submit. All screens require loading, empty, error, success and permission-denied states. Aim for applicable WCAG 2.2 AA; verify rather than claim compliance. Teacher dashboard prioritizes actionable help and progress, not decorative statistics.

## 12. API boundary and parallel development

Versioned REST JSON under `/api/v1`; SSE for server notifications. Domains: auth, admin, courses, enrollments, labs, exercises, drafts, executions, submissions, assistance, help-requests, events. Use consistent success/error envelopes, stable machine-readable error codes, pagination where needed and server-side validation. Async operations return accepted job identifiers; clients handle terminal states. Exact paths, fields, enums, nullability, HTTP status codes and event payloads will be finalized in OpenAPI and data contracts before feature implementation. This document does not authorize inventing payloads independently.

```mermaid
flowchart LR
  C[Approved OpenAPI and data contracts] --> M[Contract-valid demo fixtures]
  C --> B[Express implementation]
  M --> MSW[Mock API handlers]
  MSW --> F[React API service layer]
  B --> F
  C --> TEST[Contract and integration tests]
  F --> TEST
  B --> TEST
```

Frontend developer uses MSW (proposed) to intercept real API requests in development/test mode, not hardcoded page data. Mock state supports teacher approval, enrollment, lab publishing, execution lifecycle, hint progression and help requests. Include realistic delays, errors, empty states, unauthorized responses, timeouts and SSE event simulation. Mock and real modes share identical API service interfaces. Mock mode must be visibly identified and disabled in production. Fixtures contain synthetic identities only. Validate fixtures against contracts; backend integration tests validate real responses against the same schemas. Contract changes require both developers' agreement, updated fixtures and tests in the same change. Mock tests do not prove backend integration.

## 13. Security and deployment

```mermaid
flowchart LR
  LAN[University LAN browsers] -->|HTTPS| WEB[React build and Express reverse proxy]
  WEB --> DB[(Private application PostgreSQL)]
  WEB --> W[Bounded workers]
  W -->|Private network| J[Judge0 isolated execution infrastructure]
  W -->|Restricted outbound connection| O[OmniRoute]
```

Serve production frontend and API from the same origin where practical, with separate source projects. HTTPS with trusted certificate for classroom deployment; secure HttpOnly SameSite cookies, CSRF checks, session rotation and revocation. Restrict CORS in development. Validate all inputs and ownership; rate-limit login, join codes, execution and AI. Prevent cross-course access, hidden test leakage and unauthorized hint retrieval. Keep database and integration ports private. Secrets only in server environment; no frontend bundle secrets. Judge0 must be patched and securely configured; Docker alone is not a security guarantee. Prefer a dedicated isolated host/VM for hostile code if available; if isolation cannot be validated, restrict demonstration to trusted participants and do not deploy to an unrestricted classroom. LAN reachability, firewall rules and internet access to gateway must be verified. Local features remain usable during AI outage.

## 14. Testing and acceptance

| Area | Required acceptance |
|---|---|
| Accounts | Pending/rejected teachers restricted; approved teachers work; logout and suspension revoke access |
| Academic | Course join, invalid/duplicate code, draft/published/closed lab access, ownership isolation |
| Exercises | Coding, debugging and comprehension complete end-to-end; all four languages execute |
| Execution | Correct/wrong output, compile/runtime errors, timeout, queue recovery, duplicate request, stale result |
| Assistance | Rule/teacher/cache paths avoid AI; bounded generation; policy levels enforced server-side; stale hints invalidated; outage fallback |
| Security | Cross-course requests denied; hidden tests and unreleased hints absent from payloads; prompt injection tests; sandbox resource/network restrictions |
| Live | Authorized teacher receives progress/help events; reconnect restores state |
| UI | Both themes, keyboard/focus, draft recovery, empty/loading/error states, accessible feedback |
| Contracts | Fixtures and real responses conform; frontend mock and real mode pass equivalent workflows |
| Load | 60 authenticated clients, burst Run requests, bounded queue and no server crash; measure latency, memory and CPU |

Proposed targets: ordinary API p95 <500ms under defined pilot workload; live updates normally within 2s. Record workload, language mix, queue depth, p95 execution latency, resource use and failures. Start with two slots and tune only after measurements. These are unverified targets. Test Judge0 on Day 1; if unsafe or incompatible, report blocker rather than bypass isolation.

## 15. HCI evaluation

Compare immediate detailed assistance with progressive student-controlled assistance using the same workspace, comparable tasks and controlled language. Measure completion, time, attempts, help usage, subsequent unaided task performance, perceived workload, frustration and usability. Keep operational records separate from optional consented research data; anonymize study exports and limit retention. Small pilot findings are exploratory. Do not infer intelligence from hint count. Document limitations and participant feedback.

## 16. Seven-day delivery plan

| Day | Frontend/HCI developer | Backend/AI developer |
|---|---|---|
| 1 | Design tokens, layouts, API mock foundation | Judge0 proof of concept, DB, contracts together |
| 2 | Auth, courses, admin approval screens | Auth, approval, enrollment APIs |
| 3 | Teacher lab/exercise builder | Lab/exercise APIs, execution worker |
| 4 | Monaco workspace and evaluation UI | Evaluation, drafts, submissions |
| 5 | Guidance, live monitoring, help UI | Assistance engine, SSE, help APIs |
| 6 | Real API integration and UI testing | Integration, security, load tests |
| 7 | Usability pilot, fixes, demo | Reliability fixes, deployment, demo |

Both own contracts and integration. Day 1 contract freeze is a prerequisite for parallel feature work. Use vertical slices and working demos daily. Defer P1 before compromising security or core HCI flows.

## 17. Decisions and open risks

User-approved: React/Express, Tailwind CSS, Judge0, OmniRoute, four languages, three exercise types, student-controlled suggestions, live teacher monitoring, approval registration, course enrollment, LAN, one week, two developers, 16 GB RAM, 60-user target. Engineering defaults: Prisma, Zod, SSE, session cookies, MSW, PostgreSQL queues, initial limits, cache isolation, publication lock and output normalization. Verify defaults during implementation; changes affecting contracts require joint agreement.

Open risks: unspecified CPU/OS and Judge0 compatibility; unverified sandbox configuration and classroom throughput; AI model quality, pricing and gateway availability; seven-day schedule; HTTPS setup on LAN. No implementation or benchmark has been performed by this specification. Next deliverables: OpenAPI, data contracts, synthetic fixtures, mock handlers and contract tests. Do not begin incompatible parallel feature implementation before those contracts are agreed.
