# CodeLab decisions

| Decision | Reason |
| --- | --- |
| Ship the approved presentation sprint with Python, three exercise types and the complete admin, teacher and student flow. | The five-minute demo can show teacher approval, authoring, student work and intervention. |
| Use PostgreSQL for sessions, code drafts, predictions, jobs, hints and help requests. | The browser tests exercise persistence and authorization with the production API client. Test and demo data have separate databases. |
| Keep a simulated execution adapter with prerecorded outputs keyed by seeded exercise, source and input. | The owner will set up Judge0 Docker later. The simulation makes the queue and feedback demonstrable without executing student code. |
| Use SSE notifications with REST snapshots and a polling fallback. | The teacher monitor and student workspace can recover once the connection returns. Streams scope notifications to accessible labs. |
| Follow OpenAPI 1.0.1 at the workspace root. | The existing package defines wire shapes. The older model reference now includes the documented initial attempt kind. |
