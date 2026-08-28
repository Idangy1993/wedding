"use client";

import {
  useEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { commitSwipe, followSwipe, lockSwipeAxis } from "@/lib/swipe";

const SETTLE_MS = 160;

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
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveRef = useRef<{ x: number; t: number } | null>(null);
  const axisRef = useRef<"x" | "y" | null>(null);
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const ignoreClickRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const settleTimerRef = useRef(0);
  const settlingRef = useRef(false);
  const boundRef = useRef(false);
  const onInviteRef = useRef(onInvite);
  const onMaybeRef = useRef(onMaybe);

  onInviteRef.current = onInvite;
  onMaybeRef.current = onMaybe;

  const listenersRef = useRef<{
    move: (event: globalThis.PointerEvent) => void;
    up: (event: globalThis.PointerEvent) => void;
    unbind: () => void;
    finish: () => void;
    paint: (offset: number, dragging: boolean) => void;
  } | null>(null);

  if (listenersRef.current === null) {
    const paint = (offset: number, dragging: boolean) => {
      offsetRef.current = offset;
      const layer = layerRef.current;
      const reveal = revealRef.current;
      if (layer) {
        layer.style.transform = `translate3d(${offset}px, 0, 0)`;
        layer.style.transition = dragging
          ? "none"
          : `transform ${SETTLE_MS}ms ease-out`;
        layer.style.willChange = dragging ? "transform" : "auto";
      }
      if (!reveal) {
        return;
      }
      const invited = offset > 8;
      const maybe = offset < -8;
      reveal.style.backgroundColor = invited
        ? "var(--oxide)"
        : maybe
          ? "#C4A035"
          : "transparent";
      reveal.style.color = invited ? "var(--canvas)" : maybe ? "#1A1408" : "";
      reveal.style.justifyContent = invited ? "flex-start" : "flex-end";
      reveal.textContent = invited ? "Invite" : maybe ? "Maybe" : "";
    };

    const unbind = () => {
      if (!boundRef.current || !listenersRef.current) {
        return;
      }
      boundRef.current = false;
      window.removeEventListener("pointermove", listenersRef.current.move);
      window.removeEventListener("pointerup", listenersRef.current.up);
      window.removeEventListener("pointercancel", listenersRef.current.up);
    };

    const finish = () => {
      const root = rootRef.current;
      const pointerId = pointerIdRef.current;
      if (root && pointerId !== null && root.hasPointerCapture(pointerId)) {
        try {
          root.releasePointerCapture(pointerId);
        } catch {
          // Already released.
        }
      }
      pointerIdRef.current = null;
      startRef.current = null;
      lastMoveRef.current = null;
      axisRef.current = null;
      velocityRef.current = 0;
      unbind();
    };

    const move = (event: globalThis.PointerEvent) => {
      if (pointerIdRef.current !== event.pointerId || !startRef.current) {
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
          finish();
          return;
        }
        try {
          rootRef.current?.setPointerCapture(event.pointerId);
        } catch {
          // Safari rejects capture if the pointer already ended.
        }
      }
      if (axisRef.current !== "x") {
        return;
      }
      event.preventDefault();
      const now = event.timeStamp;
      const last = lastMoveRef.current;
      if (last && now > last.t) {
        velocityRef.current = (event.clientX - last.x) / (now - last.t);
      }
      lastMoveRef.current = { x: event.clientX, t: now };
      const width = rootRef.current?.offsetWidth ?? 1;
      paint(followSwipe(dx, width), true);
      if (Math.abs(dx) > 8) {
        ignoreClickRef.current = true;
      }
    };

    const up = (event: globalThis.PointerEvent) => {
      if (pointerIdRef.current !== event.pointerId) {
        return;
      }
      const axis = axisRef.current;
      const offset = offsetRef.current;
      const velocity = velocityRef.current;
      const width = rootRef.current?.offsetWidth ?? 0;
      finish();
      if (axis !== "x") {
        paint(0, true);
        return;
      }
      const commit = commitSwipe(offset, width, velocity);
      if (!commit) {
        paint(0, false);
        window.setTimeout(() => paint(0, true), SETTLE_MS);
        return;
      }
      settlingRef.current = true;
      paint(commit === "invite" ? width : -width, false);
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        settlingRef.current = false;
        if (commit === "invite") {
          onInviteRef.current();
        } else {
          onMaybeRef.current();
        }
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            paint(0, true);
          });
        });
      }, SETTLE_MS);
    };

    listenersRef.current = { move, up, unbind, finish, paint };
  }

  const listeners = listenersRef.current;

  useEffect(() => {
    return () => {
      listeners.unbind();
      window.clearTimeout(settleTimerRef.current);
    };
  }, [listeners]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || event.button !== 0 || settlingRef.current) {
      return;
    }
    window.clearTimeout(settleTimerRef.current);
    pointerIdRef.current = event.pointerId;
    startRef.current = { x: event.clientX, y: event.clientY };
    lastMoveRef.current = { x: event.clientX, t: event.timeStamp };
    axisRef.current = null;
    velocityRef.current = 0;
    listeners.paint(0, true);
    if (!boundRef.current) {
      boundRef.current = true;
      window.addEventListener("pointermove", listeners.move, { passive: false });
      window.addEventListener("pointerup", listeners.up);
      window.addEventListener("pointercancel", listeners.up);
    }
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
      ref={rootRef}
      className="relative overflow-hidden overscroll-x-none"
      style={{ touchAction: "pan-y" }}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
    >
      <div
        ref={revealRef}
        className="absolute inset-0 flex items-center px-4 text-sm font-medium"
        aria-hidden
      />
      <div
        ref={layerRef}
        className="relative bg-canvas"
        style={{
          transform: "translate3d(0, 0, 0)",
          touchAction: "pan-y",
        }}
      >
        {children}
      </div>
    </div>
  );
}
