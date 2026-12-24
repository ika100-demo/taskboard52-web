import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTask, listTasks } from "@/lib/tasks/api";
import { DUE_DATE_INVALID, SAVE_FAILED, TITLE_INVALID } from "@/lib/tasks/messages";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

let fetchMock: ReturnType<typeof vi.fn>;
let out: ReturnType<typeof vi.spyOn>;
let err: ReturnType<typeof vi.spyOn>;

function stub(handler: () => Response | Promise<Response>) {
  fetchMock = vi.fn(async () => handler());
  vi.stubGlobal("fetch", fetchMock);
}

function logged(): string {
  return [...out.mock.calls, ...err.mock.calls].map((c) => String(c[0])).join("");
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test/";
  out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.TASK_API_URL;
});

describe("listTasks", () => {
  it("returns the tasks in order and calls GET /tasks without caching", async () => {
    const tasks = [
      { id: "1", title: "a", due_date: null },
      { id: "2", title: "b", due_date: "2026-01-02" },
    ];
    stub(() => json(200, tasks));
    expect(await listTasks()).toEqual({ ok: true, tasks });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://task-api.test/tasks");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ["503", () => json(503, { detail: "x" })],
    ["non-array", () => json(200, { tasks: [] })],
    ["bad item", () => json(200, [{ id: 1, title: "a", due_date: null }])],
    ["bad due_date", () => json(200, [{ id: "1", title: "a", due_date: 5 }])],
    ["non-JSON", () => new Response("<html>", { status: 200 })],
    ["TypeError", () => Promise.reject(new TypeError("fetch failed"))],
    ["TimeoutError", () => Promise.reject(new DOMException("t", "TimeoutError"))],
  ])("fails on %s", async (_n, handler) => {
    stub(handler);
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("treats an unset URL as unreachable and logs an error", async () => {
    delete process.env.TASK_API_URL;
    stub(() => json(200, []));
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(err).toHaveBeenCalled();
  });

  it("logs the status and error name", async () => {
    stub(() => json(503, {}));
    await listTasks();
    expect(logged()).toContain('"status":503');
    stub(() => Promise.reject(new DOMException("t", "TimeoutError")));
    await listTasks();
    expect(logged()).toContain('"error":"TimeoutError"');
  });
});

describe("createTask", () => {
  it("sends exactly title and due_date and returns the created task", async () => {
    const task = { id: "9", title: " Buy milk ", due_date: "2026-01-02" };
    stub(() => json(201, task));
    expect(await createTask({ title: " Buy milk ", due_date: "2026-01-02" })).toEqual({
      status: "created",
      task,
    });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ title: " Buy milk ", due_date: "2026-01-02" });
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it.each([
    ["array loc", { detail: [{ loc: ["body", "title"] }] }, { title: TITLE_INVALID }],
    ["string loc", { detail: [{ loc: "body.due_date" }] }, { due_date: DUE_DATE_INVALID }],
    [
      "both",
      { detail: [{ loc: ["body", "title"] }, { loc: ["body", "due_date"] }] },
      { title: TITLE_INVALID, due_date: DUE_DATE_INVALID },
    ],
    ["unknown plus title", { detail: [{ loc: ["body", "x"] }, { loc: ["title"] }] }, { title: TITLE_INVALID }],
  ])("maps a 422 with %s", async (_n, body, fields) => {
    stub(() => json(422, body));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ status: "invalid", fields });
  });

  it.each([
    ["no field matched", () => json(422, { detail: [{ loc: ["body", "x"] }] })],
    ["detail not a list", () => json(422, { detail: "bad" })],
    ["item without loc", () => json(422, { detail: [null, {}] })],
    ["422 non-JSON", () => new Response("no", { status: 422 })],
    ["503", () => json(503, {})],
    ["201 with a bad body", () => json(201, { nope: 1 })],
    ["TypeError", () => Promise.reject(new TypeError("fetch failed"))],
    ["TimeoutError", () => Promise.reject(new DOMException("t", "TimeoutError"))],
  ])("fails on %s", async (_n, handler) => {
    stub(handler);
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      status: "failed",
      message: SAVE_FAILED,
    });
  });

  it("treats an unset URL as unreachable", async () => {
    delete process.env.TASK_API_URL;
    stub(() => json(201, {}));
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      status: "failed",
      message: SAVE_FAILED,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never logs the title or any body", async () => {
    stub(() => json(503, { detail: "secret-detail" }));
    await createTask({ title: "private-title", due_date: null });
    stub(() => Promise.reject(new TypeError("private-title")));
    await createTask({ title: "private-title", due_date: null });
    const text = logged();
    expect(text).toContain('"status":503');
    expect(text).not.toContain("private-title");
    expect(text).not.toContain("secret-detail");
  });
});
