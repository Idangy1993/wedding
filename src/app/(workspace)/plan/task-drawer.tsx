"use client";

import { GuestSide } from "@prisma/client";
import { useId, useState } from "react";
import {
  deleteTaskAction,
  updateTaskAction,
} from "@/app/(workspace)/plan/actions";
import type { PlanTask } from "@/app/(workspace)/plan/types";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  TASK_CATEGORIES,
  isTaskOwner,
  type TaskOwner,
} from "@/lib/planning/constants";

function toDateInput(iso: string | null): string {
  if (!iso) {
    return "";
  }
  return iso.slice(0, 10);
}

export function TaskDrawer({
  task,
  partnerAName,
  partnerBName,
  onClose,
}: {
  task: PlanTask;
  partnerAName: string;
  partnerBName: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? "");
  const [dueAt, setDueAt] = useState(toDateInput(task.dueAt));
  const [owner, setOwner] = useState<TaskOwner>(
    isTaskOwner(task.owner) ? task.owner : GuestSide.SHARED,
  );
  const [category, setCategory] = useState(task.category ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function onSave() {
    setBusy(true);
    setError("");
    try {
      const result = await updateTaskAction({
        id: task.id,
        title,
        notes,
        dueAt,
        owner,
        category: category === "" ? "" : (category as (typeof TASK_CATEGORIES)[number]),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await deleteTaskAction(task.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const owners: Array<{ value: TaskOwner; label: string }> = [
    { value: GuestSide.PARTNER_A, label: partnerAName },
    { value: GuestSide.PARTNER_B, label: partnerBName },
    { value: GuestSide.SHARED, label: "Both" },
  ];

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <h2
          id={titleId}
          className="text-2xl font-medium leading-tight tracking-tight md:text-[28px]"
        >
          Task
        </h2>
        <Button data-sheet-close variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      <div className="mt-8 flex flex-col gap-5">
        <div>
          <Label htmlFor="task-title">Title</Label>
          <Input
            id="task-title"
            name="title"
            className="mt-2"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="task-due">Due date</Label>
          <Input
            id="task-due"
            name="dueAt"
            type="date"
            className="mt-2"
            value={dueAt}
            onChange={(event) => setDueAt(event.target.value)}
          />
        </div>
        <div>
          <p className="text-sm font-medium" id="task-owner">
            Owner
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-labelledby="task-owner"
          >
            {owners.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={owner === item.value ? "default" : "secondary"}
                onClick={() => setOwner(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-medium" id="task-category">
            Category
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-labelledby="task-category"
          >
            <Button
              type="button"
              size="sm"
              variant={category === "" ? "default" : "secondary"}
              onClick={() => setCategory("")}
            >
              None
            </Button>
            {TASK_CATEGORIES.map((item) => (
              <Button
                key={item}
                type="button"
                size="sm"
                variant={category === item ? "default" : "outline"}
                onClick={() => setCategory(item)}
              >
                {item}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label htmlFor="task-notes">Notes</Label>
          <Textarea
            id="task-notes"
            name="notes"
            className="mt-2"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="mt-auto flex flex-col gap-2 pt-8">
        <Button onClick={() => void onSave()} disabled={busy}>
          Save Changes
        </Button>
        <Button
          type="button"
          variant={confirmDelete ? "destructive" : "ghost"}
          onClick={() => void onDelete()}
          disabled={busy}
        >
          {confirmDelete ? "Delete Task?" : "Delete Task"}
        </Button>
      </div>
    </Sheet>
  );
}
