---
spec_id: 001-task-board-on-the-start-page
title: Task board on the start page
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard52-gitops:001-persistent-tasks-in-postgres-with-a-web
---

# 001 — Task board on the start page

## Problem

The Task API of taskboard52 keeps tasks in the service's memory, so every restart or redeploy of the API loses all tasks, and only clients that speak HTTP/JSON can record or see them. The web UI exists but shows no tasks. This feature keeps tasks in a Postgres database, so they survive restarts, and lets people see and create tasks in the web UI, so the system is usable without an API client.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-a-web` in `ika100-demo/taskboard52-gitops` for `taskboard52-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks exist, when a person opens the web UI's start page `/`, then the page lists every task, oldest first, each showing its title and its due date as `YYYY-MM-DD`, or `No due date` when it has none.
- **AC-001.5** Given no task exists, when a person opens the web UI's start page, then the page shows `No tasks yet` and the form to create a task.
- **AC-001.6** Given the start page is open, when a person enters the title `Buy milk`, optionally picks a due date, and submits the form, then the new task appears at the end of the list without a manual reload, the form is cleared, and `GET /tasks` on the Task API returns the task with the same title and due date.
- **AC-001.7** Given the start page is open, when a person submits the form with an empty title, a title of only spaces, or a title longer than 200 characters, then the form shows a message next to the title field (`Enter a title of 1 to 200 characters.`), keeps the entered values, and no task is created.
- **AC-001.8** Given the Task API is unreachable or answers with an error other than `422`, when a person opens the start page or submits the form, then the page shows `Tasks could not be loaded. Try again later.` or `The task could not be saved. Try again later.` respectively instead of failing, and the form keeps the entered values.

### Contract

Provider: `taskboard52-api`. Consumer: `taskboard52-web` (server side only), at `TASK_API_URL` = `http://taskboard52-api` in every environment. JSON in and out, `Content-Type: application/json`. No authentication.

**Task** object: `{"id": string (non-empty, server-assigned UUID), "title": string (1 to 200 characters, as sent, not only whitespace), "due_date": "YYYY-MM-DD" | null}`.

`GET /tasks`
- `200`: JSON array of every Task, oldest first (creation order). `[]` when there is none. No pagination.
- `503`: `{"detail": "Database unavailable. Try again later."}` when the database is unreachable.

`POST /tasks`
- Request: `{"title": string, "due_date": "YYYY-MM-DD" | null}`; `due_date` may be omitted or `null`; other fields (including `id`) are ignored. The web UI always sends both fields, `due_date` as `null` when the date input is empty, and the title exactly as typed (not trimmed).
- `201`: the created Task.
- `422`: validation error (see Rules and Errors); nothing is stored.
- `503`: `{"detail": "Database unavailable. Try again later."}`; nothing is stored.

Probes: `/health` and `/ready` of the API stay `200` while the database is down (A4). No events.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard52-api
    consumers: [taskboard52-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard52-api
    consumers: [taskboard52-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard52-api
    consumers: [taskboard52-web]
```

Rules no tool checks:
- A `title` made only of whitespace is rejected with `422`, `loc` ending in `title`, `type` `value_error`; the web UI rejects it before sending.
- Length counts Unicode code points (Python `len`); the web UI counts the same way (`[...title].length`), not UTF-16 units.
- `due_date` must be a string `YYYY-MM-DD` naming a real calendar date, else `422` with `loc` ending in `due_date`, `type` `value_error`. The web UI's date input only yields that form or empty, so it has no own date rule; it still maps an API `422` on `due_date` to `Enter a due date as YYYY-MM-DD.`

### Errors

`service-python` provider, FastAPI's native validation body:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "The task could not be saved. Try again later."}
  shown: {taskboard52-web: fixed}
```

The web UI shows its own fixed message at the field a `422` names: `Enter a title of 1 to 200 characters.` for `title`, `Enter a due date as YYYY-MM-DD.` for `due_date` (A5, AC-001.7). A `422` that names neither field is treated as unlisted.

Unlisted responses (anything other than `200` for `GET /tasks`, or `201`/`422` for `POST /tasks`, including the `503` above, any `5xx`, a non-JSON body, a refused connection or a timeout): on `GET /tasks` the page shows `Tasks could not be loaded. Try again later.` and still renders the create form; on `POST /tasks` it shows `The task could not be saved. Try again later.`, keeps the entered values and leaves the list unchanged. The web UI logs the status (or the network error) through `@/lib/logger`, never the request body.

### Timeouts

- `taskboard52-web` → `GET /tasks` and `POST /tasks`: 8 s total per call, no retry (a retried `POST` could create the task twice). On timeout or refused connection it behaves as for an unlisted response.
- `taskboard52-api` → Postgres: connect timeout 2 s, statement timeout 3 s; on either, or on a lost connection, the request answers `503` (well inside the web UI's 8 s). The connection pool reconnects on the next request, so no restart is needed when the database is back.
- Database down at API startup: the API starts and reports ready, answers `503` to task requests, and creates the schema on the first request that reaches the database.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-with-a-web.json`, from plan `001-persistent-tasks-in-postgres-with-a-web` at `ika100-demo/taskboard52-gitops@01bc62f`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the repo's own message at the field; responses the contract does not list: show "The task could not be saved. Try again later.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `TASK_API_URL=http://taskboard52-api`

### Notes for this repo

TASK_API_URL is read on the server only (never NEXT_PUBLIC_*); the page is rendered per request (no static caching of the list),
the submit goes through a server action or a route handler of this app. Add TASK_API_URL to docs/env-vars.md. Tests mock the
Task API at the HTTP boundary; the read-only smoke test opens `/` and sees the list or `No tasks yet`.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API answers `GET /tasks` with tasks, when a person opens `/`, then the page lists every task in the order the API returned (oldest first), each with its title and its due date as `YYYY-MM-DD`, or `No due date` when `due_date` is `null` (system AC-001.4)
- **AC-001.2** Given the Task API answers `GET /tasks` with `[]`, when a person opens `/`, then the page shows `No tasks yet` and the create form with a title field and a date input for the due date (system AC-001.5)
- **AC-001.3** Given `/` is open, when a person enters the title `Buy milk`, optionally picks a due date and submits, then the web server sends `POST /tasks` to `TASK_API_URL` with `{"title": "Buy milk", "due_date": "<YYYY-MM-DD>" | null}`, and on `201` the returned task appears at the end of the list without a reload, the form is cleared, and a reload of `/` still lists it (system AC-001.6)
- **AC-001.4** Given `/` is open, when a person submits an empty title, a title of only spaces or a title longer than 200 characters, then `Enter a title of 1 to 200 characters.` appears next to the title field, the entered values stay, and no request is sent to the Task API (system AC-001.7)
- **AC-001.5** Given the Task API answers `POST /tasks` with `422` whose `detail` names `title` or `due_date`, when a person submits, then `Enter a title of 1 to 200 characters.` appears next to the title field or `Enter a due date as YYYY-MM-DD.` next to the due date field, and the entered values stay (system AC-001.7)
- **AC-001.6** Given the Task API is unreachable, slower than 8 seconds, or answers `GET /tasks` with anything but `200`, when a person opens `/`, then the page shows `Tasks could not be loaded. Try again later.` instead of an error page (system AC-001.8)
- **AC-001.7** Given the Task API is unreachable, slower than 8 seconds, or answers `POST /tasks` with anything but `201` or `422`, when a person submits the form, then the page shows `The task could not be saved. Try again later.`, the entered values stay, and the list is unchanged (system AC-001.8)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-24 created from the system plan, with its criteria (spec 147)
- 2026-12-24 approved
- 2026-12-24 building
- 2026-12-24 done
