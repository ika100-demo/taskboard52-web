"use client";

import { useRef, useState, useTransition } from "react";
import type { FormEvent, ReactNode } from "react";

import { createTaskAction } from "@/app/actions";
import { EMPTY_LIST, LOAD_FAILED } from "@/lib/tasks/messages";
import type { FieldErrors, Task } from "@/lib/tasks/types";
import { titleError } from "@/lib/tasks/validate";

export type TaskBoardProps = { initialTasks: Task[]; loadFailed: boolean };

function TaskList({ tasks }: { tasks: Task[] }) {
  return (
    <ol className="task-list">
      {tasks.map((task) => (
        <li key={task.id} className="task-row card">
          <span className="task-title">{task.title}</span>
          <span className="task-due">
            {task.due_date ? <time dateTime={task.due_date}>{task.due_date}</time> : "No due date"}
          </span>
        </li>
      ))}
    </ol>
  );
}

function FieldMessage({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="field-message">
      <span aria-hidden="true">{"\u26A0"}</span> {children}
    </p>
  );
}

export function TaskBoard({ initialTasks, loadFailed }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setSaveError(null);
    setStatus("");
    const clientError = titleError(title);
    if (clientError) {
      setErrors({ title: clientError });
      titleRef.current?.focus();
      return;
    }
    startTransition(async () => {
      const result = await createTaskAction({ title, due_date: dueDate || null });
      if (result.status === "created") {
        setTasks((current) => [...current, result.task]);
        setTitle("");
        setDueDate("");
        setStatus(`Task added: ${result.task.title}`);
        titleRef.current?.focus();
      } else if (result.status === "invalid") {
        setErrors(result.fields);
        if (result.fields.title) titleRef.current?.focus();
        else dateRef.current?.focus();
      } else {
        setSaveError(result.message);
      }
    });
  }

  return (
    <>
      <section className="section" aria-labelledby="task-list-title">
        <h2 id="task-list-title" className="visually-hidden">
          Task list
        </h2>
        {loadFailed ? (
          <>
            <p className="task-load-error">{LOAD_FAILED}</p>
            {tasks.length > 0 ? <TaskList tasks={tasks} /> : null}
          </>
        ) : tasks.length === 0 ? (
          <p className="task-empty">{EMPTY_LIST}</p>
        ) : (
          <TaskList tasks={tasks} />
        )}
      </section>

      <section className="section" aria-labelledby="task-form-title">
        <h2 id="task-form-title" className="section-title">
          New task
        </h2>
        <form
          id="task-form"
          className="task-form card"
          aria-labelledby="task-form-title"
          aria-busy={pending ? "true" : undefined}
          noValidate
          onSubmit={onSubmit}
        >
          <div className="form-field">
            <label htmlFor="task-title">Title</label>
            <input
              ref={titleRef}
              id="task-title"
              name="title"
              type="text"
              value={title}
              aria-required="true"
              aria-invalid={errors.title ? "true" : undefined}
              aria-describedby={errors.title ? "task-title-error" : undefined}
              onChange={(e) => setTitle(e.target.value)}
            />
            {errors.title ? <FieldMessage id="task-title-error">{errors.title}</FieldMessage> : null}
          </div>
          <div className="form-field">
            <label htmlFor="task-due-date">Due date (optional)</label>
            <input
              ref={dateRef}
              id="task-due-date"
              name="due_date"
              type="date"
              value={dueDate}
              aria-invalid={errors.due_date ? "true" : undefined}
              aria-describedby={errors.due_date ? "task-due-date-error" : undefined}
              onChange={(e) => setDueDate(e.target.value)}
            />
            {errors.due_date ? <FieldMessage id="task-due-date-error">{errors.due_date}</FieldMessage> : null}
          </div>
          {saveError ? (
            <p id="task-form-error" role="alert" className="field-message">
              <span aria-hidden="true">{"\u26A0"}</span> {saveError}
            </p>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Adding\u2026" : "Add task"}
          </button>
        </form>
        <p role="status" className="visually-hidden">
          {status}
        </p>
      </section>
    </>
  );
}
