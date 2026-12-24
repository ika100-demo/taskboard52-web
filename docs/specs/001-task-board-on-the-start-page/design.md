# Design — 001 Task board on the start page

## Decisions

- The start page is an async Server Component that calls the Task API while it renders (`export const dynamic = "force-dynamic"`, `fetch` with `cache: "no-store"`), so the list is never cached and `TASK_API_URL` stays on the server (AC-001.1, AC-001.2, AC-001.6).
- The submit goes through one Server Action (`createTaskAction` in `app/actions.ts`), not a route handler: no public endpoint of our own to secure or document, and the client calls it as a typed function.
- The form is a client component with controlled inputs and an `onSubmit` handler (`preventDefault`, then the action inside `startTransition`), not `<form action={...}>`: React 19 resets a form after a form action, which would break "the entered values stay" (AC-001.4, AC-001.5, AC-001.7).
- The list after a successful add is client state (initial tasks from the server plus the returned task appended), not `revalidatePath`/`router.refresh()`: the spec asks for the returned task at the end without a reload, and a refresh would re-fetch and, after a failed load, replace the visible list (UX F3).
- All Task API access, response mapping and the fixed messages live in `lib/tasks/` so the page, the action, the contract adapter and the tests use one implementation. The title is validated on the client before sending and again in the action before calling the API (the action is callable directly).
- The HTTP boundary in tests is the global `fetch`: tests stub it with `vi.stubGlobal("fetch", ...)` and set `process.env.TASK_API_URL`. No mock-server dependency is added.
- No ADR: every choice here is local to this feature and follows the existing App Router conventions (ADR-004).

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `NewTask`, `FieldErrors`, `ListResult`, `CreateResult` | new |
| `lib/tasks/messages.ts` | the five fixed user-facing messages | new |
| `lib/tasks/validate.ts` | title rule (code points, whitespace, 1..200), used by client, action and contract adapter | new |
| `lib/tasks/api.ts` | server-only Task API client: `listTasks`, `createTask`, 8 s timeout, response mapping, logging | new |
| `app/actions.ts` | `"use server"` `createTaskAction` | new |
| `app/_components/task-board.tsx` | `"use client"` list area + create form, all form states | new |
| `app/page.tsx` | async Server Component: heading, `listTasks()`, renders `TaskBoard` | changed (template content removed) |
| `app/globals.css` | `--danger` token (light + dark), task row, form field, message, `.visually-hidden` | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateNewTask` and `TaskBoard` | changed |
| `docs/env-vars.md` | `TASK_API_URL` | changed |

## Contract

### Upstream (Task API, binding from the spec, consumed server-side)

`GET ${TASK_API_URL}/tasks`, `POST ${TASK_API_URL}/tasks` exactly as in the spec's System context. `TASK_API_URL` is read at call time (not at module load), a trailing `/` is stripped. Unset `TASK_API_URL` behaves as an unreachable API (logged as `error`).

Every call: `signal: AbortSignal.timeout(8000)`, `cache: "no-store"`, `Accept: application/json`, no retry. `POST` sends `Content-Type: application/json` and exactly `{"title": <as typed>, "due_date": "<YYYY-MM-DD>" | null}`.

### `lib/tasks` (internal, used by tests)

```ts
// types.ts
export interface Task { id: string; title: string; due_date: string | null }
export interface NewTask { title: string; due_date: string | null }
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: FieldErrors }      // at least one key set
  | { status: "failed"; message: string };          // message = SAVE_FAILED

// messages.ts
export const TITLE_INVALID = "Enter a title of 1 to 200 characters.";
export const DUE_DATE_INVALID = "Enter a due date as YYYY-MM-DD.";
export const LOAD_FAILED = "Tasks could not be loaded. Try again later.";
export const SAVE_FAILED = "The task could not be saved. Try again later.";
export const EMPTY_LIST = "No tasks yet";

// validate.ts
export function titleError(title: unknown): string | undefined;
//   undefined when typeof title === "string" && title.trim() !== "" && [...title].length <= 200; else TITLE_INVALID
export function validateNewTask(body: Record<string, unknown>): FieldErrors;
//   { title: TITLE_INVALID } or {}; a missing title is invalid. No due_date rule (spec).

// api.ts
export const TASK_API_TIMEOUT_MS = 8000;
export async function listTasks(): Promise<ListResult>;
export async function createTask(input: NewTask): Promise<CreateResult>;
```

Response mapping (pseudocode):

```
listTasks:  200 + JSON array whose every item is a Task  -> { ok: true, tasks } (order kept)
            anything else (other status, non-JSON, bad item, network error, TimeoutError) -> { ok: false } + log
createTask: 201 + JSON Task                               -> { status: "created", task }
            422 + JSON { detail: [...] }:
                for each item: field = last part of item.loc
                    (loc is an array -> last element; a string -> last segment after ".")
                field "title"    -> fields.title    = TITLE_INVALID
                field "due_date" -> fields.due_date = DUE_DATE_INVALID
                no field matched -> failed
            anything else (incl. 201 with a body that is not a Task, 503, 5xx, non-JSON,
                network error, TimeoutError) -> { status: "failed", message: SAVE_FAILED } + log
```

Logging: `logger.warn("task api call failed", { method, path: "/tasks", status })` for an unexpected status, or `{ method, path, error: <error name, e.g. "TimeoutError", "TypeError"> }` for a network failure. Never the request or response body, never the title.

### Server Action

```ts
// app/actions.ts
"use server";
export async function createTaskAction(input: NewTask): Promise<CreateResult>;
//   title = String(input.title ?? ""); due_date = input.due_date || null
//   titleError(title) -> { status: "invalid", fields: { title: TITLE_INVALID } }, no API call
//   else createTask({ title, due_date })
```

### `TaskBoard` props and DOM (what acceptance tests query)

```ts
// app/_components/task-board.tsx
"use client";
export function TaskBoard(props: { initialTasks: Task[]; loadFailed: boolean }): JSX.Element;
```

`app/page.tsx`: `export const dynamic = "force-dynamic"; export default async function HomePage()` returns `<main id="main-content">` with `<h1 className="hero-title">Tasks</h1>` and `<TaskBoard initialTasks={...} loadFailed={...} />`. Tests render it with `render(await HomePage())`.

| Element | Query | Content |
|---|---|---|
| list section | `getByRole("region", { name: "Task list" })` (heading `h2` visually hidden) | |
| task list | `ol` inside it, one `li` per task, API order then appended tasks | title text; `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or text `No due date` |
| empty | text `No tasks yet` (shown when no load error and no tasks) | |
| load error | text `Tasks could not be loaded. Try again later.` (`p`, no role) | stays after a later successful add; the `ol` then shows only added tasks (UX F3) |
| form section | `getByRole("region", { name: "New task" })`, `form` with `aria-labelledby` the `h2` -> `getByRole("form", { name: "New task" })` | |
| title input | `getByLabelText("Title")`, `id="task-title"`, `name="title"`, `aria-required="true"`, no `required`, no `maxlength` | |
| title message | `#task-title-error`; when shown the input has `aria-invalid="true"` and `aria-describedby="task-title-error"` | `Enter a title of 1 to 200 characters.` |
| due date input | `getByLabelText("Due date (optional)")`, `type="date"`, `id="task-due-date"`, `name="due_date"` | |
| due date message | `#task-due-date-error`, same aria wiring | `Enter a due date as YYYY-MM-DD.` |
| save error | `getByRole("alert")`, `#task-form-error`, above the button | `The task could not be saved. Try again later.` |
| submit | `getByRole("button", { name: "Add task" })`; while pending `Adding…`, disabled, form `aria-busy="true"` | |
| success status | `getByRole("status")` (visually hidden) | `Task added: <title>` |

Behaviour: every submit first clears all messages. Client check failing -> title message, focus title, no action call (so no `fetch`). `invalid` -> field messages, focus first invalid field, values kept. `failed` -> save error, values kept, list unchanged. `created` -> append `task` (the returned object, not the input), clear both fields, focus title, status text. Field messages are assertable only after `await screen.findBy…`/`waitFor` (they are set after the async action).

## Data

None in this repo (the Task API owns storage).

## Configuration

`TASK_API_URL` (server only, no default; deployed value `http://taskboard52-api`, wired by the system plan's gitops part). Added to `docs/env-vars.md` under Core.
