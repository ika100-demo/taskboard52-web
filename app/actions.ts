"use server";

import { createTask } from "@/lib/tasks/api";
import { TITLE_INVALID } from "@/lib/tasks/messages";
import type { CreateResult, NewTask } from "@/lib/tasks/types";
import { titleError } from "@/lib/tasks/validate";

export async function createTaskAction(input: NewTask): Promise<CreateResult> {
  const title = String(input.title ?? "");
  const due_date = input.due_date || null;
  if (titleError(title)) {
    return { status: "invalid", fields: { title: TITLE_INVALID } };
  }
  return createTask({ title, due_date });
}
