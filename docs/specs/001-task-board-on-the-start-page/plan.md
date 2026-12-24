---
spec_id: 001-task-board-on-the-start-page
shape: web-nextjs
spec_hash: 03195453aed1
summary: Start page lists tasks from the Task API and creates tasks through a server action with client and API validation
tasks:
- id: t1
  title: Task API client, validation, messages and the create server action
  files: [lib/tasks/types.ts, lib/tasks/messages.ts, lib/tasks/validate.ts, lib/tasks/api.ts, app/actions.ts, tests/tasks-validate.test.ts,
    tests/tasks-api.test.ts, tests/actions.test.ts, docs/env-vars.md]
  covers: [AC-001.1, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
  parallel_safe: true
  depends_on: []
  done: true
- id: t3
  title: Start page renders the task board per request
  files: [app/page.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/_components/task-board.tsx, app/globals.css,
    tests/contract/adapter.ts, tests/task-board.test.tsx]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7]
  parallel_safe: true
  depends_on: [t1]
  done: true
---

# Plan — 001 Task board on the start page

Design: [design.md](design.md). UX: [ux.md](ux.md). All commands through `devbox run <script>`.

## t1 — Task API client, validation, messages and the create server action

**Files:** lib/tasks/types.ts, lib/tasks/messages.ts, lib/tasks/validate.ts, lib/tasks/api.ts, app/actions.ts, tests/tasks-validate.test.ts, tests/tasks-api.test.ts, tests/actions.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** the server-side data layer exactly as in design.md "Contract": types, the fixed messages, the title rule, `listTasks`/`createTask` with the 8 s timeout and response mapping, and `createTaskAction`.

**Implementation notes:**
- Signatures and constants verbatim from design.md; tests and later tasks import them.
- `titleError`: string, `trim() !== ""`, `[...title].length <= 200` (code points, not `.length`).
- `api.ts` reads `process.env.TASK_API_URL` per call, strips a trailing `/`; unset -> unreachable (log `error`).
- `fetch(url, { signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS), cache: "no-store", headers })`; no retry. POST body exactly `{ title, due_date }`, title untrimmed.
- Validate response shapes (array of Task; Task with string `id`, string `title`, `due_date` string or null); a bad shape is a failure.
- 422 mapping: last part of `loc` (array -> last element; string -> segment after the last `.`), `title`/`due_date` only; none matched -> `failed`.
- Log failures with `@/lib/logger` (`warn`, method, path, status or error name); never bodies or titles.
- `createTaskAction` re-checks the title and returns `invalid` without calling `fetch`; normalizes `due_date` `""` to `null`.
- Unit tests stub `fetch` via `vi.stubGlobal` and cover each mapping branch, the timeout (`DOMException` named `TimeoutError`), a refused connection (`TypeError`), the unset URL, and that no body is logged.
- Add `TASK_API_URL` to `docs/env-vars.md` Core table (server only, no default, deployed `http://taskboard52-api`, never `NEXT_PUBLIC_`).

**Done when:** the unit tests pass and `devbox run quality` is clean; acceptance tests that target `lib/tasks` or `createTaskAction` directly pass.

## t3 — Start page renders the task board per request

**Files:** app/page.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/_components/task-board.tsx, app/globals.css, tests/contract/adapter.ts, tests/task-board.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7
**Goal:** replace the template start page with the async Server Component from design.md: `<main id="main-content">`, `h1 "Tasks"`, `listTasks()`, `<TaskBoard>`; never reach `app/error.tsx` on a failed load.

**Implementation notes:**
- `export const dynamic = "force-dynamic"`; `export default async function HomePage()`; `loadFailed = !result.ok`.
- Remove the hero, "What's included" and "Get started"; keep the layout unchanged. `FeatureCard` and `icons.tsx` stay (unused by the page; no criterion asks to delete them).
- Rewrite `tests/page.test.tsx` for the new page (`render(await HomePage())` with stubbed `fetch`): main landmark id, single `h1 "Tasks"`, heading order `Task list`, `New task`.
- `e2e/home.spec.ts`: expect `h1 "Tasks"`; replace the "Check health" link test with the header's `Health` link plus `/api/health` answering; keep the 404 and phone-width tests (locally no Task API runs, so the page shows the load error, which still renders normally).
- `e2e/smoke.spec.ts`: read-only `@smoke` test opens `/` with `gotoHydrated` and sees `h1 "Tasks"` and either the task list or `No tasks yet`; add one `@smoke @writes` test that creates `smoke-<uuid>` (no due date) and sees it as the last row, also after a reload.

**Done when:** the page-level acceptance tests for AC-001.1, AC-001.2, AC-001.3 (reload still lists it) and AC-001.6 pass, `devbox run test` meets the coverage thresholds and `devbox run quality` is clean.

**Merged from t2 — TaskBoard client component (list area and create form) and contract adapter** (t2's acceptance tests (tests/task-board.test.tsx) render HomePage, which only t3 wires to TaskBoard; the split was a planning mistake):

**Files:** app/_components/task-board.tsx, app/globals.css, tests/contract/adapter.ts, tests/task-board.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** the `"use client"` `TaskBoard({ initialTasks, loadFailed })` with the DOM, states, focus and accessibility in design.md and ux.md, styled with existing tokens; the contract check wired to it.

**Implementation notes:**
- Controlled inputs, `onSubmit` with `preventDefault`, `createTaskAction` inside `startTransition` (not `<form action>`; React 19 resets the form).
- Each submit clears all messages; client `titleError` first (focus title, no action call).
- Results: `created` appends the returned task, clears both fields, focuses title, sets status `Task added: <title>`; `invalid` shows field messages and focuses the first invalid field; `failed` shows the `role="alert"` save error, list unchanged.
- List area: `ol` of rows (`<time dateTime>` or `No due date`), `No tasks yet`, or the load error; after a load error the message stays and added tasks show in an `ol` below it.
- Ids, labels, aria attributes and the visually hidden `h2 "Task list"` and status region as in design.md's DOM table.
- `globals.css`: `--danger` for light and dark (AA contrast on `--surface`), `.visually-hidden`, task row (due date right on wide, below on narrow, `--muted`), form field, input focus ring with `--ring`, message with `aria-hidden` warning icon.
- `tests/contract/adapter.ts`: `base` -> `{ title: "Buy milk", due_date: null }`; `validate` -> `validateNewTask(body)`; `showResponse` sets `TASK_API_URL`, stubs `fetch` to answer with the given status and JSON body, renders `TaskBoard` empty, types `Buy milk`, submits, waits, returns `{ fields: { title?, due_date? } from #task-title-error / #task-due-date-error, form: #task-form-error text }` (omit empty ones).
- `tests/task-board.test.tsx`: unit tests for focus, `aria-busy`/`Adding…`, the status text, and the 422 naming both fields.

**Done when:** `tests/contract.test.ts` passes, the TaskBoard-level acceptance tests for AC-001.1 to AC-001.5 and AC-001.7 pass, and `devbox run quality` is clean.

