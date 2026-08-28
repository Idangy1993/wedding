import { expect, test } from "vitest";
import { commitSwipe, followSwipe, lockSwipeAxis } from "@/lib/swipe";

test("lockSwipeAxis waits for a clear direction", () => {
  expect(lockSwipeAxis(4, 3)).toBeNull();
  expect(lockSwipeAxis(24, 8)).toBe("x");
  expect(lockSwipeAxis(8, 24)).toBe("y");
});

test("lockSwipeAxis locks horizontal once past the deadzone", () => {
  expect(lockSwipeAxis(6, 2)).toBe("x");
});

test("commitSwipe invites on a right swipe past the threshold", () => {
  expect(commitSwipe(64, 200)).toBe("invite");
  expect(commitSwipe(63, 200)).toBeNull();
});

test("commitSwipe maybes on a left swipe past the threshold", () => {
  expect(commitSwipe(-64, 200)).toBe("maybe");
  expect(commitSwipe(-63, 200)).toBeNull();
});

test("commitSwipe uses 20% of wide rows", () => {
  expect(commitSwipe(79, 400)).toBeNull();
  expect(commitSwipe(80, 400)).toBe("invite");
  expect(commitSwipe(-80, 400)).toBe("maybe");
});

test("commitSwipe accepts a short flick", () => {
  expect(commitSwipe(30, 200, 0)).toBeNull();
  expect(commitSwipe(30, 200, 0.5)).toBe("invite");
  expect(commitSwipe(-30, 200, -0.5)).toBe("maybe");
});

test("followSwipe tracks the finger then damps", () => {
  expect(followSwipe(40, 200)).toBe(40);
  expect(followSwipe(200, 200)).toBeLessThan(200);
  expect(followSwipe(-200, 200)).toBeGreaterThan(-200);
});
