# Presentation sprint progress

The owner approved [Sprint 01](sprints/01-presentation.md). The demo and browser-test databases were migrated and seeded on PostgreSQL 18.7. The frontend and backend have independent npm lockfiles. The presentation uses synthetic accounts and local configuration. [Setup and five-minute walkthrough](../README.md)

| Check | Result |
| --- | --- |
| Schema and fixture audit | PASS. 77 unique operations, zero unresolved internal references and 113 validated fixtures. |
| Frontend draft tests | PASS. 3 passed, 0 failed, 0 skipped. |
| Backend API integration | PASS. The PostgreSQL-backed workflow covers auth, lab authoring, enrollment, predictions, draft conflicts, simulation jobs, hidden test redaction, guidance and help. |
| Chromium | PASS. 2 passed, 0 failed, 0 skipped. Multi-browser-context tests cover teacher approval, authoring and publication, grading, Monaco recovery, hint progression and cooldown, SSE, polling fallback and help resolution. |
| Rendered review | PASS for the reviewed screens. Desktop light teacher monitor and narrow dark student workspace inspected. Browser test exercised theme and keyboard sign-out. Full accessibility conformance was outside verification. |
| Production bundle | PASS. Vite reports the lazy-loaded Monaco chunk at approximately 2.31 MB uncompressed. |
| Judge0, OmniRoute and classroom capacity | Deferred in the approved sprint. |

The local simulator recognizes a fixed set of seeded samples. Newly authored tasks support queue and feedback demonstrations. Their arbitrary Python solutions require Judge0 for real grading. Local persistence restores unsent draft text in the same browser. Prediction explanations are restored in the submitting browser from its graded response.

The frontend npm audit found zero advisories. The backend npm audit, including with `--omit=dev`, reported four high-severity entries associated with the Prisma CLI dependency chain. npm recommends a breaking Prisma major upgrade. The Express API uses Prisma Client. The remaining audit findings are open for a follow-up upgrade and review.

Sprint review and owner acceptance are pending. The next proposed sprint is the private Judge0 integration and verification of resource and network isolation before enabling real Python grading.

Verification commands were `npm --prefix backend test`, `npm --prefix frontend test`, `npm --prefix frontend run build`, `npm --prefix frontend run test:e2e`, and `npm audit` for both packages. Playwright used the Ubuntu 24.04 Chromium build on Ubuntu 26.04. The demo frontend and its API proxy returned HTTP 200 on loopback.

## Presentation sample data

Seeded the local demo and isolated test databases with a second pending applicant, a teacher-owned draft lab, three enrollments, a graded prediction, an open help request, and a resolved reply and Monaco draft for Alex. A second run of the demo seed completed successfully. The live demo API confirmed the sample records. The backend workflow passed, and Chromium reported 3 passed, 0 failed, and 0 skipped, including the new seeded-account walkthrough.

## Judge0 connection retry

Added an optional loopback Judge0 adapter for Python. It discovers the language ID, sends bounded execution requests with networking disabled, compares outputs in CodeLab, and redacts hidden case results. The backend suite passed 4 tests, including 3 adapter tests using scripted Judge0 API responses. The frontend passed 3 unit tests and 3 Chromium tests in simulation mode. The production build passed with Vite’s existing Monaco bundle size warning.

The host kernel lacks the cgroup v1 memory controller required by Judge0 CE 1.13.1. QEMU runs from a workspace-local installation. The Ubuntu 22.04 image checksum passed, and the guest booted with the cgroup v1 memory controller mounted. Installing Docker and Judge0 in the guest is in progress. Real Python smoke testing and enabling Judge0 in the running presentation app are pending.
