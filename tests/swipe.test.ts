import { expect, test } from "vitest";
import {
  commitSwipe,
  followSwipe,
  lockSwipeAxis,
  settleSwipeMs,
  smoothVelocity,
  swipeThreshold,
} from "@/lib/swipe";

test("lockSwipeAxis waits for a clear direction", () => {
  expect(lockSwipeAxis(4, 3)).toBeNull();
  expect(lockSwipeAxis(24, 8)).toBe("x");
  expect(lockSwipeAxis(8, 24)).toBe("y");
});

test("lockSwipeAxis prefers the larger axis once past the deadzone", () => {
  expect(lockSwipeAxis(8, 2)).toBe("x");
  expect(lockSwipeAxis(8, 8)).toBe("x");
});

test("commitSwipe invites on a right swipe past the threshold", () => {
  expect(commitSwipe(56, 200)).toBe("invite");
  expect(commitSwipe(55, 200)).toBeNull();
});

test("commitSwipe maybes on a left swipe past the threshold", () => {
  expect(commitSwipe(-56, 200)).toBe("maybe");
  expect(commitSwipe(-55, 200)).toBeNull();
});

test("commitSwipe uses 18% of wide rows", () => {
  expect(commitSwipe(71, 400)).toBeNull();
  expect(commitSwipe(72, 400)).toBe("invite");
  expect(commitSwipe(-72, 400)).toBe("maybe");
});

test("commitSwipe accepts a short flick", () => {
  expect(commitSwipe(22, 200, 0)).toBeNull();
  expect(commitSwipe(22, 200, 0.4)).toBe("invite");
  expect(commitSwipe(-22, 200, -0.4)).toBe("maybe");
});

test("followSwipe tracks the finger one-to-one then rubber-bands", () => {
  expect(followSwipe(40, 200)).toBe(40);
  expect(followSwipe(-40, 200)).toBe(-40);
  expect(followSwipe(160, 200)).toBe(160);
  expect(followSwipe(250, 200)).toBeLessThan(200);
  expect(followSwipe(250, 200)).toBeGreaterThan(170);
  expect(followSwipe(-250, 200)).toBeGreaterThan(-200);
});

test("swipeThreshold is at least 56px", () => {
  expect(swipeThreshold(200)).toBe(56);
  expect(swipeThreshold(400)).toBe(72);
});

test("smoothVelocity blends samples", () => {
  expect(smoothVelocity(0, 10, 10)).toBeCloseTo(0.3);
  expect(smoothVelocity(1, 10, 10)).toBeCloseTo(0.7 + 0.3);
});

test("settleSwipeMs stays in the motion window", () => {
  expect(settleSwipeMs(0, 200, 2)).toBeGreaterThanOrEqual(150);
  expect(settleSwipeMs(0, 200, 2)).toBeLessThanOrEqual(220);
});
