# Verification — 001 Task board on the start page

**Result:** pass
**Commit:** 9c200dd · **Base:** c1f0fef · **Trace:** 7/7 criteria named by tests

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-board.test.tsx::AC-001.1 lists every task in API order with title and due date or No due date`; `e2e/smoke.spec.ts::AC-001.1 AC-001.2 the start page shows the task list or No tasks yet @smoke` | `app/page.tsx:8-12`, `lib/tasks/api.ts:65-78`, `app/_components/task-board.tsx:13-26` | asserts 3 rows in API order, titles, `2026-12-31`/`2027-01-15` and `No due date`, GET to `TASK_API_URL/tasks` |
| AC-001.2 | met | `tests/task-board.test.tsx::AC-001.2 shows No tasks yet and the create form for an empty list`; smoke test above | `app/_components/task-board.tsx:88-89`, `:109-133` | asserts `No tasks yet`, Title field, date input `type="date"`, `Add task` |
| AC-001.3 | met | `tests/task-board.test.tsx::AC-001.3 posts title and due date…`, `::AC-001.3 sends due_date null…`, `::AC-001.3 a reload of the page still lists the created task`; `tests/task-actions.test.ts::AC-001.3 posts the title as typed…`; `e2e/smoke.spec.ts::AC-001.3 a created task is the last row, also after a reload @smoke @writes` | `app/_components/task-board.tsx:60-67`, `app/actions.ts:8-15`, `lib/tasks/api.ts:41-46`, `:101-107` | asserts exact POST URL and body (`due_date` string and `null`), returned task appended as last row, both fields cleared, reload lists it; client state, no `router.refresh` |
| AC-001.4 | met | `tests/task-board.test.tsx::AC-001.4 rejects a %s title without calling the API` (empty, spaces, 201 chars, 201 emoji), `::AC-001.4 keeps the due date and accepts exactly 200 code points`; `tests/task-actions.test.ts::AC-001.4 …` (3 tests) | `lib/tasks/validate.ts:4-9`, `app/_components/task-board.tsx:54-58`, `:116-120`, `app/actions.ts:11-13` | message wired to the title input via `aria-describedby`, values kept, no fetch call at all |
| AC-001.5 | met | `tests/task-board.test.tsx::AC-001.5 shows the title message…`, `::AC-001.5 shows the due date message…`; `tests/task-actions.test.ts::AC-001.5 maps a 422 detail…` | `lib/tasks/api.ts:80-99`, `:109-112`, `app/_components/task-board.tsx:68-71`, `:130-134` | each message at its own field (`aria-describedby`), the other message absent, both values kept |
| AC-001.6 | met | `tests/task-board.test.tsx::AC-001.6 shows the load error instead of an error page on %s` (500, 404, network, timeout), `::AC-001.6 treats an unset TASK_API_URL as unreachable`, `::AC-001.6 asks the API with an 8 second timeout signal` | `lib/tasks/api.ts:28-50`, `:65-78`, `app/page.tsx:8-12`, `app/_components/task-board.tsx:83-87` | page renders with `Tasks could not be loaded. Try again later.` and the form; `AbortSignal.timeout(8000)` asserted |
| AC-001.7 | met | `tests/task-board.test.tsx::AC-001.7 shows the save error on %s, keeps values and leaves the list unchanged` (503, 500, network, timeout, 422 naming neither field); `tests/task-actions.test.ts::AC-001.7 returns the save failure on %s`, `::AC-001.7 sends the request with a timeout signal` | `lib/tasks/api.ts:101-114`, `app/_components/task-board.tsx:72-74`, `:136-140` | asserts message text, both values kept, list still one row without `Buy milk` |

## Non-goals

The spec lists none. No template-owned layout change: `app/layout.tsx`, header, footer and navigation are untouched; only the start page content was replaced, as `ux.md` S1 and plan t3 require. ✔

## Deviations from the plan

- t2 merged into t3 (documented in plan.md); both tasks `done: true`. Acceptable.
- `tests/task-actions.test.ts` is in no task's `files`: acceptance tests written from the criteria before the build. Acceptable.
- `tests/feature-card.test.tsx` is in no task's `files`: keeps coverage of `FeatureCard`/icons, which the plan keeps but the page no longer renders. Acceptable.
- `contract/001-persistent-tasks-in-postgres-with-a-web.json`, `docs/backlog.md`, spec/design/plan/ux docs: written by the spec, plan and index tools, not by hand. Acceptable.
- `ux.md` Accessibility: the load-error paragraph has no warning icon (`app/_components/task-board.tsx:85`), and the submit button is disabled while pending, so after a save error focus may not "stay on Add task" in every browser. Cosmetic/a11y nits outside every criterion; acceptable, worth a follow-up.
- Every screen and state of `ux.md` (list success/empty/error, F3 list after load error, form loading `Adding…`/`aria-busy`, status `Task added: <title>`, field and save errors) is present.

## Contract

Matches `design.md`: signatures and messages in `lib/tasks/*` and `app/actions.ts` verbatim; POST body exactly `{title, due_date}`, title untrimmed; 8 s timeout, `cache: "no-store"`, no retry; 422 mapped by last `loc` part, unmatched 422 treated as unlisted; logs carry method, path, status or error name, never bodies. `tests/contract/adapter.ts` wired to `validateNewTask` and `TaskBoard`. ✔

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
