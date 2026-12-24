export interface Task {
  id: string;
  title: string;
  due_date: string | null;
}
export interface NewTask {
  title: string;
  due_date: string | null;
}
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: FieldErrors }
  | { status: "failed"; message: string };
