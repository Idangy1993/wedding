"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import {
  commitSwipe,
  followSwipe,
  lockSwipeAxis,
  settleSwipeMs,
  smoothVelocity,
  swipeThreshold,
} from "@/lib/swipe";

const SNAP_BACK_MS = 180;
const SNAP_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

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
  const inviteRef = useRef<HTMLDivElement>(null);
  const maybeRef = useRef<HTMLDivElement>(null);
  const inviteLabelRef = useRef<HTMLSpanElement>(null);
  const maybeLabelRef = useRef<HTMLSpanElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveRef = useRef<{ x: number; t: number } | null>(null);
  const axisRef = useRef<"x" | "y" | null>(null);
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const widthRef = useRef(0);
  const ignoreClickRef = useRef(false);
  const touchIdRef = useRef<number | null>(null);
  const settleTimerRef = useRef(0);
  const settlingRef = useRef(false);
  const rafRef = useRef(0);
  const armedRef = useRef(false);
  const onInviteRef = useRef(onInvite);
  const onMaybeRef = useRef(onMaybe);

  onInviteRef.current = onInvite;
  onMaybeRef.current = onMaybe;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const root = rootRef.current;
    if (!root) {
      return;
    }

    function paint(offset: number, dragging: boolean, duration = SNAP_BACK_MS) {
      const node = rootRef.current;
      if (!node) {
        return;
      }
      offsetRef.current = offset;
      const layer = layerRef.current;
      const invite = inviteRef.current;
      const maybe = maybeRef.current;
      const inviteLabel = inviteLabelRef.current;
      const maybeLabel = maybeLabelRef.current;
      const width = widthRef.current || node.offsetWidth;
      const threshold = swipeThreshold(width);
      const armed = Math.abs(offset) >= threshold;
      const easing = dragging ? "none" : `transform ${duration}ms ${SNAP_EASE}`;

      if (layer) {
        layer.style.transform = `translate3d(${offset}px, 0, 0)`;
        layer.style.transition = easing;
        layer.style.willChange = dragging ? "transform" : "auto";
      }
      node.style.touchAction =
        dragging && axisRef.current === "x" ? "none" : "pan-y";

      if (invite) {
        invite.style.opacity = offset > 0 ? "1" : "0";
      }
      if (maybe) {
        maybe.style.opacity = offset < 0 ? "1" : "0";
      }
      if (inviteLabel) {
        inviteLabel.style.transform =
          offset > 0 && armed ? "scale(1.08)" : "scale(1)";
      }
      if (maybeLabel) {
        maybeLabel.style.transform =
          offset < 0 && armed ? "scale(1.08)" : "scale(1)";
      }
      if (armed !== armedRef.current) {
        armedRef.current = armed;
        if (armed && dragging && typeof navigator.vibrate === "function") {
          navigator.vibrate(8);
        }
      }
    }

    function schedulePaint(offset: number) {
      offsetRef.current = offset;
      if (rafRef.current) {
        return;
      }
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        paint(offsetRef.current, true);
      });
    }

    function begin(x: number, y: number, time: number) {
      const node = rootRef.current;
      if (settlingRef.current || !node) {
        return false;
      }
      window.clearTimeout(settleTimerRef.current);
      startRef.current = { x, y };
      lastMoveRef.current = { x, t: time };
      axisRef.current = null;
      velocityRef.current = 0;
      widthRef.current = node.offsetWidth;
      const layer = layerRef.current;
      if (layer) {
        layer.style.transition = "none";
      }
      return true;
    }

    function move(x: number, y: number, time: number, event: Event) {
      if (!startRef.current) {
        return;
      }
      const dx = x - startRef.current.x;
      const dy = y - startRef.current.y;
      if (axisRef.current === null) {
        const axis = lockSwipeAxis(dx, dy);
        if (axis === null) {
          return;
        }
        axisRef.current = axis;
        if (axis === "y") {
          startRef.current = null;
          touchIdRef.current = null;
          return;
        }
      }
      if (axisRef.current !== "x") {
        return;
      }
      event.preventDefault();
      const last = lastMoveRef.current;
      if (last) {
        velocityRef.current = smoothVelocity(
          velocityRef.current,
          x - last.x,
          time - last.t,
        );
      }
      lastMoveRef.current = { x, t: time };
      schedulePaint(followSwipe(dx, widthRef.current));
      if (Math.abs(dx) > 8) {
        ignoreClickRef.current = true;
      }
    }

    function end() {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      const axis = axisRef.current;
      const offset = offsetRef.current;
      const velocity = velocityRef.current;
      const width = widthRef.current;
      startRef.current = null;
      lastMoveRef.current = null;
      axisRef.current = null;
      velocityRef.current = 0;
      touchIdRef.current = null;
      if (axis !== "x") {
        paint(0, true);
        return;
      }
      const commit = commitSwipe(offset, width, velocity);
      if (!commit) {
        paint(0, false, SNAP_BACK_MS);
        window.setTimeout(() => paint(0, true), SNAP_BACK_MS);
        return;
      }
      const target = commit === "invite" ? width : -width;
      const duration = settleSwipeMs(offset, target, velocity);
      settlingRef.current = true;
      paint(target, false, duration);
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
      }, duration);
    }

    function onTouchStart(event: TouchEvent) {
      if (event.touches.length !== 1) {
        return;
      }
      const touch = event.touches[0];
      if (!touch || !begin(touch.clientX, touch.clientY, event.timeStamp)) {
        return;
      }
      touchIdRef.current = touch.identifier;
    }

    function onTouchMove(event: TouchEvent) {
      const id = touchIdRef.current;
      if (id === null) {
        return;
      }
      const touch =
        Array.from(event.touches).find((item) => item.identifier === id) ??
        Array.from(event.changedTouches).find((item) => item.identifier === id);
      if (!touch) {
        return;
      }
      move(touch.clientX, touch.clientY, event.timeStamp, event);
    }

    function onTouchEnd(event: TouchEvent) {
      const id = touchIdRef.current;
      if (id === null) {
        return;
      }
      const ended = Array.from(event.changedTouches).some(
        (item) => item.identifier === id,
      );
      if (!ended) {
        return;
      }
      end();
    }

    function onPointerDown(event: PointerEvent) {
      if (
        event.button !== 0 ||
        touchIdRef.current !== null ||
        startRef.current
      ) {
        return;
      }
      begin(event.clientX, event.clientY, event.timeStamp);
    }

    function onPointerMove(event: PointerEvent) {
      if (touchIdRef.current !== null || !startRef.current) {
        return;
      }
      move(event.clientX, event.clientY, event.timeStamp, event);
    }

    function onPointerUp() {
      if (touchIdRef.current !== null || !startRef.current) {
        return;
      }
      end();
    }

    const touchMoveOpts: AddEventListenerOptions = {
      capture: true,
      passive: false,
    };
    const capture: AddEventListenerOptions = { capture: true };

    root.addEventListener("touchstart", onTouchStart, capture);
    root.addEventListener("touchmove", onTouchMove, touchMoveOpts);
    root.addEventListener("touchend", onTouchEnd, capture);
    root.addEventListener("touchcancel", onTouchEnd, capture);
    root.addEventListener("pointerdown", onPointerDown, capture);
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      window.clearTimeout(settleTimerRef.current);
      root.removeEventListener("touchstart", onTouchStart, capture);
      root.removeEventListener("touchmove", onTouchMove, touchMoveOpts);
      root.removeEventListener("touchend", onTouchEnd, capture);
      root.removeEventListener("touchcancel", onTouchEnd, capture);
      root.removeEventListener("pointerdown", onPointerDown, capture);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [enabled]);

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
      className="relative overflow-hidden overscroll-x-none [touch-action:pan-y] [&_*]:[touch-action:pan-y]"
      onClickCapture={onClickCapture}
    >
      <div
        ref={inviteRef}
        className="pointer-events-none absolute inset-0 flex items-center bg-oxide ps-4 text-sm font-medium text-canvas"
        style={{ opacity: 0 }}
        aria-hidden
      >
        <span
          ref={inviteLabelRef}
          className="origin-left will-change-transform"
          style={{ transition: "transform 80ms ease-out" }}
        >
          Invite
        </span>
      </div>
      <div
        ref={maybeRef}
        className="pointer-events-none absolute inset-0 flex items-center justify-end bg-[#C4A035] pe-4 text-sm font-medium text-[#1A1408]"
        style={{ opacity: 0 }}
        aria-hidden
      >
        <span
          ref={maybeLabelRef}
          className="origin-right will-change-transform"
          style={{ transition: "transform 80ms ease-out" }}
        >
          Maybe
        </span>
      </div>
      <div
        ref={layerRef}
        className="relative bg-canvas"
        style={{ transform: "translate3d(0, 0, 0)" }}
      >
        {children}
      </div>
    </div>
  );
}
