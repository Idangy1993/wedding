"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GuestSide, TaskStatus } from "@prisma/client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  createTaskAction,
  deleteTaskAction,
  moveTaskAction,
} from "@/app/(workspace)/plan/actions";
import { TaskDrawer } from "@/app/(workspace)/plan/task-drawer";
import type { PlanTask } from "@/app/(workspace)/plan/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BOARD_COLUMNS,
  columnLabel,
  ownerFilterLabel,
  ownerToQuery,
  type TaskOwner,
} from "@/lib/planning/constants";
import { cn } from "@/lib/utils";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatDue(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

function tasksByColumn(tasks: PlanTask[]): Record<TaskStatus, PlanTask[]> {
  const grouped: Record<TaskStatus, PlanTask[]> = {
    [TaskStatus.TODO]: [],
    [TaskStatus.IN_PROGRESS]: [],
    [TaskStatus.DONE]: [],
  };
  for (const status of BOARD_COLUMNS) {
    grouped[status] = tasks
      .filter((task) => task.status === status)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return grouped;
}

function ownerShort(
  owner: PlanTask["owner"],
  partnerAName: string,
  partnerBName: string,
): string {
  if (owner === GuestSide.PARTNER_A) {
    return partnerAName;
  }
  if (owner === GuestSide.PARTNER_B) {
    return partnerBName;
  }
  return "Both";
}

function SortableCard({
  task,
  partnerAName,
  partnerBName,
  selected,
  disabled,
  onOpen,
  onFocusCard,
}: {
  task: PlanTask;
  partnerAName: string;
  partnerBName: string;
  selected: boolean;
  disabled: boolean;
  onOpen: () => void;
  onFocusCard: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id, disabled });
  const due = formatDue(task.dueAt);

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(isDragging && "opacity-60")}
    >
      <button
        type="button"
        {...(disabled ? {} : attributes)}
        {...(disabled ? {} : listeners)}
        onClick={onOpen}
        onFocus={onFocusCard}
        className={cn(
          "flex min-h-12 w-full flex-col gap-1 rounded-md border border-rule bg-surface px-3 py-3 text-start transition-colors",
          selected ? "ring-2 ring-oxide" : "hover:bg-secondary/50",
        )}
      >
        <span className="text-[15px] leading-5 text-ink">{task.title}</span>
        <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <span>{ownerShort(task.owner, partnerAName, partnerBName)}</span>
          {due ? <span className="tabular-nums">{due}</span> : null}
          {task.category ? (
            <Badge variant="outline">{task.category}</Badge>
          ) : null}
        </span>
      </button>
    </li>
  );
}

function Column({
  status,
  tasks,
  partnerAName,
  partnerBName,
  selectedId,
  dragDisabled,
  onOpen,
  onFocusCard,
}: {
  status: TaskStatus;
  tasks: PlanTask[];
  partnerAName: string;
  partnerBName: string;
  selectedId: string | null;
  dragDisabled: boolean;
  onOpen: (id: string) => void;
  onFocusCard: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex min-h-64 min-w-0 flex-1 flex-col rounded-md border border-rule bg-canvas p-3",
        isOver && "ring-2 ring-oxide/40",
      )}
    >
      <header className="flex items-baseline justify-between gap-2 px-1 pb-3">
        <h2 className="text-sm font-medium">{columnLabel(status)}</h2>
        <p className="text-sm tabular-nums text-oxide">{tasks.length}</p>
      </header>
      <SortableContext
        items={tasks.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="flex flex-col gap-2">
          {tasks.map((task) => (
            <SortableCard
              key={task.id}
              task={task}
              partnerAName={partnerAName}
              partnerBName={partnerBName}
              selected={task.id === selectedId}
              disabled={dragDisabled}
              onOpen={() => onOpen(task.id)}
              onFocusCard={() => onFocusCard(task.id)}
            />
          ))}
        </ul>
      </SortableContext>
      {tasks.length === 0 ? (
        <p className="mt-4 px-1 text-sm text-ink-muted">Drop a task here.</p>
      ) : null}
    </section>
  );
}

export function PlanBoard({
  tasks: initialTasks,
  partnerAName,
  partnerBName,
  ownerFilter,
}: {
  tasks: PlanTask[];
  partnerAName: string;
  partnerBName: string;
  ownerFilter: TaskOwner | "all";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const addId = useId();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [tasks, setTasks] = useState(initialTasks);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);

  const [seenSignature, setSeenSignature] = useState(() =>
    initialTasks.map((task) => `${task.id}:${task.sortOrder}:${task.status}:${task.owner}`).join("|"),
  );
  const nextSignature = initialTasks
    .map((task) => `${task.id}:${task.sortOrder}:${task.status}:${task.owner}`)
    .join("|");
  if (nextSignature !== seenSignature) {
    setSeenSignature(nextSignature);
    setTasks(initialTasks);
  }

  const visible = useMemo(() => {
    if (ownerFilter === "all") {
      return tasks;
    }
    return tasks.filter((task) => task.owner === ownerFilter);
  }, [ownerFilter, tasks]);

  const columns = useMemo(() => tasksByColumn(visible), [visible]);
  const fullColumns = useMemo(() => tasksByColumn(tasks), [tasks]);
  const dragDisabled = ownerFilter !== "all" || !mounted;
  const drawerTask = tasks.find((task) => task.id === drawerId) ?? null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const replaceOwner = useCallback(
    (owner: TaskOwner | "all") => {
      const params = new URLSearchParams(searchParams.toString());
      const query = ownerToQuery(owner);
      if (query) {
        params.set("owner", query);
      } else {
        params.delete("owner");
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, searchParams],
  );

  const persistMove = useCallback(
    async (
      taskId: string,
      toStatus: TaskStatus,
      destinationOrderedIds: string[],
      sourceStatus: TaskStatus,
      sourceOrderedIds: string[],
    ) => {
      const result = await moveTaskAction({
        taskId,
        toStatus,
        destinationOrderedIds,
        sourceStatus: sourceStatus === toStatus ? undefined : sourceStatus,
        sourceOrderedIds: sourceStatus === toStatus ? undefined : sourceOrderedIds,
      });
      if (!result.ok) {
        setStatusMessage(result.message);
        setTasks(initialTasks);
        return;
      }
      router.refresh();
    },
    [initialTasks, router],
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || dragDisabled) {
      return;
    }
    const activeId = String(active.id);
    const overId = String(over.id);

    const sourceStatus = BOARD_COLUMNS.find((status) =>
      fullColumns[status].some((task) => task.id === activeId),
    );
    if (!sourceStatus) {
      return;
    }

    const overStatus =
      BOARD_COLUMNS.find((status) => status === overId) ??
      BOARD_COLUMNS.find((status) =>
        fullColumns[status].some((task) => task.id === overId),
      );
    if (!overStatus) {
      return;
    }

    const sourceIds = fullColumns[sourceStatus].map((task) => task.id);
    let destIds = fullColumns[overStatus].map((task) => task.id);

    if (sourceStatus === overStatus) {
      const oldIndex = destIds.indexOf(activeId);
      const newIndex = destIds.indexOf(overId);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) {
        return;
      }
      destIds = arrayMove(destIds, oldIndex, newIndex);
      setTasks((current) =>
        current.map((task) => {
          const index = destIds.indexOf(task.id);
          if (index < 0) {
            return task;
          }
          return { ...task, sortOrder: index, status: overStatus };
        }),
      );
      void persistMove(activeId, overStatus, destIds, sourceStatus, sourceIds);
      return;
    }

    const nextSource = sourceIds.filter((id) => id !== activeId);
    destIds = destIds.filter((id) => id !== activeId);
    const overIndex = destIds.indexOf(overId);
    if (overIndex >= 0) {
      destIds.splice(overIndex, 0, activeId);
    } else {
      destIds.push(activeId);
    }

    setTasks((current) =>
      current.map((task) => {
        if (task.id === activeId) {
          return {
            ...task,
            status: overStatus,
            sortOrder: destIds.indexOf(activeId),
          };
        }
        const destIndex = destIds.indexOf(task.id);
        if (destIndex >= 0) {
          return { ...task, status: overStatus, sortOrder: destIndex };
        }
        const srcIndex = nextSource.indexOf(task.id);
        if (srcIndex >= 0) {
          return { ...task, status: sourceStatus, sortOrder: srcIndex };
        }
        return task;
      }),
    );
    void persistMove(activeId, overStatus, destIds, sourceStatus, nextSource);
  }

  async function onAdd(event: FormEvent) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      const result = await createTaskAction(title);
      if (!result.ok) {
        setStatusMessage(result.message);
        return;
      }
      setTitle("");
      setStatusMessage("Task added");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const selected =
    tasks.find((task) => task.id === selectedId) ?? visible[0] ?? null;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (drawerId) {
        return;
      }
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (typing) {
        return;
      }

      const current = selected;
      if (!current) {
        return;
      }
      const column = fullColumns[current.status];
      const index = column.findIndex((task) => task.id === current.id);

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedId(column[Math.min(index + 1, column.length - 1)]?.id ?? current.id);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedId(column[Math.max(index - 1, 0)]?.id ?? current.id);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        setDrawerId(current.id);
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        const ok = window.confirm(`Delete “${current.title}”?`);
        if (!ok) {
          return;
        }
        void deleteTaskAction(current.id).then((result) => {
          if (!result.ok) {
            setStatusMessage(result.message);
            return;
          }
          setSelectedId(null);
          router.refresh();
        });
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const columnIndex = BOARD_COLUMNS.indexOf(current.status);
        const nextStatus =
          BOARD_COLUMNS[
            event.key === "ArrowLeft" ? columnIndex - 1 : columnIndex + 1
          ];
        if (!nextStatus) {
          return;
        }
        const sourceIds = fullColumns[current.status]
          .map((task) => task.id)
          .filter((id) => id !== current.id);
        const destIds = [
          ...fullColumns[nextStatus].map((task) => task.id),
          current.id,
        ];
        setTasks((rows) =>
          rows.map((task) => {
            if (task.id === current.id) {
              return { ...task, status: nextStatus, sortOrder: destIds.length - 1 };
            }
            const destIndex = destIds.indexOf(task.id);
            if (task.status === nextStatus && destIndex >= 0) {
              return { ...task, sortOrder: destIndex };
            }
            const srcIndex = sourceIds.indexOf(task.id);
            if (task.status === current.status && srcIndex >= 0) {
              return { ...task, sortOrder: srcIndex };
            }
            return task;
          }),
        );
        setSelectedId(current.id);
        void persistMove(
          current.id,
          nextStatus,
          destIds,
          current.status,
          sourceIds,
        );
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerId, fullColumns, persistMove, router, selected]);

  const filters: Array<TaskOwner | "all"> = [
    "all",
    GuestSide.PARTNER_A,
    GuestSide.PARTNER_B,
    GuestSide.SHARED,
  ];

  const empty = visible.length === 0;

  return (
    <>
      <form
        onSubmit={(event) => void onAdd(event)}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="w-full max-w-md">
          <Label htmlFor={addId}>Add a task</Label>
          <Input
            id={addId}
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-2"
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={busy || title.trim() === ""}>
          Add Task
        </Button>
      </form>

      <div
        className="mt-6 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Owner"
      >
        {filters.map((item) => {
          const active = ownerFilter === item;
          const query = ownerToQuery(item);
          const href = query ? `${pathname}?owner=${query}` : pathname;
          return (
            <Link
              key={item}
              href={href}
              role="tab"
              aria-selected={active}
              onClick={(event) => {
                event.preventDefault();
                replaceOwner(item);
              }}
              className={cn(
                "inline-flex min-h-11 items-center rounded-md px-3 text-sm transition-colors",
                active
                  ? "bg-ink text-canvas"
                  : "bg-secondary text-ink-muted hover:text-ink",
              )}
            >
              {ownerFilterLabel(item, partnerAName, partnerBName)}
            </Link>
          );
        })}
      </div>

      {ownerFilter !== "all" ? (
        <p className="mt-4 text-sm text-ink-muted">
          Showing one owner. Choose All to drag between columns.
        </p>
      ) : null}

      {empty ? (
        <div className="mt-10 rounded-md border border-dashed border-rule bg-surface px-6 py-10">
          <p className="text-lg font-medium">
            {ownerFilter === "all" ? "No tasks yet" : "No tasks for this owner"}
          </p>
          <p className="mt-2 max-w-sm text-[15px] leading-6 text-ink-muted">
            {ownerFilter === "all"
              ? "Add the first task. It lands in To do, owned by both of you."
              : "Switch to All, or add a task and assign it in the drawer."}
          </p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={onDragEnd}
        >
          <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-start">
            {BOARD_COLUMNS.map((status) => (
              <Column
                key={status}
                status={status}
                tasks={columns[status]}
                partnerAName={partnerAName}
                partnerBName={partnerBName}
                selectedId={selectedId ?? selected?.id ?? null}
                dragDisabled={dragDisabled}
                onOpen={(id) => {
                  setSelectedId(id);
                  setDrawerId(id);
                }}
                onFocusCard={(id) => setSelectedId(id)}
              />
            ))}
          </div>
        </DndContext>
      )}

      <p className="sr-only" aria-live="polite">
        {statusMessage}
      </p>

      {drawerTask ? (
        <TaskDrawer
          key={drawerTask.id}
          task={drawerTask}
          partnerAName={partnerAName}
          partnerBName={partnerBName}
          onClose={() => setDrawerId(null)}
        />
      ) : null}
    </>
  );
}
