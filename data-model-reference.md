# CodeLab — Data model reference


The following tables are generated from the existing OpenAPI schemas. **Required** means the property must be present; it does not mean non-null. See OpenAPI for full constraints and conditional rules.

### `Error`

| Field | Type / allowed values | Required |
|---|---|---|
| `success` | object | Yes |
| `error` | object | Yes |

### `Ack`

| Field | Type / allowed values | Required |
|---|---|---|
| `message` | string | Yes |

### `Csrf`

| Field | Type / allowed values | Required |
|---|---|---|
| `csrfToken` | string | Yes |

### `User`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `name` | string | Yes |
| `email` | string | Yes |
| `role` | string: admin, teacher, student | Yes |
| `status` | string: pending, approved, rejected, suspended | Yes |
| `createdAt` | string | Yes |

### `StudentSummary`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `name` | string | Yes |

### `Register`

| Field | Type / allowed values | Required |
|---|---|---|
| `name` | string | Yes |
| `email` | string | Yes |
| `password` | string | Yes |
| `role` | string: teacher, student | Yes |

### `Login`

| Field | Type / allowed values | Required |
|---|---|---|
| `email` | string | Yes |
| `password` | string | Yes |

### `ProfilePatch`

| Field | Type / allowed values | Required |
|---|---|---|
| `name` | string | No |

### `PasswordChange`

| Field | Type / allowed values | Required |
|---|---|---|
| `currentPassword` | string | Yes |
| `newPassword` | string | Yes |

### `Preferences`

| Field | Type / allowed values | Required |
|---|---|---|
| `theme` | string: light, dark, system | Yes |
| `editorFontSize` | integer | Yes |

### `Approval`

| Field | Type / allowed values | Required |
|---|---|---|
| `decision` | string: approved, rejected | Yes |
| `reason` | string | No |

### `AccountStatus`

| Field | Type / allowed values | Required |
|---|---|---|
| `status` | string: approved, suspended | Yes |

### `CourseWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `title` | string | Yes |
| `description` | string | Yes |

### `Course`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `teacherId` | string | Yes |
| `title` | string | Yes |
| `description` | string | Yes |
| `archived` | boolean | Yes |
| `createdAt` | string | Yes |

### `Join`

| Field | Type / allowed values | Required |
|---|---|---|
| `code` | string | Yes |

### `JoinCode`

| Field | Type / allowed values | Required |
|---|---|---|
| `code` | string | Yes |

### `Enrollment`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `courseId` | string | Yes |
| `student` | StudentSummary | Yes |
| `joinedAt` | string | Yes |

### `Policy`

| Field | Type / allowed values | Required |
|---|---|---|
| `maxLevel` | integer | Yes |
| `mode` | string: progressive, immediate, disabled | Yes |
| `suggestAfterFailures` | integer | Yes |
| `maxGenerations` | integer | Yes |

### `LabWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `title` | string | Yes |
| `instructions` | string | Yes |
| `learningObjectives` | string[] | Yes |
| `opensAt` | string / null | Yes |
| `closesAt` | string / null | Yes |
| `policy` | Policy | Yes |

### `Lab`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `courseId` | string | Yes |
| `title` | string | Yes |
| `instructions` | string | Yes |
| `learningObjectives` | string[] | Yes |
| `opensAt` | string / null | Yes |
| `closesAt` | string / null | Yes |
| `policy` | Policy | Yes |
| `status` | string: draft, published, closed | Yes |
| `createdAt` | string | Yes |

### `Language`

| Field | Type / allowed values | Required |
|---|---|---|
| `key` | string: c, cpp, python, java | Yes |
| `label` | string | Yes |
| `version` | string | Yes |
| `available` | boolean | Yes |

### `LanguageConfig`

| Field | Type / allowed values | Required |
|---|---|---|
| `language` | string: c, cpp, python, java | Yes |
| `starterCode` | string | Yes |

### `Choice`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `text` | string | Yes |

### `Example`

| Field | Type / allowed values | Required |
|---|---|---|
| `input` | string | Yes |
| `output` | string | Yes |

### `Question`

| Field | Type / allowed values | Required |
|---|---|---|
| `kind` | string: output, choice | Yes |
| `prompt` | string | Yes |
| `code` | string | Yes |
| `language` | string: c, cpp, python, java | Yes |
| `choices` | Choice[] | Yes |

### `AnswerKey`

| Field | Type / allowed values | Required |
|---|---|---|
| `expectedOutput` | string / null | Yes |
| `correctChoiceId` | string / null | Yes |
| `explanation` | string | Yes |

### `ExerciseWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `title` | string | Yes |
| `description` | string | Yes |
| `type` | string: coding, debugging, comprehension | Yes |
| `position` | integer | Yes |
| `marks` | integer | Yes |
| `languages` | LanguageConfig[] | Yes |
| `examples` | Example[] | Yes |
| `policy` | Policy / null | Yes |
| `question` | Question / null | Yes |

### `Exercise`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `labId` | string | Yes |
| `revision` | integer | Yes |
| `title` | string | Yes |
| `description` | string | Yes |
| `type` | string: coding, debugging, comprehension | Yes |
| `position` | integer | Yes |
| `marks` | integer | Yes |
| `languages` | LanguageConfig[] | Yes |
| `examples` | Example[] | Yes |
| `policy` | Policy / null | Yes |
| `question` | Question / null | Yes |

### `TestWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `input` | string | Yes |
| `expectedOutput` | string | Yes |
| `visibility` | string: public, hidden | Yes |
| `weight` | number | Yes |

### `TestCase`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `input` | string | Yes |
| `expectedOutput` | string | Yes |
| `visibility` | string: public, hidden | Yes |
| `weight` | number | Yes |

### `PublicTest`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `input` | string | Yes |
| `expectedOutput` | string | Yes |

### `TeacherHintWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `level` | integer | Yes |
| `text` | string | Yes |
| `diagnosticCode` | string / null | Yes |

### `TeacherHint`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `level` | integer | Yes |
| `text` | string | Yes |
| `diagnosticCode` | string / null | Yes |

### `ValidationReport`

| Field | Type / allowed values | Required |
|---|---|---|
| `valid` | boolean | Yes |
| `issues` | string[] | Yes |

### `DraftWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `sourceCode` | string | Yes |
| `revision` | integer | Yes |

### `Draft`

| Field | Type / allowed values | Required |
|---|---|---|
| `exerciseId` | string | Yes |
| `language` | string: c, cpp, python, java | Yes |
| `sourceCode` | string | Yes |
| `revision` | integer | Yes |
| `updatedAt` | string | Yes |

### `RunRequest`

| Field | Type / allowed values | Required |
|---|---|---|
| `exerciseId` | string | Yes |
| `language` | string: c, cpp, python, java | Yes |
| `sourceCode` | string | Yes |
| `customInput` | string | No |
| `publicTestId` | string | No |

### `SubmitRequest`

| Field | Type / allowed values | Required |
|---|---|---|
| `exerciseId` | string | Yes |
| `language` | string: c, cpp, python, java | Yes |
| `sourceCode` | string | Yes |

### `Prediction`

| Field | Type / allowed values | Required |
|---|---|---|
| `output` | string | No |
| `choiceId` | string | No |

### `Job`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `attemptId` | string | Yes |
| `status` | string: queued, dispatched, processing, completed, failed, timed_out | Yes |
| `createdAt` | string | Yes |
| `updatedAt` | string | Yes |
| `failureCode` | string / null | Yes |

### `TestResult`

| Field | Type / allowed values | Required |
|---|---|---|
| `testId` | string | Yes |
| `passed` | boolean | Yes |
| `input` | string | No |
| `expectedOutput` | string | No |
| `actualOutput` | string | No |

### `Evaluation`

| Field | Type / allowed values | Required |
|---|---|---|
| `outcome` | string: accepted, wrong_answer, compile_error, runtime_error, time_limit, memory_limit, output_limit | Yes |
| `passedTests` | integer | Yes |
| `totalTests` | integer | Yes |
| `stdout` | string | Yes |
| `diagnostic` | string / null | Yes |
| `publicResults` | TestResult[] | Yes |
| `durationMs` | integer | Yes |

### `Attempt`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `exerciseId` | string | Yes |
| `studentId` | string | Yes |
| `language` | string: c, cpp, python, java / null | Yes |
| `sourceCode` | string / null | Yes |
| `kind` | string: run, submit, prediction, initial | Yes |
| `createdAt` | string | Yes |
| `evaluation` | Evaluation / null | Yes |

### `Execution`

| Field | Type / allowed values | Required |
|---|---|---|
| `job` | Job | Yes |
| `attempt` | Attempt | Yes |

### `Submission`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `attemptId` | string | Yes |
| `exerciseId` | string | Yes |
| `status` | string: pending, evaluated, failed | Yes |
| `score` | number / null | Yes |
| `correct` | boolean / null | Yes |
| `createdAt` | string | Yes |

### `PredictionResult`

| Field | Type / allowed values | Required |
|---|---|---|
| `submission` | Submission | Yes |
| `explanation` | string | Yes |
| `expectedOutput` | string / null | Yes |
| `correctChoiceId` | string / null | Yes |

### `AssistanceRequest`

| Field | Type / allowed values | Required |
|---|---|---|
| `exerciseId` | string | Yes |
| `attemptId` | string | Yes |
| `requestedLevel` | integer | Yes |

### `Hint`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `attemptId` | string | Yes |
| `level` | integer | Yes |
| `text` | string | Yes |
| `source` | string: rule, teacher, cache, ai | Yes |

### `AssistanceJob`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `status` | string: queued, processing, completed, failed, timed_out | Yes |
| `hint` | Hint / null | Yes |
| `failureCode` | string / null | Yes |

### `AssistanceState`

| Field | Type / allowed values | Required |
|---|---|---|
| `attemptId` | string | Yes |
| `revealedHints` | Hint[] | Yes |
| `nextLevel` | integer / null | Yes |
| `suggested` | boolean | Yes |
| `eligible` | boolean | Yes |
| `reason` | string / null | Yes |

### `Dismiss`

| Field | Type / allowed values | Required |
|---|---|---|
| `attemptId` | string | Yes |

### `HintReport`

| Field | Type / allowed values | Required |
|---|---|---|
| `reason` | string | Yes |

### `HelpWrite`

| Field | Type / allowed values | Required |
|---|---|---|
| `labId` | string | Yes |
| `exerciseId` | string | Yes |
| `message` | string | Yes |

### `HelpRequest`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `labId` | string | Yes |
| `exerciseId` | string | Yes |
| `student` | StudentSummary | Yes |
| `message` | string | Yes |
| `status` | string: open, acknowledged, resolved | Yes |
| `response` | string / null | Yes |
| `createdAt` | string | Yes |
| `updatedAt` | string | Yes |

### `HelpUpdate`

| Field | Type / allowed values | Required |
|---|---|---|
| `status` | string: acknowledged, resolved | Yes |
| `response` | string | No |

### `Progress`

| Field | Type / allowed values | Required |
|---|---|---|
| `student` | StudentSummary | Yes |
| `completedExercises` | integer | Yes |
| `totalExercises` | integer | Yes |
| `attemptCount` | integer | Yes |
| `hintCount` | integer | Yes |
| `latestAttemptId` | string / null | Yes |
| `openHelpCount` | integer | Yes |

### `Dashboard`

| Field | Type / allowed values | Required |
|---|---|---|
| `courseCount` | integer | Yes |
| `labCount` | integer | Yes |
| `openHelpCount` | integer | Yes |

### `AuditEvent`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `actorId` | string / null | Yes |
| `action` | string | Yes |
| `resourceId` | string / null | Yes |
| `createdAt` | string | Yes |

### `Health`

| Field | Type / allowed values | Required |
|---|---|---|
| `status` | string: ok, degraded | Yes |
| `executionAvailable` | boolean | Yes |
| `aiAvailable` | boolean | Yes |

### `Event`

| Field | Type / allowed values | Required |
|---|---|---|
| `id` | string | Yes |
| `type` | string: execution.updated, submission.updated, assistance.updated, progress.updated, help.updated, access.revoked | Yes |
| `resourceId` | string | Yes |
| `labId` | string / null | Yes |
| `occurredAt` | string | Yes |

### `InitialAttempt`

| Field | Type / allowed values | Required |
|---|---|---|
| `language` | string: c, cpp, python, java / null | Yes |
| `sourceCode` | string / null | Yes |

