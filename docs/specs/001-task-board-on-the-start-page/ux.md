---
spec_id: 001-task-board-on-the-start-page
spec_hash: 03195453aed1
---

# UX — 001 Task board on the start page

## Flows

The spec has no stories, so the flows follow the three things a person does: see tasks, add a task, recover from a failure.

### F1 — See the tasks

1. The person opens `/`. The server fetches `GET /tasks` while it renders the page, so there is no client-side loading step (AC-001.1, AC-001.2, AC-001.6).
2. If the API returns tasks, the page lists them in the order returned (oldest first), each with its title and its due date as `YYYY-MM-DD`, or `No due date` (AC-001.1).
3. If the API returns `[]`, the page shows `No tasks yet` in place of the list (AC-001.2).
4. If the API is unreachable, takes longer than 8 s or answers with anything but `200`, the page shows `Tasks could not be loaded. Try again later.` in place of the list, inside the normal page and not the route error page (AC-001.6).
5. In every case the create form is shown below the list area (AC-001.2, AC-001.6).

### F2 — Add a task

1. The person moves to the "Title" field and types `Buy milk` (AC-001.3).
2. They may pick a date in the "Due date" date input, or leave it empty (AC-001.3).
3. They press "Add task" or press Enter in a field (AC-001.3).
4. The client checks the title first: if it is empty, only whitespace, or longer than 200 code points, `Enter a title of 1 to 200 characters.` appears under the title field, both values stay, focus goes to the title field and nothing is sent (AC-001.4).
5. Otherwise the button shows "Adding…" and is disabled while the server sends `POST /tasks` with the title exactly as typed and `due_date` as the picked date or `null` (AC-001.3).
6. On `201` the returned task is appended as the last item of the list (replacing `No tasks yet` if it was shown), both fields are cleared, any earlier message is removed and focus returns to the title field, with no page reload. A reload of `/` still shows it (AC-001.3).
7. On a `422` naming `title`, `Enter a title of 1 to 200 characters.` appears under the title field; on one naming `due_date`, `Enter a due date as YYYY-MM-DD.` appears under the due date field. Both values stay and focus goes to the named field (AC-001.5).
8. On any other answer (unreachable, slower than 8 s, `503`, other `5xx`, a `422` naming neither field, a non-JSON body), `The task could not be saved. Try again later.` appears above the "Add task" button, both values stay and the list does not change (AC-001.7).
9. The person may fix the input or just press "Add task" again; the next submit clears the previous message before it shows its own result (AC-001.4, AC-001.5, AC-001.7).

### F3 — Add a task after the list failed to load

1. The page shows `Tasks could not be loaded. Try again later.` and the form (AC-001.6).
2. The person submits a valid task; on `201` the load message stays and the new task appears in a list below it, so the person sees their task was saved without implying the full list is known (AC-001.3, AC-001.6).

## Screens

### S1 — Task board (start page)

- Route: `/` (`app/page.tsx`), rendered per request (no static caching). Replaces the template's hero, "What's included" grid and "Get started" steps, which no criterion needs. The layout (skip link, `SiteHeader`, `SiteFooter`, `HydrationMarker`) stays unchanged.
- Purpose: show every task and create a new one.
- Criteria: AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7.

Elements in order, inside `<main id="main-content">`:

1. Page heading `h1` "Tasks" (class `hero-title`, no hero section around it).
2. Section "Task list" (`section` class `section`, `aria-labelledby` its heading; the heading is visually hidden because the `h1` already says it):
   - one of: the ordered list of tasks, the empty message `No tasks yet`, or the load-error message (see States).
   - each task is an `li` in an `ol`: the title as the main text, the due date on the same row, right-aligned on wide screens and below the title on narrow ones, in muted text: `2026-12-31` in a `<time dateTime="2026-12-31">`, or `No due date`.
3. Section "New task" (`section` class `section`, heading `h2` "New task", class `section-title`), containing a `form`:
   - "Title" label, then a text input (`name="title"`, no `maxlength` so a longer title reaches the check and its message), then the title field message slot.
   - "Due date (optional)" label, then `<input type="date" name="due_date">`, then the due date field message slot.
   - the form message slot (save error).
   - "Add task" submit button (`btn btn-primary`).

Sketch (wide screen):

```
+--------------------------------------------------+
| [T] taskboard52-web          Health Ready Metrics|
+--------------------------------------------------+
| Tasks                                            |
|                                                  |
|  1  Buy milk                        2026-12-31   |
|  2  Call the plumber                No due date  |
|  3  Renew passport                  2027-01-15   |
|                                                  |
| New task                                         |
|  Title                                           |
|  [______________________________________]        |
|  ! Enter a title of 1 to 200 characters.         |
|  Due date (optional)                             |
|  [ yyyy-mm-dd ]                                  |
|                                                  |
|  ! The task could not be saved. Try again later. |
|  [ Add task ]                                    |
+--------------------------------------------------+
| footer                                           |
+--------------------------------------------------+
```

The list sits above the form so that a newly added task appears directly above the form the person just used.

Reuses: `RootLayout`, `SiteHeader`, `SiteFooter`, `HydrationMarker`; classes `section`, `section-title`, `section-sub`, `hero-title`, `btn btn-primary`, `card` (the list and the form each sit on one `card` surface) and the design tokens in `app/globals.css`. Not reused: `FeatureCard` (it renders an icon tile with an `h3`, not a task row) and `app/error.tsx` (a failed load must not reach it). New, to be styled with the existing tokens: the task row, the form field (label, input, message) and a visually hidden class for the list heading and the live region; `globals.css` has no form or input styles yet.

## States

### S1 — list area

| State | When | What the person reads |
|---|---|---|
| Loading | none on the client: the server renders the page after `GET /tasks` answers or times out (8 s) | the browser's own page load |
| Success | `200` with tasks | the ordered list; per row the title and `YYYY-MM-DD` or `No due date` (AC-001.1) |
| Empty | `200` with `[]` | `No tasks yet` (AC-001.2) |
| Error | unreachable, over 8 s, or not `200` | `Tasks could not be loaded. Try again later.` (AC-001.6); the form is still shown |

### S1 — form

| State | When | What the person reads |
|---|---|---|
| Empty (initial) | page load, after a successful add | empty "Title" and "Due date (optional)" fields, "Add task" button, no message |
| Loading | after a submit passes the client check, until the server answers | button reads `Adding…` and is disabled; fields keep their values |
| Success | `201` | the new task as the last list row; both fields empty; no message; screen reader hears `Task added: <title>` (AC-001.3) |
| Title error, client | empty, only spaces, or over 200 code points | `Enter a title of 1 to 200 characters.` under "Title"; values kept; nothing sent (AC-001.4) |
| Title error, API | `422` naming `title` | `Enter a title of 1 to 200 characters.` under "Title"; values kept (AC-001.5) |
| Due date error, API | `422` naming `due_date` | `Enter a due date as YYYY-MM-DD.` under "Due date (optional)"; values kept (AC-001.5) |
| Save error | unreachable, over 8 s, or any answer but `201`/`422`, or a `422` naming neither field | `The task could not be saved. Try again later.` above "Add task"; values kept; list unchanged (AC-001.7) |

A `422` naming both fields shows both field messages. Field messages and the save message are removed on the next submit.

## Accessibility

- Headings: one `h1` "Tasks"; `h2` "Task list" (visually hidden) and `h2` "New task". No skipped levels.
- Landmarks: the layout's skip link targets `main#main-content`; each section is labelled by its heading.
- Keyboard order: skip link, brand link, header nav (Health, Ready, Metrics), Title input, Due date input, Add task button, footer links. Task rows hold no controls and are not focusable. Enter in either field submits.
- Labels: each input has a visible `<label for>`: "Title" and "Due date (optional)". The title input has `aria-required="true"`; no `required` attribute, so the browser's own bubble does not replace the message of AC-001.4.
- Field errors: the message has an `id`; the input gets `aria-invalid="true"` and `aria-describedby` pointing to it; the message starts with a warning icon (`aria-hidden`) and is written in words, so it does not depend on its red colour.
- Save and load errors: the save error is `role="alert"`; the load error is a plain paragraph with the same icon-plus-text style (it is present at page load, so it needs no announcement).
- Busy state: while saving, the form has `aria-busy="true"` and the button text changes to `Adding…`, not only its colour.
- Focus after each action: client or API field error, focus moves to the first field with an error (title before due date); save error, focus stays on "Add task" and the alert is announced; success, focus moves to the cleared title field and a polite live region (`role="status"`, visually hidden) announces `Task added: <title>`.
- The list is an `ol`, so screen readers announce the count and each position; the due date is a `<time>` element with `dateTime`, and `No due date` is plain text.
- Contrast: messages, muted due dates and focus rings use the existing tokens in light and dark themes and meet WCAG AA (4.5:1 for text).
