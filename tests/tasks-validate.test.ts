import { describe, expect, it } from "vitest";

import { TITLE_INVALID } from "@/lib/tasks/messages";
import { titleError, validateNewTask } from "@/lib/tasks/validate";

describe("titleError", () => {
  it("rejects non-strings, empty and whitespace-only titles", () => {
    for (const value of [undefined, null, 5, "", " \t\n"]) {
      expect(titleError(value)).toBe(TITLE_INVALID);
    }
  });

  it("accepts 200 code points and rejects 201", () => {
    expect(titleError("a".repeat(200))).toBeUndefined();
    expect(titleError("a".repeat(201))).toBe(TITLE_INVALID);
    expect(titleError("😀".repeat(200))).toBeUndefined();
  });
});

describe("validateNewTask", () => {
  it("reports only the title", () => {
    expect(validateNewTask({})).toEqual({ title: TITLE_INVALID });
    expect(validateNewTask({ title: "x", due_date: "garbage" })).toEqual({});
  });
});
