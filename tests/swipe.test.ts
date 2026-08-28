import { expect, test } from "vitest";
import { commitSwipe, lockSwipeAxis } from "@/lib/swipe";

test("lockSwipeAxis waits for a clear direction", () => {
  expect(lockSwipeAxis(4, 3)).toBeNull();
  expect(lockSwipeAxis(24, 8)).toBe("x");
  expect(lockSwipeAxis(8, 24)).toBe("y");
});

test("commitSwipe invites on a right swipe past the threshold", () => {
  expect(commitSwipe(80, 200)).toBe("invite");
  expect(commitSwipe(79, 200)).toBeNull();
});

test("commitSwipe maybes on a left swipe past the threshold", () => {
  expect(commitSwipe(-80, 200)).toBe("maybe");
  expect(commitSwipe(-79, 200)).toBeNull();
});

test("commitSwipe uses 28% of wide rows", () => {
  expect(commitSwipe(80, 400)).toBeNull();
  expect(commitSwipe(112, 400)).toBe("invite");
  expect(commitSwipe(-112, 400)).toBe("maybe");
});
