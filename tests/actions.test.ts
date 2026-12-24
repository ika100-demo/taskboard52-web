import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TITLE_INVALID } from "@/lib/tasks/messages";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify({ id: "1", title: "Buy milk", due_date: null }), { status: 201 }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

it("re-checks the title and does not call fetch", async () => {
  for (const title of ["", "   ", "a".repeat(201)]) {
    expect(await createTaskAction({ title, due_date: null })).toEqual({
      status: "invalid",
      fields: { title: TITLE_INVALID },
    });
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("normalizes an empty due_date to null", async () => {
  await createTaskAction({ title: "Buy milk", due_date: "" });
  const init = fetchMock.mock.calls[0][1] as RequestInit;
  expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: null });
});

it("passes a due date through", async () => {
  await createTaskAction({ title: "Buy milk", due_date: "2026-01-31" });
  const init = fetchMock.mock.calls[0][1] as RequestInit;
  expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2026-01-31" });
});
