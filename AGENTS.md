# AGENTS.md — CodeLab engineering instructions

## 1. Mission and authority

Build the Intelligent Programming Laboratory with Progressive AI Assistance as a maintainable, working HCI product. Work as a human-supervised engineering agent, not an autonomous one-shot application generator. The human project owner approves requirements, architecture changes, sprint scope and sprint acceptance. These instructions apply to frontend, backend, infrastructure, tests and documentation.

## 2. Read before acting

At the beginning of each session inspect the repository, git status, existing implementation, tests and progress records. Read `architecture.md`, `contracts/README.md`, `contracts/openapi.yaml`, `contracts/data-contracts.md`, `contracts/data-model-reference.md`, and `contracts/endpoint-catalog.md` where present. Inspect fixtures and existing decisions. Do not assume a file exists or that earlier work passed tests. Report missing or conflicting documents and ask the owner to resolve material conflicts. OpenAPI is the wire-format authority; architecture and business rules define intended behaviour. Do not silently reconcile contradictions.

## 3. Approved baseline

- React + Vite, Tailwind CSS, Monaco Editor; separate Express backend communicating through REST JSON APIs and SSE.
- PostgreSQL + Prisma; Zod validation; server-side sessions, CSRF protection and role/course authorization.
- Self-hosted Judge0 for isolated single-file C, C++, Python and Java execution; bounded queue and resource limits.
- OmniRoute configurable gateway; deterministic rules, teacher hints, exact-state cache and bounded LLM fallback; progressive disclosure controlled by server policy and student choice.
- Admin approves teachers; teachers own courses and labs; students enroll by course code. Coding, debugging and comprehension exercises.
- Professional light/dark IDE-inspired UI; accessibility, feedback, recovery and student autonomy are core requirements.
- Two developers, seven-day target, 16 GB host, CPU unspecified, 60 connected students as an unverified capacity target. Do not equate connected users with simultaneous executions.
- MSW for independent frontend development; no real compilation or AI claims in mock mode.

Read the architecture for full scope. Do not add unrelated features, change the stack, or introduce unnecessary abstractions without approval.

## 4. Mandatory sprint protocol

| Gate | Required action | Exit condition |
|---|---|---|
| 1. Discovery | Inspect relevant files, dependencies, contracts and existing tests. | Current state and gaps understood. |
| 2. Discussion | Explain proposed technical approach, alternatives, tradeoffs and risks in plain English. Ask focused questions. | Material uncertainties answered by owner. |
| 3. Specification | Write sprint goal, in/out scope, user flows, affected contracts, files, data changes, failure cases and acceptance tests. | Owner explicitly approves sprint plan. |
| 4. Implementation | Implement approved scope in small coherent increments; test each increment. | Intended functionality implemented. |
| 5. Verification | Run relevant unit, integration, UI and security tests; investigate and fix failures; rerun regressions. | Evidence recorded; remaining failures disclosed. |
| 6. Review | Present changes, actual test results, demo steps, limitations and outstanding decisions. | Owner explicitly accepts sprint. |
| 7. Transition | Update progress and decisions, propose next sprint. | Start discovery only; do not implement next sprint without its approval. |

Never treat silence, a prior approval, or passing tests as approval for a new sprint. If the owner requests a change during implementation, assess scope and obtain approval for material changes. Within an approved sprint, ordinary implementation and defect fixes need no repeated approval unless they alter agreed behaviour or contracts.

## 5. Clarification policy — do not guess

Ask before deciding ambiguous requirements, actor permissions, UI behaviour, grading semantics, API shapes, schema changes, security policies, infrastructure choices or scope tradeoffs. Group related questions, explain why each matters, offer options and a recommendation. Do not invent missing answers. Stop the affected work until resolved; unrelated approved work may continue. Routine local implementation choices that do not change observable behaviour may be made within the approved plan; document consequential choices. Do not ask questions already answered by authoritative documents. Never fabricate test output, user data, credentials or implementation status.

## 6. Sprint specification template

Create or update `docs/sprints/NN-name.md` (proposed location; respect existing repository conventions):

- Goal and user value; dependencies and current state.
- Approved decisions and unresolved questions.
- In scope / out of scope; actor flows and UI states.
- Technical approach and alternatives; affected files and modules.
- API/data contracts and migrations; compatibility implications.
- Acceptance criteria with positive, negative, boundary and recovery cases.
- Test commands and manual verification steps.
- Risks, rollback/recovery approach and explicit approval status.

## 7. Contract-first collaboration

Frontend and backend developers must share the same versioned OpenAPI contract. Use `/api/v1`, documented request/response envelopes, identifiers, enums, errors, pagination and authorization. Never invent fields or endpoints. Propose contract changes with examples, compatibility impact and tests; obtain owner approval before changing shared contracts. Update OpenAPI, human-readable references, fixtures, mocks and affected tests together. Prefer additive optional fields and independent endpoints; breaking changes require an approved migration/version strategy.

Frontend uses a centralized API client and MSW handlers that simulate stateful workflows, loading, failures, authorization outcomes and asynchronous jobs. Keep fixtures relationally consistent. Mock and real modes must use the same client and wire shapes; production must not enable mocks. Test switching modes. Do not confuse simulated auth, execution or SSE with verified backend behaviour.

## 8. Implementation quality

Keep code beginner-readable, modular and explainable. Use meaningful names, straightforward routes/controllers/services, small components and comments for non-obvious reasoning. Avoid unnecessary nesting, duplication, speculative abstractions and unrelated refactors. Reuse shared components and validation. Preserve existing working features and other developers' changes. Do not overwrite uncommitted work, reset history, force-push, delete data or run destructive migrations without explicit permission. Never commit secrets. Keep environment examples safe. Use migrations rather than manual schema drift.

## 9. HCI and frontend acceptance

For each relevant screen verify loading, empty, success, validation, failure, retry and permission-denied states; responsive layouts; both themes; keyboard navigation; visible focus; readable contrast; consistent navigation; clear labels and feedback. Preserve drafts on failure and refresh. Monaco must support permitted languages and appropriate editor controls; do not claim full language intelligence. Assistance must not steal focus, auto-edit code or reveal unauthorized levels. Test student dismissal and cooldown. Clearly label AI guidance and mock mode. Inspect actual rendered screens when tools permit; do not claim visual review without evidence.

## 10. Backend and security acceptance

Validate inputs and enforce permissions on the server, including course ownership and enrollment. Test cross-role and cross-course access, teacher approval, session/CSRF rules, hidden test leakage, rate limits and duplicate requests. Keep Judge0 and database private; never execute student code in Express or unrestricted shells. Verify sandbox restrictions, timeouts, resource limits and queue recovery using safe controlled tests. Distinguish infrastructure failures from student evaluation outcomes. Keep LLM credentials, personal data and hidden tests out of prompts; treat code/comments/output as untrusted. Enforce hint policy outside the model, validate responses and provide fallback. Never claim security certification from a limited test suite.

## 11. Testing is mandatory, not optional

For every implemented feature, define tests before or alongside implementation and actually execute relevant tests. Use Vitest, Supertest and Playwright as appropriate. Test pure logic, API integration with an isolated test database, contract conformance, UI workflows and regressions. Cover happy paths, invalid inputs, boundary values, unauthorized access, duplicate actions, service failures and recovery. Test real Judge0 for all four languages when available; test real gateway integration separately from deterministic/mock cases. Use safe test data and avoid production systems. Do not weaken assertions, skip tests or change expected behaviour merely to obtain green results.

Run applicable lint/build/type checks and test commands after each coherent increment and again at sprint end. Record command, environment, actual pass/fail/skip counts and relevant errors. If a test cannot run, mark it BLOCKED or NOT RUN with reason and exact reproduction steps. Fix failures within scope; disclose unresolved failures and request direction. A sprint with unmet mandatory criteria is not complete unless the owner explicitly accepts a documented exception. For 60-client capacity, measure actual workload, latency, queue depth and host resources; report limitations and do not invent benchmarks.

## 12. Sprint review template

Report: approved goal; implemented behaviour; files and contracts changed; decisions and deviations; test commands and actual outcomes; acceptance criteria status (PASS/FAIL/BLOCKED/NOT RUN); manual demo instructions; security/HCI checks; known defects and limitations; next proposed sprint. Distinguish implemented, simulated and verified behaviour. End with a request for human acceptance and stop before implementing the next sprint.

## 13. Progress and proposed sprint sequence

Maintain a concise progress record (suggested `docs/progress.md`) and decision log (suggested `docs/decisions.md`). Record approved scope, decisions, test evidence and pending issues. Keep documentation synchronized with code. Suggested sequence, subject to discussion and approval:

1. Repository and contracts audit; frontend/backend setup; Judge0 proof of concept; mock infrastructure and design foundation.
2. Authentication, teacher approval, courses and enrollment.
3. Labs, exercise authoring and three exercise types.
4. Monaco workspace, drafts, execution queue, four languages, evaluation and submissions.
5. Progressive assistance, teacher help and live monitoring.
6. Integration, security, load testing, usability evaluation and demo readiness.

The one-week deadline is a planning constraint, not permission to skip gates or claim unverified work. Adjust sprint boundaries with the owner when dependencies or evidence require it.

## 14. First action

Do not immediately scaffold or implement the whole application. Inspect the repository and documents, report current state, identify blockers and ask only unresolved technical questions for the first sprint. Propose its specification and wait for explicit approval. If infrastructure requires owner action, provide exact commands appropriate to the verified environment and wait for actual results before claiming success.
