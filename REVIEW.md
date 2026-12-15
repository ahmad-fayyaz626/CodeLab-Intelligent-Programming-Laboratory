# CodeLab API audit — 1.0.1

## Findings and corrections

- Login was not missing its request body: it appeared after responses and referenced Login. Moved request bodies before responses throughout. Removed redundant empty parameter arrays and empty required arrays where applicable. Kept public `security: []` intentionally.
- Retained all 77 method/path pairs, operation IDs, original HTTP status sets and 61 original schema names. Added reusable page and success-envelope schemas (113 total). Wire envelope remains `{success, data}`.
- Removed YAML anchors; consolidated repeated CSRF, idempotency and pagination parameters into components. Shared errors now have status-specific descriptions. Kept broad original status coverage; not every listed status is reachable for every endpoint.
- Fixed response page/pageSize minimum to 1, pageSize maximum to 100. Total remains nonnegative.
- Initial attempt now has kind `initial`; request must have both language/code strings or both null. The latter is for comprehension; server must enforce exercise-specific rules. Existing run/submit/prediction kinds remain.
- Assistance nextLevel restricted to 1–4 or null. Disabled policy requires maxLevel zero. Empty profile patch disallowed. Password fields have bounded lengths and write-only metadata.
- Clarified session cookie, login/register Origin protection, CSRF refresh, private content boundaries, hidden test redaction, idempotency, and SSE reconnect semantics. These are implementation requirements, not security enforcement by YAML.

## Verification performed

Python PyYAML round-trip; every internal reference resolves; 77 unique operation IDs; all path parameters declared and required; no duplicate parameters; authenticated mutation CSRF coverage; all original request-body presence and response status sets preserved; all 113 schema definitions pass JSON Schema Draft 2020-12 schema checks; all 113 example objects pass validation with format checking.

## Remaining work / decisions for sprint review

- Full independent OpenAPI 3.1 validator and Swagger rendering not run (validator unavailable locally). Run a dedicated OpenAPI lint tool before implementation. Runtime Express/MSW contract tests not run.
- `initial` is a new enum value; clients must handle it. Added stricter request constraints above; approve these before adopting the revised baseline. Other cross-resource requirements (ownership, scoring, lab lifecycle, policy override, byte limits) require backend validation.
- Response objects intentionally permit additive fields for compatibility; backend must explicitly select safe fields and test negative leakage cases. Schema validation alone does not guarantee no private data escapes.
- Fixture examples remain independent structural examples, not a relational mock database.
- Replace old `contracts/openapi.yaml` and `contracts/fixtures/schema-examples.json` together. Update generated model reference and endpoint catalog during contract acceptance. Existing data-contracts.md remains normative, with the initial attempt clarification in this review.
