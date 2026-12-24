import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify([{ id: "1", title: "Write docs", due_date: null }]), { status: 200 })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

describe("HomePage", () => {
  it("owns the main landmark the skip link targets", async () => {
    render(await HomePage());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("renders a single level-1 heading Tasks", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Tasks"]);
  });

  it("orders the sections Task list then New task and shows the fetched tasks", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Task list", "New task"]);
    expect(screen.getByText("Write docs")).toBeInTheDocument();
  });

  it("shows the load error when the task API is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    render(await HomePage());
    expect(document.querySelector(".task-load-error")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });
});
