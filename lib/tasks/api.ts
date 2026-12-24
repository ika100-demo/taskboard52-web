import { logger } from "@/lib/logger";

import { DUE_DATE_INVALID, SAVE_FAILED, TITLE_INVALID } from "./messages";
import type { CreateResult, FieldErrors, ListResult, NewTask, Task } from "./types";

export const TASK_API_TIMEOUT_MS = 8000;

const PATH = "/tasks";

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    (v.due_date === null || typeof v.due_date === "string")
  );
}

function errorName(error: unknown): string {
  // duck-typed: a DOMException (TimeoutError) is not always an `Error` instance across realms
  const name = (error as { name?: unknown } | null | undefined)?.name;
  return typeof name === "string" ? name : "UnknownError";
}

type Outcome = { response: Response } | { response?: undefined };

async function call(method: "GET" | "POST", body?: NewTask): Promise<Outcome> {
  const base = process.env.TASK_API_URL?.replace(/\/$/, "");
  if (!base) {
    logger.error("task api call failed", { method, path: PATH, error: "TASK_API_URL not set" });
    return {};
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  const init: RequestInit = {
    method,
    signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS),
    cache: "no-store",
    headers,
  };
  if (body) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify({ title: body.title, due_date: body.due_date });
  }
  try {
    return { response: await fetch(`${base}${PATH}`, init) };
  } catch (error) {
    logger.warn("task api call failed", { method, path: PATH, error: errorName(error) });
    return {};
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function logStatus(method: string, status: number): void {
  logger.warn("task api call failed", { method, path: PATH, status });
}

export async function listTasks(): Promise<ListResult> {
  const { response } = await call("GET");
  if (!response) return { ok: false };
  if (response.status !== 200) {
    logStatus("GET", response.status);
    return { ok: false };
  }
  const data = await readJson(response);
  if (!Array.isArray(data) || !data.every(isTask)) {
    logStatus("GET", response.status);
    return { ok: false };
  }
  return { ok: true, tasks: data };
}

function lastLocPart(loc: unknown): string | undefined {
  if (Array.isArray(loc)) {
    const last: unknown = loc[loc.length - 1];
    return typeof last === "string" ? last : undefined;
  }
  if (typeof loc === "string") return loc.split(".").pop();
  return undefined;
}

function mapFields(data: unknown): FieldErrors {
  const fields: FieldErrors = {};
  const detail = (data as { detail?: unknown } | null | undefined)?.detail;
  if (!Array.isArray(detail)) return fields;
  for (const item of detail) {
    const field = lastLocPart((item as { loc?: unknown } | null | undefined)?.loc);
    if (field === "title") fields.title = TITLE_INVALID;
    else if (field === "due_date") fields.due_date = DUE_DATE_INVALID;
  }
  return fields;
}

export async function createTask(input: NewTask): Promise<CreateResult> {
  const failed: CreateResult = { status: "failed", message: SAVE_FAILED };
  const { response } = await call("POST", input);
  if (!response) return failed;
  const data = await readJson(response);
  if (response.status === 201 && isTask(data)) {
    return { status: "created", task: data };
  }
  if (response.status === 422) {
    const fields = mapFields(data);
    if (Object.keys(fields).length > 0) return { status: "invalid", fields };
  }
  logStatus("POST", response.status);
  return failed;
}
