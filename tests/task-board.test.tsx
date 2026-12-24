import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";

const TITLE_MSG = "Enter a title of 1 to 200 characters.";
const DATE_MSG = "Enter a due date as YYYY-MM-DD.";
const LOAD_MSG = "Tasks could not be loaded. Try again later.";
const SAVE_MSG = "The task could not be saved. Try again later.";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

let fetchMock: ReturnType<typeof vi.fn>;

function stubApi(handler: Handler) {
  fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => handler(String(input), init));
  vi.stubGlobal("fetch", fetchMock);
}

function postCalls() {
  return fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
}

async function renderPage() {
  render(await HomePage());
}

function fill(title: string, date?: string) {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  if (date !== undefined) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: date } });
}

function expectFieldMessage(label: string, errorId: string, message: string) {
  const input = screen.getByLabelText(label);
  const error = document.getElementById(errorId);
  expect(error).not.toBeNull();
  expect(error).toHaveTextContent(message);
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(input).toHaveAttribute("aria-describedby", errorId);
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

describe("task board: list", () => {
  it("AC-001.1 lists every task in API order with title and due date or No due date", async () => {
    stubApi(() =>
      json(200, [
        { id: "1", title: "Buy milk", due_date: "2026-12-31" },
        { id: "2", title: "Call the plumber", due_date: null },
        { id: "3", title: "Renew passport", due_date: "2027-01-15" },
      ]),
    );
    await renderPage();
    const list = within(screen.getByRole("region", { name: "Task list" })).getByRole("list");
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Buy milk");
    expect(rows[0]).toHaveTextContent("2026-12-31");
    expect(rows[1]).toHaveTextContent("Call the plumber");
    expect(rows[1]).toHaveTextContent("No due date");
    expect(rows[2]).toHaveTextContent("Renew passport");
    expect(rows[2]).toHaveTextContent("2027-01-15");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    const [method, url] = [fetchMock.mock.calls[0][1]?.method ?? "GET", String(fetchMock.mock.calls[0][0])];
    expect(method).toBe("GET");
    expect(url).toBe("http://task-api.test/tasks");
  });

  it("AC-001.2 shows No tasks yet and the create form for an empty list", async () => {
    stubApi(() => json(200, []));
    await renderPage();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Due date (optional)")).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it.each([
    ["non-200 status", () => json(500, { detail: "boom" })],
    ["status 404", () => json(404, {})],
    ["network failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
  ])("AC-001.6 shows the load error instead of an error page on %s", async (_name, handler) => {
    stubApi(handler as Handler);
    await renderPage();
    expect(screen.getByText(LOAD_MSG)).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });

  it("AC-001.6 treats an unset TASK_API_URL as unreachable", async () => {
    delete process.env.TASK_API_URL;
    stubApi(() => json(200, []));
    await renderPage();
    expect(screen.getByText(LOAD_MSG)).toBeInTheDocument();
  });

  it("AC-001.6 asks the API with an 8 second timeout signal", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    try {
      stubApi(() => json(200, []));
      await renderPage();
      const { TASK_API_TIMEOUT_MS } = await import("@/lib/tasks/api");
      expect(TASK_API_TIMEOUT_MS).toBe(8000);
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(timeoutSpy).toHaveBeenCalledWith(8000);
    } finally {
      timeoutSpy.mockRestore();
    }
  });
});

describe("task board: create", () => {
  it("AC-001.3 posts title and due date, appends the returned task, clears the form", async () => {
    stubApi((_url, init) => {
      if (init?.method === "POST") return json(201, { id: "9", title: "Buy milk", due_date: "2026-12-31" });
      return json(200, [{ id: "1", title: "First", due_date: null }]);
    });
    await renderPage();
    fill("Buy milk", "2026-12-31");
    submit();
    await waitFor(() => {
      const rows = within(screen.getByRole("region", { name: "Task list" })).getAllByRole("listitem");
      expect(rows).toHaveLength(2);
      expect(rows[1]).toHaveTextContent("Buy milk");
      expect(rows[1]).toHaveTextContent("2026-12-31");
    });
    const posts = postCalls();
    expect(posts).toHaveLength(1);
    expect(String(posts[0][0])).toBe("http://task-api.test/tasks");
    expect(JSON.parse(String((posts[0][1] as RequestInit).body))).toEqual({ title: "Buy milk", due_date: "2026-12-31" });
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
  });

  it("AC-001.3 sends due_date null when no date is picked and replaces No tasks yet", async () => {
    stubApi((_url, init) => {
      if (init?.method === "POST") return json(201, { id: "9", title: "Buy milk", due_date: null });
      return json(200, []);
    });
    await renderPage();
    fill("Buy milk");
    submit();
    expect(await screen.findByText("Buy milk")).toBeInTheDocument();
    expect(JSON.parse(String((postCalls()[0][1] as RequestInit).body))).toEqual({ title: "Buy milk", due_date: null });
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByText("No due date")).toBeInTheDocument();
  });

  it("AC-001.3 a reload of the page still lists the created task", async () => {
    const store = [{ id: "1", title: "First", due_date: null }];
    stubApi((_url, init) => {
      if (init?.method === "POST") {
        const t = { id: "2", ...JSON.parse(String(init.body)) };
        store.push(t);
        return json(201, t);
      }
      return json(200, store);
    });
    await renderPage();
    fill("Buy milk");
    submit();
    await screen.findByText("Buy milk");
    cleanup();
    await renderPage();
    const rows = within(screen.getByRole("region", { name: "Task list" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("First"), expect.stringContaining("Buy milk")]);
  });

  it.each([
    ["empty", ""],
    ["only spaces", "   "],
    ["201 code points", "a".repeat(201)],
    ["201 emoji code points", "😀".repeat(201)],
  ])("AC-001.4 rejects a %s title without calling the API", async (_n, title) => {
    stubApi(() => json(200, []));
    await renderPage();
    const callsBefore = fetchMock.mock.calls.length;
    fill(title);
    submit();
    expect(await screen.findByText(TITLE_MSG)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue(title);
    expectFieldMessage("Title", "task-title-error", TITLE_MSG);
    expect(postCalls()).toHaveLength(0);
    expect(fetchMock.mock.calls.length).toBe(callsBefore);
  });

  it("AC-001.4 keeps the due date and accepts exactly 200 code points", async () => {
    const title = "😀".repeat(200);
    stubApi((_url, init) => {
      if (init?.method === "POST") return json(201, { id: "9", title, due_date: "2026-12-31" });
      return json(200, []);
    });
    await renderPage();
    fill("   ", "2026-12-31");
    submit();
    await screen.findByText(TITLE_MSG);
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-31");
    fill(title);
    submit();
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText(TITLE_MSG)).not.toBeInTheDocument());
  });

  it("AC-001.5 shows the title message for a 422 naming title and keeps values", async () => {
    stubApi((_url, init) => {
      if (init?.method === "POST") return json(422, { detail: [{ loc: ["body", "title"], msg: "bad", type: "x" }] });
      return json(200, []);
    });
    await renderPage();
    fill("Buy milk", "2026-12-31");
    submit();
    expect(await screen.findByText(TITLE_MSG)).toBeInTheDocument();
    expectFieldMessage("Title", "task-title-error", TITLE_MSG);
    expect(screen.queryByText(DATE_MSG)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-31");
  });

  it("AC-001.5 shows the due date message for a 422 naming due_date and keeps values", async () => {
    stubApi((_url, init) => {
      if (init?.method === "POST") return json(422, { detail: [{ loc: ["body", "due_date"], msg: "bad", type: "x" }] });
      return json(200, []);
    });
    await renderPage();
    fill("Buy milk", "2026-12-31");
    submit();
    expect(await screen.findByText(DATE_MSG)).toBeInTheDocument();
    expectFieldMessage("Due date (optional)", "task-due-date-error", DATE_MSG);
    expect(screen.queryByText(TITLE_MSG)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-31");
  });

  it.each([
    ["503", () => json(503, { detail: "down" })],
    ["500", () => json(500, "oops")],
    ["network failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
    ["422 naming neither field", () => json(422, { detail: [{ loc: ["body", "other"], msg: "x", type: "y" }] })],
  ])("AC-001.7 shows the save error on %s, keeps values and leaves the list unchanged", async (_n, failure) => {
    stubApi((_url, init) => {
      if (init?.method === "POST") return (failure as Handler)("", init);
      return json(200, [{ id: "1", title: "First", due_date: null }]);
    });
    await renderPage();
    fill("Buy milk", "2026-12-31");
    submit();
    expect(await screen.findByText(SAVE_MSG)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-31");
    const rows = within(screen.getByRole("region", { name: "Task list" })).getAllByRole("listitem");
    expect(rows).toHaveLength(1);
    expect(screen.queryByText("Buy milk", { selector: "li *, li" })).not.toBeInTheDocument();
  });
});
