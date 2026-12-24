import { TITLE_INVALID } from "./messages";
import type { FieldErrors } from "./types";

export function titleError(title: unknown): string | undefined {
  if (typeof title === "string" && title.trim() !== "" && [...title].length <= 200) {
    return undefined;
  }
  return TITLE_INVALID;
}

export function validateNewTask(body: Record<string, unknown>): FieldErrors {
  const message = titleError(body.title);
  return message ? { title: message } : {};
}
