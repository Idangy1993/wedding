export type SwipeCommit = "invite" | "maybe";

const AXIS_PX = 10;
const AXIS_RATIO = 1.2;
const THRESHOLD_PX = 80;
const THRESHOLD_RATIO = 0.28;

export function lockSwipeAxis(dx: number, dy: number): "x" | "y" | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < AXIS_PX && ay < AXIS_PX) {
    return null;
  }
  return ax > ay * AXIS_RATIO ? "x" : "y";
}

export function commitSwipe(offsetX: number, width: number): SwipeCommit | null {
  const threshold = Math.max(THRESHOLD_PX, Math.round(width * THRESHOLD_RATIO));
  if (offsetX >= threshold) {
    return "invite";
  }
  if (offsetX <= -threshold) {
    return "maybe";
  }
  return null;
}
