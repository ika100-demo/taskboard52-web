// Project-owned: wire this to your form so the contract check (tests/contract.test.ts) can drive it (spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { expect, vi } from "vitest";

import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter, FieldErrors } from "@/lib/contract/engine";
import { validateNewTask } from "@/lib/tasks/validate";

function text(selector: string): string {
  return document.querySelector(selector)?.textContent?.replace(/^\s*\u26A0\s*/, "").trim() ?? "";
}

export const adapter: ContractAdapter = {
  // A valid request body per endpoint; add the fields your form always sends.
  base: () => ({ title: "Buy milk", due_date: null }),
  // Call your front end's own validation and return its messages by field.
  validate: (_endpoint, body) => validateNewTask(body),
  // Render the form (Testing Library), answer its submit with `response`, return what is shown.
  showResponse: async (_endpoint, response) => {
    process.env.TASK_API_URL = "http://task-api.test";
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(response.body), {
          status: response.status,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      render(createElement(TaskBoard, { initialTasks: [], loadFailed: false }));
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => {
        if (fetchMock.mock.calls.length === 0) throw new Error("no request yet");
      });
      await waitFor(() => expect(screen.getByRole("button", { name: "Add task" })).toBeEnabled());
      const fields: FieldErrors = {};
      const title = text("#task-title-error");
      const dueDate = text("#task-due-date-error");
      if (title) fields.title = title;
      if (dueDate) fields.due_date = dueDate;
      const form = text("#task-form-error");
      return form ? { fields, form } : { fields };
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      delete process.env.TASK_API_URL;
    }
  },
};
