"use client";

import {
  useCallback,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { commitSwipe, lockSwipeAxis } from "@/lib/swipe";
import { cn } from "@/lib/utils";

export function SwipeRow({
  enabled,
  onInvite,
  onMaybe,
  children,
}: {
  enabled: boolean;
  onInvite: () => void;
  onMaybe: () => void;
  children: ReactNode;
}) {
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const axisRef = useRef<"x" | "y" | null>(null);
  const offsetRef = useRef(0);
  const ignoreClickRef = useRef(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const reset = useCallback(() => {
    startRef.current = null;
    axisRef.current = null;
    offsetRef.current = 0;
    setDragging(false);
    setOffset(0);
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || event.button !== 0) {
      return;
    }
    startRef.current = { x: event.clientX, y: event.clientY };
    axisRef.current = null;
    offsetRef.current = 0;
    setDragging(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || !startRef.current) {
      return;
    }
    const dx = event.clientX - startRef.current.x;
    const dy = event.clientY - startRef.current.y;
    if (axisRef.current === null) {
      const axis = lockSwipeAxis(dx, dy);
      if (axis === null) {
        return;
      }
      axisRef.current = axis;
      if (axis === "y") {
        startRef.current = null;
        setDragging(false);
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (axisRef.current !== "x") {
      return;
    }
    event.preventDefault();
    offsetRef.current = dx;
    setOffset(dx);
    if (Math.abs(dx) > 10) {
      ignoreClickRef.current = true;
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!enabled) {
      return;
    }
    if (axisRef.current !== "x") {
      reset();
      return;
    }
    const width = event.currentTarget.offsetWidth;
    const commit = commitSwipe(offsetRef.current, width);
    startRef.current = null;
    axisRef.current = null;
    setDragging(false);
    if (commit === "invite") {
      offsetRef.current = width;
      setOffset(width);
      onInvite();
      return;
    }
    if (commit === "maybe") {
      offsetRef.current = -width;
      setOffset(-width);
      onMaybe();
      return;
    }
    offsetRef.current = 0;
    setOffset(0);
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!ignoreClickRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    ignoreClickRef.current = false;
  }

  if (!enabled) {
    return children;
  }

  return (
    <div
      className="relative overflow-hidden"
      style={{ touchAction: "pan-y" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={reset}
      onClickCapture={onClickCapture}
    >
      <div
        className={cn(
          "absolute inset-0 flex items-center px-4 text-sm font-medium",
          offset > 0
            ? "justify-start bg-oxide text-canvas"
            : offset < 0
              ? "justify-end bg-[#C4A035] text-[#1A1408]"
              : "bg-transparent",
        )}
        aria-hidden
      >
        {offset > 0 ? "Invite" : offset < 0 ? "Maybe" : null}
      </div>
      <div
        className="relative bg-canvas"
        style={{
          transform: `translate3d(${offset}px, 0, 0)`,
          transition: dragging ? "none" : "transform 180ms ease-out",
          touchAction: "pan-y",
        }}
      >
        {children}
      </div>
    </div>
  );
}
