import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { SAVE_FAILED, TITLE_INVALID, DUE_DATE_INVALID } from "@/lib/tasks/messages";
import { titleError, validateNewTask } from "@/lib/tasks/validate";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test/";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

function stub(handler: () => Response | Promise<Response>) {
  fetchMock = vi.fn(async () => handler());
  vi.stubGlobal("fetch", fetchMock);
}

describe("lib/tasks/validate", () => {
  it("AC-001.4 titleError counts code points and rejects blank titles", () => {
    expect(titleError("")).toBe(TITLE_INVALID);
    expect(titleError("   ")).toBe(TITLE_INVALID);
    expect(titleError(undefined)).toBe(TITLE_INVALID);
    expect(titleError("a".repeat(201))).toBe(TITLE_INVALID);
    expect(titleError("a".repeat(200))).toBeUndefined();
    expect(titleError("😀".repeat(200))).toBeUndefined();
    expect(titleError("😀".repeat(201))).toBe(TITLE_INVALID);
  });

  it("AC-001.4 validateNewTask reports a missing or invalid title by field", () => {
    expect(validateNewTask({})).toEqual({ title: TITLE_INVALID });
    expect(validateNewTask({ title: " " })).toEqual({ title: TITLE_INVALID });
    expect(validateNewTask({ title: "Buy milk" })).toEqual({});
  });
});

describe("createTaskAction", () => {
  it("AC-001.3 posts the title as typed and returns the created task", async () => {
    stub(() => json(201, { id: "9", title: " Buy milk ", due_date: null }));
    const result = await createTaskAction({ title: " Buy milk ", due_date: null });
    expect(result).toEqual({ status: "created", task: { id: "9", title: " Buy milk ", due_date: null } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://task-api.test/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ title: " Buy milk ", due_date: null });
  });

  it("AC-001.4 rejects an invalid title without calling the API", async () => {
    stub(() => json(201, {}));
    const result = await createTaskAction({ title: "  ", due_date: null });
    expect(result).toEqual({ status: "invalid", fields: { title: TITLE_INVALID } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.5 maps a 422 detail to field messages by the last loc part", async () => {
    stub(() =>
      json(422, {
        detail: [
          { loc: ["body", "title"], msg: "x", type: "y" },
          { loc: ["body", "due_date"], msg: "x", type: "y" },
        ],
      }),
    );
    const result = await createTaskAction({ title: "Buy milk", due_date: "nope" });
    expect(result).toEqual({ status: "invalid", fields: { title: TITLE_INVALID, due_date: DUE_DATE_INVALID } });
  });

  it.each([
    ["503", () => json(503, {})],
    ["201 with a body that is not a task", () => json(201, { nope: true })],
    ["non-JSON body", () => new Response("<html>", { status: 502 })],
    ["network failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(new DOMException("t", "TimeoutError"))],
  ])("AC-001.7 returns the save failure on %s", async (_n, handler) => {
    stub(handler);
    const result = await createTaskAction({ title: "Buy milk", due_date: null });
    expect(result).toEqual({ status: "failed", message: SAVE_FAILED });
  });

  it("AC-001.7 sends the request with a timeout signal", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    try {
      stub(() => json(503, {}));
      await createTaskAction({ title: "Buy milk", due_date: null });
      const { TASK_API_TIMEOUT_MS } = await import("@/lib/tasks/api");
      expect(TASK_API_TIMEOUT_MS).toBe(8000);
      expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
      expect(timeoutSpy).toHaveBeenCalledWith(8000);
    } finally {
      timeoutSpy.mockRestore();
    }
  });
});
