# CodeLab — Intelligent Programming Laboratory

The presentation build covers the admin, teacher and student workflows for a Python lab. The React frontend calls the Express API. Prisma stores accounts, sessions, courses, drafts and results in PostgreSQL.

## Read the contracts

Start with [architecture.md](architecture.md) for the original project design and [the presentation sprint](docs/sprints/01-presentation.md) for the implemented scope. [OpenAPI 1.0.1](openapi.yaml) defines the API wire format. The [data contracts](data-contracts.md), [model reference](data-model-reference.md) and [endpoint catalog](endpoint-catalog.md) explain the API in more detail. The shape examples in [schema-examples.json](schema-examples.json) are independent fixtures. The Prisma seed supplies the linked demo data.

## Run CodeLab locally

CodeLab's presentation application uses an Express API with a PostgreSQL database and a separate React frontend. It includes a seeded Python lab and local accounts for all three roles. Judge0 and the external AI gateway are deferred. The simulator has prerecorded outcomes for the seeded exercises. Prediction grading uses the actual database answer key.

Install Node.js 22, npm and PostgreSQL, then create two databases owned by a local application user. Name the test database with the suffix `_test`.

```bash
npm --prefix backend ci
npm --prefix frontend ci
cp backend/.env.example backend/.env
chmod 600 backend/.env
```

Set `DATABASE_URL` and `TEST_DATABASE_URL` in `backend/.env` for your own PostgreSQL instance. Set `CODELAB_DEMO_PASSWORD` there to a local password of at least 12 characters. Start with a dedicated local database, especially when enabling the demo account seed.

```bash
npm --prefix backend run db:migrate
npm --prefix backend run db:seed
npm --prefix backend start
```

In a second terminal, start the frontend and open `http://127.0.0.1:5173`.

```bash
VITE_CODELAB_DEMO=1 npm --prefix frontend run dev
```

## Five-minute presentation

Use separate browser profiles or a regular and private window so signing in as one role does not rotate the other role's session.

| Step | Demo interaction |
| --- | --- |
| 1 | Sign in as `admin@codelab.test` and open **Teacher approvals** and approve a pending applicant. Sam Abbas uses `applicant@codelab.test` and Noor Ahmed uses `applicant2@codelab.test`. Sign in as the applicant afterward to show the access change. |
| 2 | Sign in as `teacher@codelab.test`. Open **Programming Fundamentals** to show the code `PYTHON-DEMO`, then open **Python Foundations** to show enrolled students, Maya Chen’s progress and her help request. **Python Loop Practice** is a separate draft for the validation and publish demo. |
| 3 | Sign in as `student@codelab.test` and open **Trace the loop** in **Python Foundations**. Alex Rivera is already enrolled. To demonstrate joining, register a fresh student and enter `PYTHON-DEMO`. Predict `6` to reveal the stored explanation and see the score. |
| 4 | Open **Double the input**. Alex’s saved Monaco draft contains `n = int(input())` and `print(n)`. Enter those lines if using a fresh student. Select the public test and choose **Simulate run**. Reveal hints 1–3 in order, then send a help request. |
| 5 | Use the teacher monitor to acknowledge the request, write a reply and resolve it. Show the reply in the student window. |
| 6 | For a recognized passing demonstration, open **Fix the counter**, change `print(n - 1)` to `print(n + 1)` and choose **Simulate submission**. The score and monitor include simulated completion. |

All seeded accounts share the value of `CODELAB_DEMO_PASSWORD` in the local environment file. Running `npm --prefix backend run db:seed` adds missing sample records and preserves prior activity. Alex also has a resolved teacher reply in **Fix the counter**. Use a fresh student account when repeating the join and prediction steps.

## Verification commands

Prepare the isolated test database using the URL in `backend/.env` before running these commands. Reuse the configured demo password for the browser seed. The database commands below read `TEST_DATABASE_URL` from the environment file and set `DATABASE_URL` only for the invoked command.

```bash
cd backend
node --env-file=.env --input-type=module -e 'import { spawnSync } from "node:child_process"; const url = process.env.TEST_DATABASE_URL; if (!url || !new URL(url).pathname.endsWith("_test")) throw Error("Set a dedicated *_test database"); for (const script of ["db:migrate", "db:seed"]) { const run = spawnSync("npm", ["run", script], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } }); if (run.status !== 0) process.exit(run.status || 1); }'
cd ..
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm run test:e2e
```

On the Ubuntu 26.04 presentation host, Playwright's Chromium build for Ubuntu 24.04 can be selected by setting `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64` for the install and the test command.

## Connect a private Judge0 service

CodeLab's Python adapter uses the active Python 3 language reported by Judge0. First verify that the service can execute Python with network access disabled. Set `JUDGE0_URL` to its loopback address in `backend/.env` and set `JUDGE0_TOKEN` if the instance requires authentication. Restart the backend. `/api/v1/health` reports `executionAvailable: true` after the configured runner connects, and the student workspace switches to **Run code** and **Submit code**.

To use Judge0 in a private VM or on a separate execution host, forward the service to a loopback port. The adapter accepts loopback addresses and sends the token in a request header. If the execution service fails after CodeLab starts, the queued job fails without awarding or deducting marks. Leave both variables empty to use the presentation simulator.
